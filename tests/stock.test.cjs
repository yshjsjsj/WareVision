const assert=require('node:assert/strict')
const S=require('../src/stock.js'), d=S.seed()
assert.equal(new Set(d.slots.map(v=>v.id)).size,192)
assert.equal(d.slots.filter(v=>v.qty).length,144)
const slot='A-03-02'
assert.throws(()=>S.start(d,slot,'',0,'入库'))
assert.throws(()=>S.start(d,slot,'a',1,'出库'))
for(const s of d.slots){
  if(s.qty)continue
  const prev=d.history.length
  const a=S.start(d,s.id,'测试件',21,'入库')
  assert.throws(()=>S.start(d,s.id,'测试件',1,'入库'))
  assert.equal(s.qty,0)
  assert.ok(S.finish(d,a.id))
  assert.equal(s.qty,21)
  assert.ok(!S.finish(d,a.id))
  assert.throws(()=>S.start(d,s.id,'测试件',1,'入库'))
  const b=S.start(d,s.id,null,null,'出库')
  assert.equal(b.qty,21)
  assert.ok(S.finish(d,b.id))
  assert.equal(s.qty,0)
  assert.equal(d.history.length,prev+2)
}
assert.equal(d.history.length,96)
console.log('PASS: 192 个库位 / 48 组入库出库往返 / 空位、占用、重复提交和重复完成校验')
