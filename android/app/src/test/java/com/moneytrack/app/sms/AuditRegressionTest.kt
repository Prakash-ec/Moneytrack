package com.moneytrack.app.sms

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AuditRegressionTest {

    @Test
    fun `user edits via TransactionStore upsert forceUserEdit override merged fields`() {
        val dir = Files.createTempDirectory("mt-store-edit").toFile()
        try {
            val store = TransactionStore(dir)
            val original = TransactionRecord(
                id = "tx-edit-1",
                status = CandidateStatus.PENDING_REVIEW,
                parsed = ParsedTransaction(
                    amountPaise = 45000L,
                    merchant = "Old Merchant",
                    reference = "REF-1",
                    transactionDate = "2026-11-10",
                    transactionDateTime = null,
                    status = TxnStatus.DEBIT,
                    categorySuggestion = "Food",
                    note = "Old Note",
                    sender = "AD-HDFCBK",
                    timestampMs = 1700000000000L,
                    evidence = "Debited Rs 450 at Old Merchant",
                ),
                reason = "Needs review",
                createdAtMs = 1700000000000L,
            )
            store.upsert(original)

            val edited = original.copy(
                status = CandidateStatus.READY_TO_SYNC,
                reason = "Updated by user",
                parsed = original.parsed.copy(
                    amountPaise = 52000L,
                    merchant = "Edited Merchant",
                    transactionDate = "2026-11-12",
                    note = "Corrected bill split",
                    categorySuggestion = "Groceries",
                ),
            )
            val saved = store.upsert(edited, forceUserEdit = true)
            assertEquals(52000L, saved.parsed.amountPaise)
            assertEquals("Edited Merchant", saved.parsed.merchant)
            assertEquals("2026-11-12", saved.parsed.transactionDate)
            assertEquals("Corrected bill split", saved.parsed.note)
            assertEquals("Groceries", saved.parsed.categorySuggestion)
            assertEquals(CandidateStatus.READY_TO_SYNC, saved.status)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `TransactionStore persists queue safely without NIO Files dependency`() {
        val dir = Files.createTempDirectory("mt-store-save").toFile()
        try {
            val store = TransactionStore(dir)
            val rec = TransactionRecord(
                id = "tx-save-1",
                status = CandidateStatus.READY_TO_SYNC,
                parsed = ParsedTransaction(
                    amountPaise = 19900L,
                    merchant = "Store",
                    reference = "REF-99",
                    transactionDate = "2026-11-20",
                    transactionDateTime = null,
                    status = TxnStatus.CREDIT,
                    categorySuggestion = "Refunds",
                    note = "Refund",
                    sender = "AD-ICICIB",
                    timestampMs = 1700000000000L,
                    evidence = "Credited Rs 199 to a/c XX1234",
                ),
                reason = "Credit",
                createdAtMs = 1700000000000L,
            )
            store.saveQueue(listOf(rec))
            // Second overwrite tests replacing existing file on disk
            store.saveQueue(listOf(rec.copy(status = CandidateStatus.SYNCED)))
            val reloaded = store.loadQueue()
            assertEquals(1, reloaded.size)
            assertEquals(CandidateStatus.SYNCED, reloaded[0].status)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `C26 allows legitimate bank confirmation containing reward keyword`() {
        val parsed = ParsedTransaction(
            amountPaise = 50000L,
            merchant = "HDFC Cashback Reward",
            reference = "REF7788",
            transactionDate = "2026-11-20",
            transactionDateTime = null,
            status = TxnStatus.CREDIT,
            categorySuggestion = "Other Income",
            note = "Credited cashback",
            sender = "AD-HDFCBK",
            timestampMs = 1700000000000L,
            evidence = "Rs. 500.00 credited to a/c XX1234 towards Cashback Reward.",
        )
        val decision = SmsEligibility.decide(
            parsed,
            "rs. 500.00 credited to a/c xx1234 towards cashback reward.",
        )
        assertEquals(CandidateStatus.READY_TO_SYNC, decision.status)
    }

    @Test
    fun `C2 and C17 do not fall back to expenses for CREDIT or UNKNOWN network errors`() {
        val creditRecord = TransactionRecord(
            id = "tx-credit-netfail",
            status = CandidateStatus.READY_TO_SYNC,
            parsed = ParsedTransaction(
                amountPaise = 100000L,
                merchant = "Employer",
                reference = "UTR-1",
                transactionDate = "2026-11-20",
                transactionDateTime = null,
                status = TxnStatus.CREDIT,
                categorySuggestion = "Salary",
                note = "Salary credited",
                sender = "AD-HDFCBK",
                timestampMs = 1700000000000L,
                evidence = "Credited Rs 1000 to a/c XX1234",
            ),
            reason = "Completed credit",
            createdAtMs = 1700000000000L,
        )
        val result = SyncWorker.syncTransaction(
            backendUrl = "http://127.0.0.1:1",
            record = creditRecord,
            activeTypes = emptyList(),
            authToken = "dummy-token",
        )
        assertFalse(result.created)
        assertFalse(result.replayed)
        assertNull(result.expenseId)
        assertNotNull(result.error)
    }

    @Test
    fun `SmsParser uses BigDecimal exact paise and distinguishes reversed back credit vs standalone reversal`() {
        val exactDecimal = SmsParser.parse("Debited Rs 19.99 from A/c XX1234 at Cafe", "AD-HDFCBK", 1700000000000L)
        assertEquals(1999L, exactDecimal.amountPaise)
        assertEquals(TxnStatus.DEBIT, exactDecimal.status)

        val largeDecimal = SmsParser.parse("Spent Rs.12,118.09 using Card XX4321", "AD-HDFCBK", 1700000000000L)
        assertEquals(1211809L, largeDecimal.amountPaise)

        val creditedReversal = SmsParser.parse("Rs.250.00 reversed back to your A/c XX1234", "AD-HDFCBK", 1700000000000L)
        assertEquals(TxnStatus.CREDIT, creditedReversal.status)

        val standaloneReversal = SmsParser.parse("Reversal of ₹200 processed to your account.", "AD-HDFCBK", 1700000000000L)
        assertEquals(TxnStatus.REVERSAL, standaloneReversal.status)
    }

    @Test
    fun `TransactionStore recovers from corrupt JSON and supports updateSyncOutcome`() {
        val dir = Files.createTempDirectory("mt-corrupt-recover").toFile()
        try {
            File(dir, QUEUE_FILE_NAME).writeText("{corrupt json")
            File(dir, SETTINGS_FILE_NAME).writeText("{broken settings")

            val store = TransactionStore(dir)
            assertTrue(store.loadQueue().isEmpty())
            val settings = store.getSettings()
            assertEquals(DEFAULT_PRODUCTION_BACKEND_URL, settings.backendUrl)
            assertTrue(dir.listFiles()?.any { it.name.contains(".corrupt.") } == true)

            val readyRecord = TransactionRecord(
                id = "tx-outcome-1",
                status = CandidateStatus.READY_TO_SYNC,
                parsed = ParsedTransaction(
                    amountPaise = 50000L,
                    merchant = "Shop",
                    reference = "REF-OUT-1",
                    transactionDate = "2026-11-20",
                    transactionDateTime = null,
                    status = TxnStatus.DEBIT,
                    categorySuggestion = "Food",
                    note = "Note",
                    sender = "AD-HDFCBK",
                    timestampMs = 1700000000000L,
                    evidence = "Debited Rs 500",
                ),
                reason = "Ready",
                createdAtMs = 1700000000000L,
            )
            store.upsert(readyRecord)
            val downgraded = store.updateSyncOutcome(
                id = "tx-outcome-1",
                status = CandidateStatus.PENDING_REVIEW,
                error = "Queued on server",
                retryCount = 1,
            )
            assertNotNull(downgraded)
            assertEquals(CandidateStatus.PENDING_REVIEW, downgraded!!.status)
            assertEquals(CandidateStatus.PENDING_REVIEW, store.loadQueue().first().status)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `SyncWorker parseExpenseTypesJson parses nested JSON objects and filters archived types`() {
        val json = """
            {
              "items": [
                {"id": 1, "name": "Food & Dining", "category": "Food", "is_archived": false, "meta": {"color": "#111"}},
                {"id": 2, "name": "Old Type", "category": "Other", "archived": true},
                {"id": 3, "name": "Café ☕", "category": null, "is_archived": false}
              ]
            }
        """.trimIndent()
        val parsed = SyncWorker.parseExpenseTypesJson(json)
        assertEquals(2, parsed.size)
        assertEquals(1, parsed[0].id)
        assertEquals("Food & Dining", parsed[0].name)
        assertEquals(3, parsed[1].id)
        assertEquals("Café ☕", parsed[1].name)
        assertNull(parsed[1].category)
    }

    @Test
    fun `multipart reassembled SMS deduplicates via SmsReconciliation`() {
        val part1 = "Your A/c XX1234 is debited for Rs.750.00 on 20-11-26 "
        val part2 = "via UPI Ref 123456789012 to Swiggy"
        val combined = part1 + part2
        val parsed = SmsParser.parse(combined, "AD-HDFCBK", 1700000000000L)
        assertEquals(75000L, parsed.amountPaise)
        assertEquals("123456789012", parsed.reference)
        assertEquals(TxnStatus.DEBIT, parsed.status)

        val stored = TransactionRecord(
            id = "tx-mp-1",
            status = CandidateStatus.PENDING_REVIEW,
            parsed = parsed,
            reason = "Existing",
            createdAtMs = 1700000000000L,
        )
        val duplicate = TransactionRecord(
            id = "tx-mp-2",
            status = CandidateStatus.PENDING_REVIEW,
            parsed = parsed,
            reason = "Followup",
            createdAtMs = 1700000005000L,
        )
        val outcome = SmsReconciliation.reconcile(duplicate, listOf(stored))
        assertTrue(outcome.isExactDuplicate)
    }

    @Test
    fun `Phase 15 credit card spend, ambiguous UPI alert, Fresh Market, verify text, and equal-to-balance amount`() {
        // 1. Credit card spend containing "Credit Card" must classify as DEBIT, not CREDIT income
        val ccSpend = SmsParser.parse(
            "Rs. 1,450.00 spent on your HDFC Bank Credit Card ending 4321 at Amazon on 27-Nov-26.",
            "AD-HDFCBK",
            1700000000000L,
        )
        assertEquals(TxnStatus.DEBIT, ccSpend.status)
        assertEquals(145000L, ccSpend.amountPaise)
        assertEquals(FinancialTxnType.CARD_PAYMENT, ccSpend.classification)

        // 2. Ambiguous alert with generic "UPI"/"transaction" and no debit verb stays UNKNOWN (Ambiguity over deduction)
        val ambig = SmsParser.parse(
            "UPI transaction alert Rs. 200.00 on card XX7777.",
            "AD-HDFCBK",
            1700000000000L,
        )
        assertEquals(TxnStatus.UNKNOWN, ambig.status)
        assertEquals(FinancialTxnType.AMBIGUOUS_REVIEW, ambig.classification)

        // 3. Genuine merchant "Fresh Market" + "verify" notice is not misclassified as Promo or OTP
        val marketDebit = SmsParser.parse(
            "A/c XX1234 debited by Rs. 320.00 at Fresh Market. If not done by you, call 180012345 to verify.",
            "AD-HDFCBK",
            1700000000000L,
        )
        assertEquals(TxnStatus.DEBIT, marketDebit.status)
        assertEquals(32000L, marketDebit.amountPaise)

        // 4. Amount equal to remaining balance is still extracted using span exclusion
        val equalBal = SmsParser.parse(
            "A/c XX1234 debited by Rs. 500.00 on 27-Nov-26. Avail Bal: Rs. 500.00.",
            "AD-HDFCBK",
            1700000000000L,
        )
        assertEquals(TxnStatus.DEBIT, equalBal.status)
        assertEquals(50000L, equalBal.amountPaise)
        assertEquals(50000L, equalBal.availableBalancePaise)
    }
}
