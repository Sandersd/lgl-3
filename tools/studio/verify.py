"""Verify one built worktree. A fast check is never a browser pass."""
import argparse
import os
from uuid import uuid4
import datetime as dt
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true", help="Run build, tests and size checks only")
    args = parser.parse_args()
    output = ROOT / "artifacts"
    output.mkdir(exist_ok=True)
    report = {"started": dt.datetime.now(dt.timezone.utc).isoformat(), "result": "failed",
              "browser": "not run", "checks": []}

    run_id = uuid4().hex

    def run(name, command):
        start = time.monotonic()
        status = subprocess.run(command, cwd=ROOT, timeout=210, env=dict(os.environ, STUDIO_RUN_ID=run_id))
        report["checks"].append({"name": name, "exit_code": status.returncode,
                                 "seconds": round(time.monotonic() - start, 2)})
        status.check_returncode()

    try:
        run("build and regression", ["npm", "test"])
        files = sorted(f for f in (ROOT / "dist").rglob("*") if f.is_file())
        digest = hashlib.sha256()
        for item in files:
            digest.update(item.relative_to(ROOT / "dist").as_posix().encode() + b"\0")
            digest.update(hashlib.sha256(item.read_bytes()).digest())
        report["build_sha256"] = digest.hexdigest()
        report["bytes"] = sum(p.stat().st_size for p in files)
        report["shell_bytes"] = sum(p.stat().st_size for p in files if p.parent == ROOT / "dist")
        if report["bytes"] > 18_000_000 or report["shell_bytes"] > 90_000:
            raise RuntimeError("Review the size change against docs/DESIGN.md")
        if not args.offline:
            report["evidence"] = "artifacts/browser/" + run_id
            report["browser"] = "failed"
            run("browser", [sys.executable, "tools/studio/browser.py"])
            report["browser"] = "passed"
        report["result"] = "offline checks passed" if args.offline else "passed"
    finally:
        (output / "verification.json").write_text(json.dumps(report, indent=2) + "\n")
        print(json.dumps(report))


if __name__ == "__main__":
    main()
