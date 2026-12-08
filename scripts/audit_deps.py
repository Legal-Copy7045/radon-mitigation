#!/usr/bin/env python3
"""Dependency audit: pip-audit on each requirements file; fails on any vulnerability not accepted in
regression/accepted.yaml. An acceptance names one package at one exact version, so it lapses by itself as soon as
the pinned version changes.   python3 scripts/audit_deps.py requirements-dev.txt requirements-firmware.txt"""
import json
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
accepted = {(a["package"].lower(), str(a["version"])) for a in
            (yaml.safe_load((ROOT / "regression/accepted.yaml").read_text()) or [])}
failed = False
for req in sys.argv[1:]:
    p = subprocess.run(["pip-audit", "-f", "json", "--progress-spinner", "off", "-r", req],
                       capture_output=True, text=True, cwd=ROOT)
    try:
        deps = json.loads(p.stdout)["dependencies"]
    except (ValueError, KeyError):
        print(f"{req}: pip-audit did not run\n{p.stderr[-2000:]}")
        failed = True
        continue
    for d in deps:
        vulns = [v["id"] for v in d.get("vulns", [])]
        if not vulns:
            continue
        if (d["name"].lower(), d["version"]) in accepted:
            print(f"{req}: {d['name']} {d['version']}: {len(vulns)} known, accepted (regression/accepted.yaml)")
        else:
            print(f"{req}: {d['name']} {d['version']}: {', '.join(vulns)}")
            failed = True
    if not failed:
        print(f"{req}: no unaccepted vulnerabilities")
sys.exit(1 if failed else 0)
