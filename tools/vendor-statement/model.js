/* APEX vendor statement reconciliation. CSV, date and exact-cents helpers
   are adapted from the standalone APEX Accounting Workbench (MIT). */
(function (root) {
  "use strict";
  const MAX_BYTES = 3 * 1024 * 1024;
  const MAX_ROWS = 5000;
  const HEADERS = ["entity", "vendor", "currency", "as_of", "document_date", "type", "reference", "open_amount"];
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    const rows = [];
    let cells = [], value = "", quoted = false, closed = false, line = 1, start = 1;
    function finishCell() { cells.push(value); value = ""; closed = false; }
    function finishRow() {
      const explicitCells = cells.length > 0 || closed;
      finishCell();
      if (explicitCells || cells.some(cell => cell.trim() !== "")) rows.push({ cells, line: start });
      cells = [];
    }
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }
        else if (char === '"') { quoted = false; closed = true; }
        else { value += char; if (char === "\n" || (char === "\r" && text[i + 1] !== "\n")) line++; }
      } else if (char === ",") finishCell();
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && text[i + 1] === "\n") i++;
        finishRow(); line++; start = line;
      } else if (char === '"') {
        if (value.length || closed) throw new Error(`Line ${line}: unexpected quote; quote the whole CSV field.`);
        quoted = true;
      } else if (closed) {
        if (!/[ \t]/.test(char)) throw new Error(`Line ${line}: unexpected text after a closing quote.`);
      } else value += char;
    }
    if (quoted) throw new Error(`Line ${start}: unclosed quoted field.`);
    if (value.length || cells.length || closed) finishRow();
    return rows;
  }

  function moneyToCents(raw) {
    let value = String(raw).trim(), negative = false;
    if (/^\(.*\)$/.test(value)) {
      negative = true; value = value.slice(1, -1).trim();
      if (/^[+-]/.test(value)) throw new Error("Parenthesized amounts cannot also have a sign.");
    }
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value))
      throw new Error(`Invalid amount ${JSON.stringify(raw)}; use at most two decimals and no currency symbol.`);
    if (value.startsWith("-")) negative = true;
    value = value.replace(/^[+-]/, "").replace(/,/g, "");
    const [whole, fraction = ""] = value.split(".");
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
    if (cents > 999999999999999n) throw new Error("Amount exceeds the supported transaction limit.");
    return negative ? -cents : cents;
  }

  function formatMoney(cents) {
    const sign = cents < 0n ? "-" : "", absolute = cents < 0n ? -cents : cents;
    return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
  }

  function dateToDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) throw new Error("Dates must use YYYY-MM-DD.");
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
      throw new Error(`Invalid calendar date ${value}.`);
    return date.getTime() / 86400000;
  }

  function csvCell(value, numeric = false) {
    let text = String(value == null ? "" : value);
    if (!numeric && /^\s*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function makeCSV(headers, rows, numericColumns = []) {
    const numbers = new Set(numericColumns);
    return [headers.map(value => csvCell(value)).join(","), ...rows.map(row => row.map((value, index) => csvCell(value, numbers.has(index))).join(","))].join("\r\n") + "\r\n";
  }

  function parseSource(text) {
    if (new TextEncoder().encode(text).length > MAX_BYTES) throw Error("Maximum file size is 3 MiB.");
    const [heading, ...data] = parseCSV(text);
    if (!heading) throw Error("The CSV is empty.");
    const fields = heading.cells.map(cell => cell.trim().toLowerCase());
    if (fields.length > 64 || fields.includes("") || new Set(fields).size !== fields.length)
      throw Error("Use up to 64 unique, nonempty column headings.");
    const missing = HEADERS.filter(name => !fields.includes(name));
    if (missing.length) throw Error("Missing columns: " + missing.join(", "));
    if (data.length > MAX_ROWS) throw Error("Maximum 5,000 open items per file.");
    return data.map(({ cells, line }) => {
      try {
        if (cells.length !== fields.length) throw Error("Column count differs from the header.");
        const item = {};
        for (const name of HEADERS) {
          const value = cells[fields.indexOf(name)].trim();
          if (!value || value.length > 256) throw Error(name + " must contain 1–256 characters.");
          item[name] = value;
        }
        item.currency = item.currency.toUpperCase();
        if (!/^[A-Z]{3}$/.test(item.currency)) throw Error("Use a three-letter currency code.");
        if (dateToDay(item.document_date) > dateToDay(item.as_of)) throw Error("Document date is later than the reporting date.");
        item.type = item.type.toLowerCase();
        if (!["invoice", "credit", "payment"].includes(item.type))
          throw Error("Use invoice, credit or payment for type.");
        const cents = moneyToCents(item.open_amount);
        if (item.type === "invoice" ? cents <= 0n : cents >= 0n)
          throw Error("Use positive open invoices and negative open credits or unapplied payments. Exclude settled items.");
        return { ...item, cents, line };
      } catch (err) {
        throw Error("Line " + line + ": " + err.message);
      }
    });
  }

  const normal = value => value.trim().toUpperCase();
  const scopeKey = row => JSON.stringify([normal(row.entity), normal(row.vendor), row.currency, row.as_of]);
  const labels = {
    matched: "Matched",
    statement: "Supplier only",
    ledger: "Ledger only",
    amount: "Amount differs",
    date: "Date differs",
    both: "Date and amount differ",
    repeated: "Repeated reference"
  };

  function nextAction(status, type) {
    if (status === "matched") return "No difference on the compared fields.";
    if (status === "repeated") return "Inspect every occurrence and its supporting document before pairing.";
    if (status === "date") return "Confirm the document date and reporting cutoff on both sources.";
    if (status === "amount" || status === "both") return "Compare the original document, allocations and cutoff on both sources.";
    if (type === "payment") return "Trace the unapplied payment to remittance and bank evidence.";
    if (status === "ledger") return "Confirm the supplier received or applied this " + type + " at the cutoff.";
    if (type === "credit") return "Request the credit note and check whether it was recorded or applied.";
    return "Request the invoice and check the vendor, posting date and approval.";
  }

  function compare(statement, ledger, statementControl, ledgerControl) {
    const scope = statement[0] || ledger[0];
    if (!scope) throw Error("Both files contain headers only. Supply at least one open item to identify the reporting scope.");
    const scopeId = scopeKey(scope);
    const groups = new Map();
    const totals = {};
    for (const [source, rows, rawControl] of [["statement", statement, statementControl], ["ledger", ledger, ledgerControl]]) {
      const name = source === "statement" ? "Supplier statement" : "AP ledger";
      let total = 0n;
      for (const row of rows) {
        if (scopeKey(row) !== scopeId)
          throw Error(name + ", line " + row.line + ": the entity, vendor, currency and reporting date must be the same across both files.");
        total += row.cents;
        const key = JSON.stringify([row.type, normal(row.reference)]);
        if (!groups.has(key)) groups.set(key, { statement: [], ledger: [] });
        groups.get(key)[source].push(row);
      }
      let control;
      try { control = moneyToCents(rawControl); }
      catch (err) { throw Error(name + " closing balance: " + err.message); }
      if (total !== control)
        throw Error(name + " open items total " + formatMoney(total) + " " + scope.currency +
          ", but the entered closing balance is " + formatMoney(control) + ". Check scope, cutoff and completeness.");
      totals[source] = total;
    }
    let matched = 0;
    let exceptionDifference = 0n;
    const findings = [];
    for (const group of groups.values()) {
      const s = group.statement, l = group.ledger, item = s[0] || l[0];
      let status;
      if (s.length > 1 || l.length > 1) status = "repeated";
      else if (!s.length) status = "ledger";
      else if (!l.length) status = "statement";
      else if (s[0].cents !== l[0].cents) status = s[0].document_date === l[0].document_date ? "amount" : "both";
      else status = s[0].document_date === l[0].document_date ? "matched" : "date";
      const sum = rows => rows.reduce((acc, row) => acc + row.cents, 0n);
      const difference = sum(s) - sum(l);
      if (status === "matched") matched++;
      else exceptionDifference += difference;
      findings.push({ ...group, status, type: item.type, reference: item.reference, difference, action: nextAction(status, item.type) });
    }
    const difference = totals.statement - totals.ledger;
    if (exceptionDifference !== difference) throw Error("Exception differences do not tie to the balance difference.");
    return { entity: scope.entity, vendor: scope.vendor, currency: scope.currency, asOf: scope.as_of,
      scope, totals, difference, findings, matched, exceptionCount: findings.length - matched };
  }

  function exportExceptions(result, filenames) {
    const headers = ["entity","vendor","currency","as_of","exception","source","filename","source_line","document_date",
      "type","reference","open_amount","statement_less_ledger_contribution","next_action"];
    const rows = [];
    for (const finding of result.findings.filter(f => f.status !== "matched")) {
      for (const side of ["statement", "ledger"]) {
        for (const r of finding[side]) rows.push([r.entity,r.vendor,r.currency,r.as_of,labels[finding.status],
          side,filenames[side],r.line,r.document_date,r.type,r.reference,formatMoney(r.cents),
          formatMoney(side === "statement" ? r.cents : -r.cents),finding.action]);
      }
    }
    return makeCSV(headers, rows, [7, 11, 12]);
  }

  const scope = ["Alder Works", "Harbor Industrial Supply", "USD", "2026-10-31"];
  const common = [
    ["2026-10-03", "invoice", "INV-1040", "7200.00"],
    ["2026-10-11", "invoice", "INV-1062", "6800.00"],
    ["2026-10-18", "invoice", "INV-1081", "4400.00"]
  ];
  const demoRows = [...common, ["2026-10-27", "invoice", "INV-1097", "750.00"],
    ["2026-10-29", "credit", "CR-021", "-750.00"]];
  const samples = {
    statement: makeCSV(HEADERS, demoRows.map(row => [...scope, ...row]), [7]),
    ledger: makeCSV(HEADERS, common.map(row => [...scope, ...row]), [7])
  };
  const api = { MAX_BYTES, parseSource, compare, exportExceptions, formatMoney, labels, samples };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VendorReconciliation = api;
})(globalThis);
