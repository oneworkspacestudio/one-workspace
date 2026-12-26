"""Use a metadata-only startup check with the local Flash 0.4.0 runtime."""

import argparse
from pathlib import Path
import shutil


def prepare(root):
    engine = root / ".venv/Lib/site-packages/acemusic/engine.py"
    installed = engine.read_text(encoding="utf-8")
    if "# In staged mode, audio workers load on the first render." in installed:
        return
    backup = root / "rollback" / "engine-0.4.0-upstream.py"
    source = backup.read_text(encoding="utf-8") if backup.exists() else installed

    changes = {
        "                    music=True,\n                    seed=831001,":
            "                    music=False,\n                    seed=831001,",
        "                self.check_warmup(warm)\n            self.refresh_info()": '''                if warm.status != "complete" or not any(event["event"] == "metadata" for event in warm.events):
                    detail = next((event["message"] for event in warm.events if event["event"] == "error"), warm.status)
                    raise RuntimeError(f"Flash plan-only warmup did not produce metadata: {detail}")
            # In staged mode, audio workers load on the first render.
            if not self.pipeline.staged:
                for worker in dict.fromkeys(self.pipeline.workers[name] for name in ("dit", "decoder")):
                    worker.wait_ready()
            self.refresh_info()''',
        "options = validate_options(dict(preset, abc=False, music=True, seed=831001, duration=1.28))":
            "options = validate_options(dict(preset, abc=False, music=False, seed=831001, duration=1.28))",
    }
    for before, after in changes.items():
        if source.count(before) != 1:
            raise RuntimeError("The installed Flash startup code does not match the expected 0.4.0 release.")
        source = source.replace(before, after)
    compile(source, str(engine), "exec")
    backup.parent.mkdir(exist_ok=True)
    if not backup.exists():
        shutil.copy2(engine, backup)
    staged = engine.with_suffix(".staged")
    staged.write_text(source, encoding="utf-8")
    staged.replace(engine)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", type=Path, default=Path(__file__).resolve().parent)
    prepare(parser.parse_args().root)
    print("Flash is configured for a metadata-only startup check.")
