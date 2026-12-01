# MoneyTrack — Frontend Feature & UX Audit (`Phase 11`)

**Audit Date:** 2026-12-01  
**Stack Audited:** React 18, TypeScript 5.7, Vite 6.4.5, Tailwind CSS 3, React Router 7, React Hook Form + Zod.

## 1. Inspected UI Surfaces & Architecture

- **Routes (`frontend/src/App.tsx`):** Public routes (`/welcome`, `/login`, `/register`) and protected `AppLayout` shell wrapping `/`, `/transactions`, `/analytics`, `/expenses`, `/income`, `/budgets`, `/bank-accounts`, `/transfers`, `/breakdown`, `/expense-types`, `/expense-types/:typeId`, `/trends`, `/settings`, `/sms-review`, `/scanner`, `/security`, `/weekly-report`, `/report`, `/weekly`, `/notifications`, plus `NotFoundPage` fallback (`*`).
- **Core Modals & Sheets:** `Modal.tsx` (`role="dialog"`, modal stack, focus restoration, `Escape` closing), `CommandPalette.tsx`, `ExpenseForm.tsx`, `TypeSelectSheet.tsx`, `ReceiptScannerModal.tsx`, `ConfirmDialog.tsx`.
- **Offline Queue & Sync:** `frontend/src/services/offlineQueue.ts` + `AppLayout.tsx` online reconnect flushing.

## 2. Live Browser Interactive Verification (Headless Chromium CDP)

Executed against live Vite dev server (`127.0.0.1:5173`) backed by FastAPI preview backend (`127.0.0.1:8000`) seeded cleanly on disposable `live_preview.db`:

| Check | Desktop (`1280x800`) | Mobile (`390x844`) | Result |
|---|---|---|---|
| Layout horizontal overflow (`scrollWidth - innerWidth <= 0`) | 11 routes checked (`/`, `/transactions`, `/budgets`, `/analytics`, `/bank-accounts`, `/expense-types`, `/settings`, `/notifications`, `/security`, `/sms-review`, `/transfers`), `-15` to `0` px | 7 routes checked (`/`, `/transactions`, `/budgets`, `/analytics`, `/bank-accounts`, `/settings`, `/sms-review`), `0` px | PASS |
| Landmark & heading structure | `h1Count === 1`, `hasMain === true` on all 11 routes | Verified mobile rendering | PASS |
| Modal dialog semantics & Escape close (`Modal.tsx`) | `dialogVisible: true`, `closedOnEsc: true` | Verified | PASS |
| Command Palette ARIA role (`CommandPalette.tsx`) | `commandPaletteHasDialogRole: true` | Verified | PASS |
| Light / Dark theme toggle (`/settings`) | `themeSwitchWorks: true` | Verified | PASS |
| Console errors / Failed network requests (`>=400`) | `consoleErrors: []`, `failedRequests: []` | `consoleErrors: []`, `failedRequests: []` | PASS |
| Add Expense modal submission flow | Client validation kept modal open when `expense_type_id` was unset (`submitAttempt.ok: true`, `dialogClosedAfterSave: false`, `failedRequests: []`) | Verified form prevents incomplete post cleanly | PASS (Validation Guard) |

## 3. Defects Discovered & Remediated in Frontend (`Phase 15C`)

1. **`AppLayout.tsx` Infinite Offline Retry Loop:** `useEffect` previously re-triggered `handleSyncOffline()` continuously whenever `syncingOffline` toggled back to `false` with failed items remaining in queue. Fixed via `autoSyncedOnOnlineRef` so auto-sync runs once per online session until offline/online transition or manual retry.
2. **`CommandPalette.tsx` Missing Dialog Semantics & Light-Mode Selected Contrast:** Selected rows used white text/badges (`text-white`, `bg-white/20`) on light surface backgrounds and lacked `role="dialog"` / `aria-modal="true"`. Added accessible dialog attributes and switched selected highlight tokens to theme-safe `bg-primary` / `text-primary` / `text-muted`.
3. **`TypeSelectSheet.tsx` Nested `Escape` Propagation:** Pressing `Escape` inside the category picker closed both the sheet and parent `ExpenseForm` modal. Updated `keydown` listener to `{ capture: true }` with `stopImmediatePropagation()` + `stopPropagation()`.
4. **`SmsReviewPage.tsx` Simulated Web Items Writing to Real DB:** In non-native web preview mode, approving `sim-*` demo SMS items previously invoked `api.ingestSms(...)` against the live backend. Guarded `!item.id.startsWith('sim-')` across single confirm, edit-confirm, and bulk confirm so simulated web rows stay local to preview.
5. **`BankAccountsPage.tsx` & `utils/currency.ts` Zero-Balance Snapshot Rejection:** `parseRupeesToPaise()` rejects `0`, blocking legitimate `₹0.00` account balance reporting. Added `parseNonNegativeRupeesToPaise()` allowing `0.00`.
6. **`TrendsPage.tsx` Timezone Weekday Drift:** Replaced `new Date(point.date).getDay()` with `parseISODate(point.date).getUTCDay()`.
7. **`ScannerPage.tsx` ObjectURL Leak & Cloud OCR Copy:** Added `URL.revokeObjectURL` cleanup on file replacement and unmount, and corrected privacy notice to accurately state receipts are sent to MoneyTrack's receipt parser (`groq_vision.py`) and not permanently stored.
8. **`ExpenseForm.tsx` `quickPrefs` Payment Method Binding:** Replaced non-functional `<option selected>` attribute with default form binding via `normalizePaymentMethod(... quickPrefs?.paymentMethod)`.

## 4. Automated Verification Summary

- `npm --prefix frontend run typecheck` (`tsc --noEmit`): **0 errors**
- `npm --prefix frontend run test` (`vitest run --pool=forks`): **10 test files, 84 tests passed**
- `npm --prefix frontend run build` (`vite build`): **PASS** (`built in 17.02s`)
