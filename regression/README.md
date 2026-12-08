# Regression

The project standard's regression (STANDARD.md section 3). Stages: `ci`, `unit`, `device` (ESPHome compile), `manual`.
`standard.py` is vendored from the standard's kit and never edited here. Commands:

```bash
python3 regression/run.py check            # ci + unit, before a PR is marked ready
python3 regression/run.py                  # every stage
python3 regression/run.py full-check-due   # whether a release needs a full check first
```
