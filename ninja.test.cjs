const assert=require('node:assert/strict')
const F=require('./journal-features')
const header='Account;Instrument;Market pos.;Qty;Entry price;Exit price;Entry time;Exit time;Profit;Commission;MAE;MFE;ETD'
const line='A;MNQ 06-26;Long;2;20100,25;20101;3/2/2026 11:58:02 PM;3/3/2026 12:00:01 AM;($1,200.50);2,10;10;20;'
const parsed=F.csv([header,line,line,line.replace(/^A/,'B'),line.replace(';2;',';0;')].join('\n'))
const map=F.ninjaMap(parsed.headers)
const run=old=>F.ninjaRows(parsed,map,new Map([['A','1'],['B','2']]),old,true)
const {trades,duplicates,errors}=run([])
assert.deepEqual([trades.length,duplicates,errors.length],[2,[3],1])
const t=trades[0]
assert.deepEqual([t.date,t.time,t.pnl,t.mae,t.mfe,t.etd,t.entry],['2026-03-03','00:00',-1202.6,10,20,null,20100.25])
assert.equal(run(trades).trades.length,0)
const basic=F.csv('Datum;Markt;P&L\n01.02.2026;ES;10,20')
assert.equal(F.ninjaMap(basic.headers),null)
assert.equal(F.importRows(basic,F.guess(basic.headers),'a',[]).trades[0].pnl,10.2)
const feed=F.csv(header+';Trade ID\n'+line+';NT8:1:2')
assert.equal(F.ninjaRows(feed,F.ninjaMap(feed.headers),new Map([['A','1']]),trades,false).duplicates.length,1)
assert.equal(F.metrics(trades).pnl,-2405.2)

// Synthetic compact German export with a trailing empty column.
const detailed=F.csv(header+';Clearing Fee;Exchange Fee;IP Fee;NFA Fee;\r\n'+
  'Demo;ES;Short;1;20;21;09012025 09:00:00;09012025 10:00:00;-54,25 $;2,00 $;5;6;7;0,90 $;1,20 $;0,10 $;0,05 $;')
const detailMap=F.ninjaMap(detailed.headers)
const readDetailed=gross=>F.ninjaRows(detailed,detailMap,new Map([['Demo','demo']]),[],gross)
const [trade]=readDetailed(false).trades
assert.deepEqual([trade.date,trade.fees,trade.pnl],['2025-01-09',4.25,-54.25])
assert.equal(readDetailed(true).trades[0].pnl,-58.5)
detailed.rows[0][detailMap.exchange]='?'
assert.equal(readDetailed(false).errors.length,1)
const fractional=F.csv([header,line.replace('58:02','58:02.123'),line.replace('58:02','58:02.456')].join('\n'))
assert.equal(F.ninjaRows(fractional,map,new Map([['A','1']]),[],false).trades.length,2)
