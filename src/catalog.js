// 库存只来自库位。档案不另存“库存数量”，以免任务结算后两份数字不一致。
const Catalog=(()=>{
  const max=192*9999
  function summarize(slots,products=[]){
    const byName=new Map(products.map(p=>[p.name,{...p,qty:0,count:0}]))
    for(const s of slots)if(s.qty){
      if(!byName.has(s.name))byName.set(s.name,{code:'—',name:s.name,category:'本地仿真',low:0,high:max,qty:0,count:0})
      const p=byName.get(s.name)
      p.qty+=s.qty;p.count++
    }
    return Array.from(byName.values(),p=>({...p,status:p.qty<p.low?'低于下限':p.qty>p.high?'超出上限':'正常'}))
  }
  function leg(job,progress){
    if(job.type!=='移库')return {slot:job.slot,out:job.type==='出库',p:progress}
    return progress<.5?{slot:job.slot,out:true,p:progress*2}:{slot:job.destination,out:false,p:progress*2-1}
  }
  // 教学调度规则。通道长度与 Three.js 的交接点及停车点使用同一坐标。
  function recommend(slots,name,exclude=''){
    const loads=new Map()
    for(const s of slots)if(s.qty&&s.id!==exclude)loads.set(s.zone,(loads.get(s.zone)||0)+1)
    return slots.filter(s=>!s.qty).map(s=>{
      const x=-9+'ABCD'.indexOf(s.zone)*6+3.62,z=9-s.col*2
      const meters=x+9.36+15.03-z
      const near=slots.some(v=>v.id!==exclude&&v.qty&&v.name===name&&s.zone===v.zone&&Math.abs(v.col-s.col)<=1)
      const load=(loads.get(s.zone)||0)/48
      const cost=meters+2*(s.level-1)+12*load-(near?6:0)
      return {id:s.id,meters,near,load,cost,level:s.level}
    }).sort((a,b)=>a.cost-b.cost||a.id.localeCompare(b.id))[0]
  }
  return {summarize,max,leg,recommend}
})()
if(typeof module!=='undefined')module.exports=Catalog
