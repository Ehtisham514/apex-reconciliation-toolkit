# APEX Prepaid Expense Roll-forward

An offline month-end close tool for one entity and one USD prepaid expense account. Open **index.html** in a modern browser. The fictional December 2026 close loads immediately. No installation, account or internet connection is needed.

## Review the December close

| Contract | Opening | Additions | December expense | Closing |
| --- | ---: | ---: | ---: | ---: |
| Business insurance | $6,200 | $0 | $3,100 | $3,100 |
| Software subscription | $0 | $3,100 | $1,700 | $1,400 |
| January support retainer | $0 | $1,500 | $0 | $1,500 |
| **Total** | **$6,200** | **$4,600** | **$4,800** | **$6,000** |

Insurance covers 92 calendar days at $100 per day. November released $3,000 and December releases $3,100. The subscription covers 31 days at $100 per day, including 17 days in December. The retainer was booked on December 20 and service starts January 1.

The demo GL closing balance is a separate input of $6,120. GL less schedule is $120. A reviewer can compare the GL activity with the contract register to investigate. The demo does not establish a cause. Change the GL input to $6,000 to see a reconciled close. Select January 2027 to see $6,000 of opening prepaids fully released.

## Use your own register

1. Download the sample register in the app. Keep its six column headers and ordering.
2. Enter the cost capitalized for each contract, its booking date and inclusive service dates. Use one unique contract ID per row. Include contracts contributing to opening balances as well as new additions.
3. Import the CSV, select the close month and enter that month's GL ending balance (debit positive). Each month's entered GL balance is kept separately while the tab stays open.
4. Export the schedule for contract-level detail, totals and the signed GL difference. A blank GL field in the export means there was no valid GL input. Keep a copy of the original register for the next session.

The model recognizes cost evenly over calendar days. Cumulative expense rounds to the nearest cent, half up. Monthly expense is cumulative expense at month-end less cumulative expense at the previous month-end. Closing prepaid equals opening plus additions less expense. Fully released and future contracts remain visible with zero period activity when applicable.

The register accepts positive USD costs, booking on or before service starts, and up to 5,000 rows / 2 MB. Credits, late bookings and terminations require separate review. The app does not post journal entries or store uploaded records after a page reload.

## Draft the monthly expense entry

Expand **Prepare draft journal entry** and review the prepaid asset account and each active contract’s expense account. The demo uses fictional account names. Imported registers start with empty account fields. Download the CSV to obtain month-end debits by contract and one balancing credit to the prepaid asset account, all labeled DRAFT.

In December the demo debits Insurance expense $3,100 and Software expense $1,700, and credits Prepaid expenses $4,800. The $120 GL discrepancy stays on the reconciliation for investigation. The export represents the full scheduled release for the month. Compare it with existing postings before using it. Repeated downloads produce the same draft for the same register, month and accounts.

## Run the calculation tests

From the repository root with Node.js 18 or newer:

```sh
node --test tests/prepaid-close.test.cjs
```

The tests exercise the same calculation and CSV code embedded in the standalone HTML.
