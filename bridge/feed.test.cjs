const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const F=require('../journal-features')
const script=fs.readFileSync(require.resolve('../journal-pro.js'),'utf8')

test('save before acknowledgment, retry, owner isolation and CSV matching',async()=>{
  const data={ownerId:'user',accounts:[{id:'one'}],trades:[]}
  const row=['FNFT1','MNQ','LONG','1','10','11','2026-03-01 10:00:00.123','2026-03-01 11:00:00.456','2','0','NT8:a:b']
  let persisted=false,acks=0,stale=false
  const elements={ntStatus:{},csvDialog:{open:false}}
  const status={data:{accounts:['FNFT1'],last_sync:new Date().toISOString()}}
  const db={
    select(){return this},eq(){return this},is(){return this},like(){return this},order(){return this},
    maybeSingle(){return status},
    limit(){if(stale)ctx.cloudEpoch++;return {data:[{trade:row,receipt:'abc'}]}},
    update(){acks++;return this},in(){return this}
  }
  const ctx={JournalFeatures:F,data,cloudUser:{id:'user'},cloudEpoch:1,cloudCache:{},
    session:()=>'',save(){},sb:{from:()=>db},localStorage:{getItem:()=>'[["FNFT1","one"]]'},
    document:{addEventListener(){},getElementById:id=>elements[id]},
    async syncRoundTrip(){ctx.cloudCache.base=structuredClone(data);return !data.trades.length||persisted}}
  vm.runInNewContext(script,ctx)
  await ctx.syncFeed()
  assert.equal(data.trades.length,1)
  assert.equal(acks,0)
  persisted=true
  await ctx.syncFeed()
  assert.equal(acks,1)
  assert.equal(data.trades.length,1)
  const t=data.trades[0]
  Object.assign(t,{entryAt:t.entryAt.slice(0,19),exitAt:t.exitAt.slice(0,19),externalId:'csv',sourceTradeId:''})
  await ctx.syncFeed()
  assert.equal(acks,2)
  assert.equal(data.trades.length,1)
  stale=true
  data.trades=[]
  await ctx.syncFeed()
  assert.equal(acks,2)
  assert.equal(data.trades.length,0)
})
