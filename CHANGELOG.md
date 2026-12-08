# Changelog

All notable changes to this project. Newest first; format from [Keep a Changelog](https://keepachangelog.com).

## [0.1.0] - 2026-12-08

### Added
- Project set up to the owner's project standard 1.6.2: CI (pull requests, release on a merged version bump, weekly
  full run), privacy guard, secret scanning, CodeQL, Dependabot with auto-merge, and the regression suite.
- Dependency audit (`scripts/audit_deps.py`) that fails on any vulnerability not accepted in
  `regression/accepted.yaml` for one exact package version.
- ESPHome firmware check (`scripts/firmware_check.sh`) used by CI and the regression's device stage.
