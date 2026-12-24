"""Package the pinned Voice Studio source and offline Windows runtime."""

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import urllib.request
import zipfile


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def download(pin, target):
    if not target.is_file():
        candidate = target.with_suffix(".partial")
        try:
            with urllib.request.urlopen(pin["url"], timeout=120) as source, candidate.open("wb") as out:
                shutil.copyfileobj(source, out)
            if digest(candidate) != pin["sha256"]:
                raise ValueError("Voice Studio runtime download failed its digest check")
            candidate.replace(target)
        finally:
            candidate.unlink(missing_ok=True)
    if digest(target) != pin["sha256"]:
        raise ValueError(f"Unexpected Voice Studio runtime checksum: {target}")
    return target


def unpack_zip(archive, target):
    with zipfile.ZipFile(archive) as source:
        for entry in source.infolist():
            name = entry.filename
            if not name or name.startswith("/") or "\\" in name or ":" in name or ".." in Path(name).parts:
                raise ValueError(f"Unsafe archive member {name!r}")
            if (entry.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"Unexpected symbolic link {name!r}")
        source.extractall(target)


def runtime(output, cache, source, pin):
    cache.mkdir(parents=True, exist_ok=True)
    dependencies = {name: download(pin["runtime"][name], cache / file) for name, file in (
        ("python", "python.tar.gz"), ("uv", "uv.zip"), ("git", "git.zip"), ("ffmpeg", "ffmpeg.zip"),
    )}
    with tempfile.TemporaryDirectory(prefix="pipkin-workspace-") as work:
        work = Path(work)
        stage = work / "runtime"
        stage.mkdir()
        with tarfile.open(dependencies["python"]) as archive:
            archive.extractall(stage, filter="data")
        tools = stage / "tools"
        tools.mkdir()
        build_tools = work / "build-tools"
        unpack_zip(dependencies["uv"], build_tools)
        with zipfile.ZipFile(dependencies["ffmpeg"]) as archive:
            folder = next(name.split("/", 1)[0] for name in archive.namelist() if name.endswith("/bin/ffmpeg.exe"))
        unpack_zip(dependencies["ffmpeg"], work / "ffmpeg")
        (work / "ffmpeg" / folder).rename(tools / "ffmpeg")

        archive = work / "studio.zip"
        subprocess.run(["git", "-c", f"safe.directory={source.as_posix()}", "-C", str(source),
                        "archive", "--format=zip", "-o", str(archive),
                        pin["revision"], "voice-studio"], check=True)
        unpack_zip(archive, work / "source")
        editor = work / "source" / "voice-studio"
        env = {**os.environ, "npm_config_cache": str(cache / "npm"), "UV_CACHE_DIR": str(cache / "uv-cache")}
        for args in (("ci",), ("run", "build")):
            subprocess.run([os.environ["COMSPEC"], "/d", "/c", "npm.cmd", *args],
                           cwd=editor / "frontend", env=env, check=True)
        lib = stage / "python" / "Lib" / "site-packages"
        subprocess.run([str(build_tools / "uv.exe"), "pip", "install", "--target", str(lib),
                        "--python", str(stage / "python" / "python.exe"), "--require-hashes",
                        "-r", str(editor / "requirements-workspace.lock")], env=env, check=True)
        studio = stage / "studio"
        shutil.copytree(editor / "voice_studio", studio / "voice_studio")
        shutil.copytree(editor / "frontend" / "dist", studio / "frontend" / "dist")
        for asset in [editor / "Install.ps1", *editor.glob("requirements*.txt")]:
            shutil.copy2(asset, studio)
        (stage / "provenance.json").write_text(json.dumps(pin, indent=2) + "\n", encoding="utf-8")
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as archive:
            for file in sorted(stage.rglob("*")):
                relative = file.relative_to(stage)
                if relative.parts[:3] == ("python", "Lib", "site-packages") and len(relative.parts) > 3:
                    dependency = relative.parts[3]
                    if dependency in {"pip", "setuptools", "wheel", "_distutils_hack", "distutils-precedence.pth"} or dependency.startswith(("pip-", "setuptools-", "wheel-")):
                        continue
                if file.is_file() and "__pycache__" not in relative.parts and file.suffix != ".pyc":
                    archive.write(file, relative.as_posix())


def pipkin_component(root, go, output, suite_version, pin, source, cache):
    output.mkdir(parents=True, exist_ok=True)
    runtime_file = output / "runtime.zip"
    runtime(runtime_file, cache, source, pin)
    binary = output / "PipkinVoiceStudio.exe"
    subprocess.run([go, "build", "-buildvcs=false", "-trimpath", "-ldflags", "-s -w",
                    "-o", str(binary), "./cmd/pipkinvoice"], cwd=root, check=True,
                   env={**os.environ, "CGO_ENABLED": "0", "GOTOOLCHAIN": "local"})
    version = subprocess.check_output([str(binary), "--version"], text=True).strip()
    manifest = output / "pipkin-compatibility.json"
    manifest.write_text(json.dumps({"schema": 1, "id": "pipkin", "version": version,
                                    "route": "/pipkin", "health": "/healthz", "oidc": True,
                                    "workspaceInstallerIntegration": 27,
                                    "minimumWorkspaceVersion": suite_version,
                                    "sourceRevision": pin["revision"]}, indent=2) + "\n", encoding="utf-8")
    return {
        "app": {
            "id": "pipkin", "name": "Pipkin Voice Studio", "version": version,
            "description": "Replace voices in existing speech and singing on the Windows workstation",
            "kind": "process", "package": "pipkin", "executable": binary.name, "port": 9053,
            "route": "/pipkin", "stripPrefix": True, "health": "/healthz",
            "depends": ["accounts"], "oidc": True, "callback": "/pipkin/auth/callback",
            "args": ["--data", "${DATA}/pipkin", "--listen", "127.0.0.1:${PORT}",
                     "--origin", "${ORIGIN}/pipkin", "--no-browser"],
            "source": "https://github.com/oneworkspacestudio/one-workspace/releases/tag/v" + suite_version,
        },
        "inputs": {
            "pipkin": {"source": binary, "file": binary.name},
            "pipkin-runtime": {"source": runtime_file, "file": "PipkinVoiceStudio/runtime.zip"},
            "pipkin-contract": {"source": manifest, "file": "docs/PipkinVoiceStudio/compatibility.json"},
            "pipkin-guide": {"source": root / "docs/PIPKIN_VOICE.md", "file": "docs/PipkinVoiceStudio/guide.md"},
        },
    }
