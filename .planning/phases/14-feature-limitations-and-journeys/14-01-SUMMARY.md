---
phase: 14-feature-limitations-and-journeys
plan: 01
subsystem: qa-journeys
tags: [e2e, user-journeys, limitations]
requires: [phase-08, phase-10, phase-11, phase-12, phase-13]
provides:
  - End-to-end Journeys A–L verification suite and honest capability limitations matrix
affects: [phase-15, phase-16, phase-17]
key-files:
  created:
    - backend/tests/test_user_journeys_e2e.py
    - docs/audits/end-to-end/10-USER-JOURNEY-TEST-RESULTS.md
    - docs/audits/end-to-end/11-FEATURE-LIMITATIONS.md
  modified: []
requirements-completed: [AUD-08]
completed: 2026-12-01
---

# Phase 14: Feature Limitations Matrix & User Journeys A–L Summary

Executed full-stack user journeys A through L (`test_user_journeys_e2e.py` + Chromium CDP checks) and authored the real-world feature limitations classification table in `11-FEATURE-LIMITATIONS.md`.
