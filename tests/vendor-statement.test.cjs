"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../tools/vendor-statement/model.js");
const demo = side => M.parseSource(M.samples[side]);
const header = M.samples.ledger.split("\r\n")[0];
const read = text => M.parseSource(header + "\n" + text);
const invoice = "Alder Works,Harbor Industrial Supply,USD,2026-10-31,2026-10-01,invoice,INV-1,4.01";
const row = read(invoice)[0];
const names = {statement:"supplier.csv", ledger:"ledger.csv"};

test("equal source totals with offsetting missing items remain open and trace to original records", () => {
  const r = M.compare(demo("statement"), demo("ledger"), "18400", "18400");
  assert.equal(r.matched, 3);
  assert.equal(r.exceptionCount, 2);
  assert.equal(r.difference, 0n);
  const open = r.findings.filter(f => f.status !== "matched");
  assert.deepEqual(open.map(f => [f.reference, f.difference, f.statement[0].line]), [["INV-1097",75000n,5],["CR-021",-75000n,6]]);
  assert.match(M.exportExceptions(r,names), /"supplier.csv","6"/);
});

test("source controls and scope prevent false completion", () => {
  assert.throws(() => M.compare([row],[row],"4.02","4.01"), /open items total/);
  for (const field of ["vendor","entity","currency","as_of"])
    assert.throws(() => M.compare([row],[{...row,[field]:"different"}],"4.01","4.01"), /reporting date/);
  assert.throws(() => M.compare([],[],"0","0"), /headers only/);
  assert.equal(M.compare([], [row], "0", "4.01").findings[0].status, "ledger");
  assert.equal(M.compare([row], [], "4.01", "0").findings[0].status, "statement");
});

test("repeated keys stay ambiguous even if one amount appears unique", () => {
  const second = {...row,cents:901n};
  const r = M.compare([row,second],[row],"13.02","4.01");
  assert.equal(r.matched,0); assert.equal(r.exceptionCount,1);
  assert.equal(r.findings[0].status,"repeated");
  assert.equal(M.exportExceptions(r,names).trim().split("\r\n").length,4);
  assert.equal(r.difference,901n);
});

test("dates, amounts and document type are compared separately", () => {
  for (const [changes,status] of [[{cents:402n},"amount"],[{document_date:"2026-10-02"},"date"],[{cents:402n,document_date:"2026-10-02"},"both"]]) {
    const other = {...row,...changes};
    assert.equal(M.compare([row],[other],"4.01",M.formatMoney(other.cents)).findings[0].status,status);
  }
  const credit={...row,type:"credit",cents:-401n};
  assert.equal(M.compare([row],[credit],"4.01","-4.01").exceptionCount,2);
  assert.equal(M.compare([row],[{...row,reference:"inv-1"}],"4.01","4.01").matched,1);
  assert.equal(M.compare([row],[{...row,reference:"INV1"}],"4.01","4.01").exceptionCount,2);
});

test("strict inputs, amounts, source lines and dates", () => {
  for(const [a,b] of [["4.01","0"],["4.01","4.009"],["invoice","credit"],["2026-10-01","2026-11-01"],["2026-10-01","2026-02-30"],["invoice","junk"]])
    assert.throws(()=>read(invoice.replace(a,b)));
  assert.throws(()=>read(invoice+",extra"), /Column count/);
  assert.throws(()=>M.parseSource(header+",entity\n"+invoice), /unique/);
  assert.throws(()=>M.parseSource("entity,vendor"), /Missing columns/);
  assert.throws(()=>read(Array(5001).fill(invoice).join("\n")), /5,000/);
  assert.throws(()=>M.parseSource("z".repeat(M.MAX_BYTES+1)), /3 MiB/);
  assert.throws(()=>read('"unclosed'), /unclosed/);
  const data = read('\n'+invoice.replace("Harbor Industrial Supply",'"Tools,\r\nInc."')+"\r\n"+invoice);
  assert.deepEqual(data.map(r=>r.line),[3,5]);assert.equal(data[0].cents,401n);
  assert.deepEqual(M.parseSource("\uFEFF"+header+"\n"),[]);
});

test("exports preserve all evidence and signed contributions with safe text fields", () => {
  const actionRow={...row,type:"payment",reference:"=REF",cents:-401n};
  const r=M.compare([], [actionRow],"0","-4.01");
  const csv=M.exportExceptions(r,{ledger:"+ledger.csv"});
  assert.match(csv,/"'\+ledger.csv"/);assert.match(csv,/"'=REF","-4.01","4.01"/);
  assert.match(csv,/remittance/);
});
