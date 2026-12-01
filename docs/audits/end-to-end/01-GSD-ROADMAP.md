# MoneyTrack — GSD Audit Roadmap (`Phases 07–17`)

**Milestone:** `v3.0 — Complete End-to-End Application Functional Audit`  
**Baseline Anchor:** `.planning/ROADMAP.md` (Phases `01–05` completed v2.0 baseline; Phase `06` final APK build held pending this audit gate).

## Phase Sequence

| Phase | Name | Requirement | Status | Plan & Verification Artifacts |
|---|---|---|---|---|
| 07 | Complete Feature Inventory | `AUD-01` | Complete | `.planning/phases/07-feature-inventory/` |
| 08 | Android App & SMS Automation Audit | `AUD-02` | Complete | `.planning/phases/08-android-app-and-sms-audit/` |
| 09 | Backend API & Database Integrity Audit | `AUD-03` | Complete | `.planning/phases/09-backend-api-and-db-audit/` |
| 10 | Financial Correctness Audit | `AUD-04` | Complete | `.planning/phases/10-financial-correctness-audit/` |
| 11 | Frontend UX & Interactive Workflow Audit | `AUD-05` | Complete | `.planning/phases/11-frontend-ux-and-interactions/` |
| 12 | Data Export, Backup & Restore Audit | `AUD-06` | Complete | `.planning/phases/12-backup-export-restore-audit/` |
| 13 | Security & Privacy Audit | `AUD-07` | Complete | `.planning/phases/13-security-and-privacy-audit/` |
| 14 | Feature Limitations Matrix & Journeys A–L | `AUD-08` | Complete | `.planning/phases/14-feature-limitations-and-journeys/` |
| 15 | Prioritized Defect Register & Remediation | `AUD-09` | Complete | `.planning/phases/15-defect-register-and-remediation/` |
| 16 | Full Regression & Evidence Verification | `AUD-10` | Complete | `.planning/phases/16-final-regression-verification/` |
| 17 | Audit Documentation & Release Gate | `AUD-11` | Complete | `.planning/phases/17-audit-documentation-and-release-gate/` |

## Mandatory Phase Contract (Applied Across Phases `07–17`)

Each phase plan captures all ten required engineering gates:
1. Objective
2. Features to inspect
3. Individual test cases
4. Expected behaviour
5. Actual behaviour
6. Required evidence
7. Identified limitations
8. Severity of defects
9. Dependencies
10. Completion criteria

## Deferred Gate Scope

- **Phase `06-full-verification-apk-release` (`REL-01..REL-04`)** remains deferred intentionally per project instructions: no final APK (`assembleDebug` / `assembleRelease`), git push, Render deployment, or production DB mutation was executed during this audit.
