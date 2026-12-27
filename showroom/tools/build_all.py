"""Build every raw model. Two at a time: each one keeps several cores busy."""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
JOBS = ["build_s7.py", "build_trek.py", "show_cars.py", "npc.py"]

(HERE / "raw").mkdir(exist_ok=True)
for i in range(0, len(JOBS), 2):
    run = [(j, subprocess.Popen([sys.executable, str(HERE / j)], cwd=HERE)) for j in JOBS[i:i + 2]]
    for j, p in run:
        if p.wait():
            sys.exit(f"{j} failed")
