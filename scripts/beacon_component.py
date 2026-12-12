"""Build Beacon Dot and all runtime files owned by its Workspace package."""

import hashlib
import json
import os
import re
import subprocess
import urllib.request


def pinned(url, digest, destination):
    if not destination.exists():
        candidate = destination.with_suffix(destination.suffix + ".partial")
        try:
            with urllib.request.urlopen(url, timeout=120) as response, candidate.open("wb") as output:
                for block in iter(lambda: response.read(1024 * 1024), b""):
                    output.write(block)
            with candidate.open("rb") as source:
                if hashlib.file_digest(source, "sha256").hexdigest() != digest:
                    raise ValueError("Unexpected Beacon Dot runtime download checksum")
            candidate.replace(destination)
        finally:
            candidate.unlink(missing_ok=True)
    with destination.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != digest:
            raise ValueError("Unexpected cached Beacon Dot runtime checksum")
    return destination


def beacon_component(root, go, output, suite_version, pin):
    output.mkdir(parents=True, exist_ok=True)
    binary = output / "BeaconDot.exe"
    subprocess.run([go, "build", "-buildvcs=false", "-trimpath", "-ldflags", "-s -w",
                    "-o", str(binary), "./cmd/beacondot"], cwd=root, check=True,
                   env={**os.environ, "CGO_ENABLED": "0", "GOTOOLCHAIN": "local"})
    version = subprocess.check_output([str(binary), "--version"], text=True).strip()
    tag = pin["version"]
    if re.fullmatch(r"\d+\.\d+\.\d+", tag) is None:
        raise ValueError("Invalid bundled Node version")
    node = pinned(f"https://nodejs.org/dist/v{tag}/win-x64/node.exe", pin["windowsAmd64"],
                  output / f"node-{tag}.exe")
    licence = pinned(f"https://raw.githubusercontent.com/nodejs/node/v{tag}/LICENSE", pin["license"],
                     output / f"node-{tag}-LICENSE.txt")
    contract = output / "beacon-compatibility.json"
    contract.write_text(json.dumps({
        "schema": 1, "id": "beacon", "version": version,
        "workspaceInstallerIntegration": 26, "minimumWorkspaceVersion": "0.3.0-preview.147",
        "route": "/beacon", "oidc": True, "executable": binary.name,
        "health": "/healthz", "storage": "private-beacon-v1",
        "nodeSource": f"https://github.com/nodejs/node/tree/v{tag}",
    }, indent=2), encoding="utf-8")
    inputs = {
        "beacon": {"source": binary, "file": binary.name},
        "beacon-node": {"source": node, "file": "BeaconDot/node.exe"},
        "beacon-node-license": {"source": licence, "file": "licenses/BeaconDot-Node-LICENSE.txt"},
        "beacon-contract": {"source": contract, "file": "docs/BeaconDot/compatibility.json"},
        "beacon-guide": {"source": root / "docs/BEACON_DOT.md", "file": "docs/BeaconDot/guide.md"},
    }
    engine = root / "internal/beacondot/engine"
    for area in ("server", "web"):
        for path in sorted((engine / area).iterdir()):
            if not path.is_file() or path.is_symlink():
                raise ValueError(f"Invalid Beacon Dot {area} file: {path.name}")
            inputs[f"beacon-{area}-{path.name}"] = {
                "source": path, "file": f"BeaconDot/{area}/{path.name}"
            }
    return {
        "app": {
            "id": "beacon", "name": "Beacon Dot", "version": version,
            "description": "A personal AI assistant with shared Workspace model settings",
            "kind": "process", "package": "beacon", "executable": binary.name, "port": 9052,
            "route": "/beacon", "stripPrefix": True, "health": "/healthz",
            "depends": ["accounts"], "oidc": True, "callback": "/beacon/auth/callback",
            "args": ["--data", "${DATA}/beacon", "--listen", "127.0.0.1:${PORT}",
                     "--origin", "${ORIGIN}/beacon", "--no-browser"],
            "source": "https://github.com/oneworkspacestudio/one-workspace/releases/tag/v" + suite_version,
        },
        "inputs": inputs,
    }
