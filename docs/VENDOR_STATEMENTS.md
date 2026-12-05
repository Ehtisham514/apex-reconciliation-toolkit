# Vendor statement reconciliation

[Open the live workpaper](https://ehtisham514.github.io/apex-reconciliation-toolkit/tools/vendor-statement/) · [Back to the directory](START_HERE.md)

## Both balances matched. Two transactions were missing.

The opening screen runs a fictional October close for Alder Works and Harbor Industrial Supply. Three invoices for $7,200, $6,800 and $4,400 appear on both sources. The supplier also lists a $750 invoice and a −$750 credit. The AP ledger omits both. Each source therefore totals **$18,400**. The difference is zero and **two document groups still need review**.

| Supplier reference | Supplier line | Ledger evidence | Next action |
|---|---:|---|---|
| INV-1097 | 5 | Absent from the imported open items | Obtain the invoice and verify posting date, vendor and approval. |
| CR-021 | 6 | Absent from the imported open items | Obtain the credit note and verify recording or allocation. |

The **Difference** column shows supplier statement less AP ledger for each reference. In the fictional example, INV-1097 contributes +$750 and CR-021 contributes −$750, giving a $0 total difference. Each item still needs review. Repeated references and date differences also remain exceptions when their net difference is zero.

Choose **Matched documents** to see the other three references. **Export follow-up CSV** writes the exceptions, filenames, original line numbers, signed open amounts and suggested actions. If a group contains multiple records, the export includes each record on its own line.

## Reconcile your files

1. Export the supplier’s open items and your AP open items **as of the same date**. Prepare copies and retain the original reports. Map the eight headings below. The review covers one legal entity, vendor and currency at a time.
2. Select **Use my files**. Download the example CSVs there if you want to test the workflow. Both example closing balances are 18400.00.
3. Select each UTF-8 CSV and independently enter its closing balance from the corresponding original report. Select **Reconcile files**. If either sum differs from its control balance, correct the input or investigate the source before running again.
4. Review each exception against the underlying invoice, credit or remittance. Export supports follow-up and does not authorize an accounting entry or payment. A zero difference alone does not close the exceptions.

| CSV heading | Meaning |
|---|---|
| entity, vendor | Consistent legal entity and supplier identifiers in both exports. Use the same mapped identifier where source names differ. |
| currency | One three-letter currency code. Amounts support up to two decimal places. |
| as_of | Shared reporting date in YYYY-MM-DD format. |
| document_date | Original document date, on or before the reporting date. A difference between sources goes to review. |
| type | invoice, credit, or payment. Use payment only for an outstanding unapplied payment. |
| reference | Invoice, credit or payment reference. Preserve leading zeros and punctuation. |
| open_amount | Signed balance still open at the cutoff. Invoices are positive. Credits and unapplied payments are negative. |

Use the outstanding balance after payments and allocations as of the cutoff. Exclude settled documents and opening or closing balance lines. If your statement lists period activity, first derive the open items from the underlying records. Fully offset or settled items absent from both files are outside the comparison. Where a credit has already reduced an invoice’s open amount, include only any **remaining unapplied** portion of that credit separately.

## Matching and traceability

- Entity, vendor, currency and reporting date must agree across all populated rows. Entity, vendor and reference comparisons ignore case and surrounding whitespace. Internal characters and punctuation remain significant.
- The tool groups by document type and reference within the verified scope. A match requires exactly one record on each side with the same date and signed amount to the cent. Repeated references stay open for review, including possible split payments.
- The balance difference is **supplier statement less AP ledger**. The signed contribution of each exception record is its open amount on the supplier side, or the negative of its open amount on the ledger side. These contributions sum to the displayed difference.
- CSV evidence uses the physical line on which the record begins. The header occupies line 1. Every reported amount uses integer cents internally. Screen results use pages of 40 reference groups. CSV export includes all exceptions across all pages.
- Each file supports up to 5,000 open items and 3 MiB. Map or split larger populations by vendor, entity, currency and reporting date with independent control totals. A header-only export is supported for a genuinely empty side with a zero balance. Its identity and cutoff must be verified against the original zero-balance report. Two empty exports cannot establish a scope.
- This tool compares normalized CSVs. Obtain authoritative reports from your own systems. A suggested follow-up cannot establish that an invoice is valid or payable. The workpaper has no payment or posting integration.

## Privacy and offline use

Imports stay in browser memory. **Clear files** clears the inputs and results. A downloaded CSV remains wherever you saved it. For offline use, download the repository and open [the tool’s index.html](../tools/vendor-statement/index.html) with its accompanying scripts and stylesheet in the same folder.

[Accounting background on supplier statement reconciliations from ACCA](https://www.accaglobal.com/pk/en/student/exam-support-resources/foundation-level-study-resources/fa1/technical-articles/supplier-statement-reconciliations.html). The example, product and implementation are independent of ACCA.
