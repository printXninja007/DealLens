const test=require('node:test'),assert=require('node:assert/strict'),d=require('./dist/data.js');
const nse='Date,Symbol,Security Name,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price,Remarks\n';
const deal='18-Dec-2026,SAMPLE,Demo,"Sample, Ltd",BUY,"12,00,000","1,150.25",';
test('quoted CSV, dates, price and crore conversion',()=>{
 const [r]=d.read(nse+deal,'NSE','Bulk');
 assert.equal(r.d,'2026-12-18');assert.equal(r.client,'Sample, Ltd');assert.equal(d.value(r),138.03);
});
test('code, side and missing type',()=>{
 const bse='Deal Date,Security Code,Client Name,Deal Type,Quantity,Price\n18/12/2026,000001,Example,S,1200,13.15';
 assert.throws(()=>d.read(bse,'BSE'),/deal type/);
 const [r]=d.read(bse,'BSE','Block');assert.equal(r.symbol,'000001');assert.equal(r.s,'Sell');
});
test('invalid records fail before merge',()=>{
 for(const v of ['0','-32','10.25','1,2,3'])assert.throws(()=>d.read(nse+deal.replace('12,00,000',v),'NSE','Block'),/quantity/);
 assert.throws(()=>d.read(nse+deal.replace('18-Dec','31-Feb'),'NSE','Bulk'),/date/);
});
test('overlap preserves occurrences',()=>{
 const [r]=d.read(nse+deal,'NSE','Bulk');assert.equal(d.merge([r],[r,r]).length,2);
 assert.equal(d.merge([r,r],[r]).length,2);
 assert.equal(d.merge([r],[{...r,s:'Sell'}]).length,2);
});
test('exports escape formulas and round trip',()=>{
 let rows=d.demo();rows[0].client='=1+1';
 const csv=d.csv(rows);assert.ok(csv.includes("'=1+1"));assert.deepEqual(d.read(csv),rows);
 assert.equal(d.totals(rows).rows,191);assert.equal(rows.filter(r=>d.value(r)>=150).length,12);
});
