"""Add the pinned My Agent standalone build using the Workspace process contract."""

def myagent_component(root, cache, pin, asset):
    binary = asset(pin["binary"], cache)
    notices = asset(pin["notices"], cache)
    version = pin["binary"]["tag"].removeprefix("v")
    licenses = cache / "myagent-licenses.txt"
    licenses.write_text(
        (root / "LICENSE").read_text(encoding="utf-8") + "\n\n"
        + notices.read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    return {
        "app": {
            "id": "myagent", "name": "My Agent", "version": version,
            "description": "Manage a Windows Codex worker for scoped DeepSeek tasks",
            "kind": "process", "package": "myagent", "executable": "MyAgent.exe",
            "port": 9054, "route": "/myagent", "stripPrefix": True,
            "health": "/healthz", "depends": ["accounts"], "oidc": True,
            "callback": "/myagent/auth/callback",
            "args": ["--data", "${DATA}/myagent", "--listen", "127.0.0.1:${PORT}",
                     "--origin", "${ORIGIN}/myagent", "--no-browser", "--resume"],
            "source": f"https://github.com/{pin['binary']['repository']}/releases/tag/{pin['binary']['tag']}",
        },
        "inputs": {
            "myagent": {"source": binary, "file": "MyAgent.exe"},
            "myagent-guide": {"source": root / "docs/MY_AGENT.md", "file": "docs/MyAgent/guide.md"},
            "myagent-license": {"source": licenses, "file": "licenses/MyAgent-LICENSES.txt"},
        },
    }
