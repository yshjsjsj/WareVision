const assert=require('node:assert/strict'),Stock=require('../src/stock.js'),Catalog=require('../src/catalog.js')
const db=Stock.seed()
const summary=()=>Catalog.summarize(db.slots)
const total=()=>summary().reduce((n,p)=>n+p.qty,0)
const slot=db.slots.find(s=>s.qty)
for(const end of db.slots.filter(s=>!s.qty)){
  for(const [a,b] of [[slot,end],[end,slot]]){
    const t=Stock.start(db,a.id,null,0,'移库',b.id)
    assert.deepEqual(Catalog.leg(t,.25),{slot:a.id,out:true,p:.5})
    assert.deepEqual(Catalog.leg(t,.75),{slot:b.id,out:false,p:.5})
    assert.ok(Stock.finish(db,t.id))
    assert.ok(!Stock.finish(db,t.id))
    assert.equal(total(),2082)
    assert.ok(b.qty&&!a.qty)
  }
}
for(const [qty,status] of [[0,'低于下限'],[1,'正常'],[2,'正常'],[3,'超出上限']]){
  const p=Catalog.summarize([{name:'轴',qty}],[{name:'轴',low:1,high:2}])[0]
  assert.equal(p.status,status)
}
console.log('Catalog PASS · 96 次移库、库存守恒与预警上下边界')
