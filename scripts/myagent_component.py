"""Add the pinned My Agent standalone build using the Workspace process contract."""

import json


def myagent_component(root, cache, pin, asset):
    binary = asset(pin["binary"], cache)
    notices = asset(pin["notices"], cache)
    version = pin["binary"]["tag"].removeprefix("v")
    contract = cache / "myagent-compatibility.json"
    contract.write_text(json.dumps({
        "schema": 1, "id": "myagent", "version": version,
        "workspaceInstallerIntegration": 28, "route": "/myagent",
        "oidc": True, "executable": "MyAgent.exe", "health": "/healthz",
        "storage": "private-myagent-v1",
        "runtimeSetup": "explicit-owner-install",
    }, indent=2), encoding="utf-8")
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
            "myagent-contract": {"source": contract, "file": "docs/MyAgent/compatibility.json"},
            "myagent-guide": {"source": root / "docs/MY_AGENT.md", "file": "docs/MyAgent/guide.md"},
            "myagent-notices": {"source": notices, "file": "licenses/MyAgent-THIRD-PARTY-LICENSES.txt"},
            "myagent-license": {"source": root / "LICENSE", "file": "licenses/MyAgent-LICENSE.txt"},
        },
    }
