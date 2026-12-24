"""Copy this extracted release to the requested Windows folder, then launch it."""
import shutil
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent
TARGET = Path(r"C:\github\obsidianfeed")


def install(source, target):
    source = source.resolve()
    target = target.resolve()
    if source == target:
        return target
    if target.is_relative_to(source):
        raise ValueError("Extract the ZIP outside the destination first.")
    if target.exists() and (not target.is_dir() or any(target.iterdir())):
        raise FileExistsError(f"{target} already contains files. Nothing was overwritten. "
                              "Use run.cmd in the extracted copy or choose a new folder manually.")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, target, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("data", ".git", "__pycache__", "*.pyc", ".venv"))
    return target


if __name__ == "__main__":
    if sys.platform != "win32":
        raise SystemExit("On Linux or macOS run python3 server.py --open directly.")
    try:
        dest = install(APP, TARGET)
    except (OSError, ValueError) as error:
        raise SystemExit(str(error))
    print(f"Project location: {dest}", flush=True)
    raise SystemExit(subprocess.call([sys.executable, "server.py", "--open"], cwd=dest))
