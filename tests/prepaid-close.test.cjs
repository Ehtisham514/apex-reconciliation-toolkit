const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = readFileSync(path.join(__dirname,'../tools/prepaid-close/index.html'),'utf8');
const source = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const {monthly, contracts, sample, parseCSV, csvText, headers, safeLabel, draftJournal} =
  vm.runInNewContext(source + '\n;({monthly,contracts,sample,parseCSV,csvText,headers,safeLabel,draftJournal})');
const totals = (rows, period) => Object.values(monthly(contracts(rows),period).totals);

test('December case ties by row and in total', () => {
  assert.deepEqual(totals(sample,'2026-12'),[620000,460000,480000,600000]);
  for (const r of monthly(contracts(sample),'2026-12').lines)
    assert.equal(r.opening+r.additions-r.expense,r.closing);
});
test('future booking, early booking, and contract completion', () => {
  assert.deepEqual(totals(sample,'2026-10'),[0,0,0,0]);
  assert.deepEqual(totals(sample,'2027-01'),[600000,0,600000,0]);
  assert.deepEqual(totals(sample,'2027-02'),[0,0,0,0]);
});
test('leap day and residual cents across months', () => {
  const rows=[['L','Test','2024-02-28','2024-02-28','2024-03-01','1.00']];
  assert.deepEqual(totals(rows,'2024-02'),[0,100,67,33]);
  assert.deepEqual(totals(rows,'2024-03'),[33,0,33,0]);
});
test('single-day expense including last day of the year', () => {
  assert.deepEqual(totals([['S','Day','2026-12-31','2026-12-31','2026-12-31','0.01']],'2026-12'),[0,1,1,0]);
});
test('invalid dates, unsupported terms, cost and duplicate IDs rejected', () => {
  for(const [index,bad] of [[2,'2026-02-29'],[2,'2026-12-01'],[4,'2025-01-01'],[5,'0'],[5,'1.234'],[5,'-5']]){
    const r=Array.from(sample[0]);r[index]=bad;assert.throws(()=>contracts([r]));
  }
  assert.throws(()=>contracts([sample[0],sample[0]]),/unique/);
  assert.throws(()=>monthly([], '2026-13'));
});
test('CSV preserves quotation, commas, and newlines; malformed files rejected', () => {
  const row=Array.from(sample[0]);row[1]='Insurance, "East"\nOffice';
  assert.equal(parseCSV('\uFEFF'+csvText([headers,row]))[0].description,row[1]);
  assert.throws(()=>parseCSV(csvText([headers])+'"open'),/Unclosed/);
  assert.throws(()=>parseCSV(csvText([headers])+'"field"x'),/quoting/);
  assert.throws(()=>parseCSV('id,amount\n1,2'),/header/);
  assert.throws(()=>parseCSV(csvText([headers])),/contract rows/);
});
test('export guards spreadsheet formula labels',()=>{
  assert.equal(safeLabel('=1+1'),"'=1+1");
  assert.equal(safeLabel('INS-01'),'INS-01');
});
test('draft journal ties to the expense release by contract', () => {
  const lines=monthly(contracts(sample),'2026-12').lines;
  const accounts=new Map([['INS-01','Insurance'],['SFT-02','Software']]);
  const entries=Array.from(draftJournal(lines,'Prepaids',accounts),e=>[e.contract,e.account,e.debit,e.credit]);
  assert.deepEqual(entries,[['INS-01','Insurance',310000,0],['SFT-02','Software',170000,0],['','Prepaids',0,480000]]);
});
test('draft requires complete and distinct account mapping and positive activity', () => {
  const lines=monthly(contracts(sample),'2026-12').lines;
  assert.throws(()=>draftJournal(lines,'',new Map()),/asset account/);
  assert.throws(()=>draftJournal(lines,'Prepaid',new Map()),/INS-01/);
  assert.throws(()=>draftJournal(lines,'Prepaid',new Map([['INS-01',' prepaid ']])),/separate expense/);
  assert.throws(()=>draftJournal(monthly(contracts(sample),'2027-02').lines,'Prepaid',new Map()),/no scheduled expense/);
});
