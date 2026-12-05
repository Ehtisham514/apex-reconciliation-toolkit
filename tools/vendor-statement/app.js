"use strict";
const model = window.VendorReconciliation;
const byId = id => document.getElementById(id);
const pageSize = 40;
let result = null, filenames = {}, revision = 0, page = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function money(cents) {
  const [integer, decimal] = model.formatMoney(cents).split(".");
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + decimal;
}
function download(csv, filename) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function clearOutput() {
  revision++;
  result = null; filenames = {};
  byId("result").hidden = true;
  byId("export").disabled = true;
  byId("rows").replaceChildren();
  byId("notice").textContent = "";
  byId("notice").className = "";
  byId("run").disabled = false;
}
function sourceCell(rows) {
  const cell = document.createElement("td");
  if (!rows.length) cell.textContent = "No record";
  for (const row of rows) {
    const entry = element("div", "", "item");
    entry.append(element("span", money(row.cents), "money"), element("small", row.document_date + " · line " + row.line));
    cell.append(entry);
  }
  return cell;
}
function renderRows() {
  const filter = byId("view").value;
  const all = result.findings.filter(f => filter === "all" || (filter === "matched") === (f.status === "matched"));
  const visible = all.slice(page * pageSize, (page + 1) * pageSize);
  const body = byId("rows");
  body.replaceChildren();
  for (const finding of visible) {
    const tr = document.createElement("tr");
    const doc = document.createElement("td");
    doc.append(element("strong", finding.reference), element("small", finding.type));
    const action = document.createElement("td");
    const status = element("strong", model.labels[finding.status], "status");
    status.dataset.matched = String(finding.status === "matched");
    action.append(status, element("small", finding.action));
    const difference = element("td", money(finding.difference), "money");
    tr.append(doc, sourceCell(finding.statement), sourceCell(finding.ledger), difference, action);
    body.append(tr);
  }
  if (!visible.length) {
    const tr = document.createElement("tr");
    const td = element("td", filter === "exceptions" ? "No open exceptions on the compared fields." : "No references in this view.");
    td.colSpan = 5; tr.append(td); body.append(tr);
  }
  byId("paging").hidden = all.length <= pageSize;
  byId("prev").disabled = page === 0;
  byId("next").disabled = (page + 1) * pageSize >= all.length;
  byId("range").textContent = (page * pageSize + 1) + "–" + Math.min(all.length, (page + 1) * pageSize) + " of " + all.length;
}
function show(current, names, demo) {
  result = current; filenames = names; page = 0;
  byId("view").value = "exceptions";
  byId("origin").textContent = demo ? "Fictional worked example" : "Imported workpaper";
  byId("vendor").textContent = result.vendor;
  byId("scope").textContent = [result.entity, "As of " + result.asOf, result.currency].join("  ·  ");
  for (const [id, value] of [["st", result.totals.statement], ["lt", result.totals.ledger], ["diff", result.difference]])
    byId(id).textContent = money(value);
  byId("count").textContent = result.exceptionCount;
  const open = result.exceptionCount > 0;
  byId("count").parentElement.dataset.open = String(open);
  const verdict = byId("verdict");
  verdict.dataset.open = String(open);
  if (demo) verdict.textContent = "Both balances match. A 750.00 invoice and a 750.00 credit appear only on the supplier statement.";
  else if (result.difference === 0n && open) verdict.textContent = "The balances match. Review the open exceptions before approving the reconciliation.";
  else if (open) verdict.textContent = "The balances differ. The signed exceptions add up to the supplier balance less the AP ledger balance.";
  else verdict.textContent = "All imported open items match on the compared fields and both source totals agree.";
  byId("tallies").textContent = result.matched + " matched reference pairs · " + result.exceptionCount + " exception groups · all amounts in " + result.currency;
  byId("result").hidden = false; byId("export").disabled = !open;
  renderRows();
}
function switchMode(demo) {
  clearOutput();
  byId("imports").reset();
  byId("demo").setAttribute("aria-pressed", String(demo));
  byId("own").setAttribute("aria-pressed", String(!demo));
  byId("importer").hidden = demo;
  if (demo) {
    const statement = model.parseSource(model.samples.statement), ledger = model.parseSource(model.samples.ledger);
    show(model.compare(statement, ledger, "18400", "18400"), { statement:"example-statement.csv", ledger:"example-ledger.csv" }, true);
  }
}
async function read(file, name) {
  try {
    if (file.size > model.MAX_BYTES) throw Error("Maximum file size is 3 MiB.");
    const text = new TextDecoder("utf-8", { fatal:true }).decode(await file.arrayBuffer());
    return model.parseSource(text);
  } catch (err) { throw Error(name + ": " + err.message); }
}
byId("imports").addEventListener("submit", async event => {
  event.preventDefault(); clearOutput();
  const active = revision;
  const sf = byId("sf").files[0], lf = byId("lf").files[0];
  const sb = byId("sb").value, lb = byId("lb").value;
  byId("run").disabled = true;
  byId("notice").textContent = "Reading source files…";
  try {
    const [s,l] = await Promise.all([read(sf, "Supplier statement"), read(lf, "AP ledger")]);
    if (revision !== active) return;
    const compared = model.compare(s, l, sb, lb);
    show(compared, { statement:sf.name, ledger:lf.name }, false);
    byId("notice").textContent = "Reconciled " + s.length + " supplier rows against " + l.length + " ledger rows.";
  } catch (err) {
    if (revision !== active) return;
    byId("notice").textContent = err.message;
    byId("notice").className = "error";
  } finally { if (revision === active) byId("run").disabled = false; }
});
for (const id of ["sf", "lf"]) byId(id).addEventListener("change", clearOutput);
for (const id of ["sb", "lb"]) byId(id).addEventListener("input", clearOutput);
byId("demo").addEventListener("click", () => switchMode(true));
byId("own").addEventListener("click", () => { if (byId("importer").hidden) switchMode(false); });
byId("clear").addEventListener("click", () => { switchMode(false); byId("notice").textContent = "Files and results cleared."; });
byId("view").addEventListener("change", () => { page = 0; renderRows(); });
byId("prev").addEventListener("click", () => { page--; renderRows(); });
byId("next").addEventListener("click", () => { page++; renderRows(); });
byId("export").addEventListener("click", () => {
  if (result && result.exceptionCount) download(model.exportExceptions(result, filenames), "vendor-follow-up-" + result.asOf + ".csv");
});
byId("sample-s").addEventListener("click", () => download(model.samples.statement, "example-statement.csv"));
byId("sample-l").addEventListener("click", () => download(model.samples.ledger, "example-ledger.csv"));
switchMode(true);
