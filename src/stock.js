// 4 个区，每区 12 列、4 层。每个库位存放一托同种货物。
const Stock = (() => {
  const zones = ['A','B','C','D']
  const pad = n => String(n).padStart(2,'0')
  const goods = ['伺服电机','工业传感器','精密轴承','控制模块','气动阀组','减速齿轮']
  function seed(){
    const slots=[]
    zones.forEach((zone,z)=>{
      for(let col=1;col<=12;col++) for(let level=1;level<=4;level++){
        const empty = (col*3 + level + z*2 + Math.floor(col/4))%4===3
        slots.push({id:zone+'-'+pad(col)+'-'+pad(level),zone,col,level,
          name:empty?'':goods[(col+level+z*3)%goods.length], qty:empty?0:4+2*((col*5+z+level)%11)})
      }
    })
    return {slots,history:[],active:null,serial:18}
  }
  function start(db,id,name,qty,type,destination,when=Date.now()){
    if(db.active) throw Error('请先完成当前任务')
    const s=db.slots.find(v=>v.id===id)
    if(!s || !['入库','出库','移库'].includes(type)) throw Error('任务参数无效')
    if(type==='入库'){
      if(s.qty) throw Error('此库位已被占用')
      name=String(name||'').trim()
      if(!name || name.length>24) throw Error('请输入 1 至 24 个字符的商品名称')
      if(!Number.isInteger(qty)||qty<1||qty>9999) throw Error('数量应为 1 至 9999 的整数')
    }else{
      if(!s.qty) throw Error('空库位无法出库')
      name=s.name; qty=s.qty
    }
    if(type==='移库'&&!db.slots.some(v=>v.id===destination&&!v.qty))throw Error('请选择有效的空位')
    db.active={id:({'入库':'RK','出库':'CK','移库':'YK'})[type]+'-'+new Date(when+28800000).getUTCFullYear()+'-'+String(db.serial++).padStart(3,'0'),
      type,slot:id,name,qty,destination:type==='移库'?destination:null,started:when,actor:db.practice?'演示数据':'本地仿真'}
    return db.active
  }
  // 搬运完成时统一变更库存和流水。旧动画的回调不能重复记账。
  function finish(db,id,when=Date.now()){
    const task=db.active
    if(!task || task.id!==id)return false
    const s=db.slots.find(v=>v.id===task.slot)
    const incoming=task.type==='入库'
    if(incoming===!!s.qty)throw Error('库位状态已变化')
    if(task.type==='移库'){
      const end=db.slots.find(v=>v.id===task.destination)
      if(!end||end.qty||s.name!==task.name||s.qty!==task.qty)throw Error('移库库位状态已变化')
      end.name=s.name;end.qty=s.qty
    }
    s.name=incoming?task.name:''; s.qty=incoming?task.qty:0
    db.history.unshift({...task,time:when})
    db.active=null
    return true
  }
  // 答辩练习仅使用内存。样例逐笔走同一套出入库与移库规则，库存可以用流水还原。
  function practice(now=Date.now()){
    const db=seed()
    db.practice=true
    const today=Math.floor((now+28800000)/86400000)*86400000-28800000
    for(let i=6;i>=0;i--){
      let at=i?today-i*86400000+9*3600000:now-240000
      if(at<today&&i===0)continue
      const run=(type,a,b,qty)=>{
        const t=start(db,a.id,goods[(i+1)%6],qty,type,b?.id,at)
        finish(db,t.id,at+14000)
        at+=27000
      }
      const empty=db.slots.filter(s=>!s.qty&&s.id!=='A-03-02')
      const used=db.slots.filter(s=>s.qty)
      run('入库',empty[i*3],null,9+(i*7)%19)
      run('出库',used[i*14+6])
      run('移库',used[i*7+2],empty[35-i])
      if(i%2)run('入库',empty[i*3+1],null,12+i)
    }
    db.products=goods.map((name,i)=>{
      const count=db.slots.reduce((sum,s)=>sum+(s.name===name?s.qty:0),0)
      return {name,code:'WV-000'+(i+1),category:'工业零件',low:i===0?count+8:0,high:i===3?count-12:500}
    })
    return db
  }
  function validCache(value){
    if(!value||value.practice||!Array.isArray(value.slots)||value.slots.length!==192||
      !Array.isArray(value.history)||!Number.isSafeInteger(value.serial)||value.serial<18)return false
    const model=seed()
    if(!value.slots.every((s,i)=>s&&['id','zone','col','level'].every(k=>s[k]===model.slots[i][k])&&
      typeof s.name==='string'&&Number.isInteger(s.qty)&&s.qty>=0&&s.qty<=9999&&!!s.qty===!!s.name))return false
    const lookup=new Map(value.slots.map(s=>[s.id,s]))
    function taskOK(t){
      return t&&['入库','出库','移库'].includes(t.type)&&lookup.has(t.slot)&&typeof t.id==='string'&&
        typeof t.name==='string'&&Number.isInteger(t.qty)&&t.qty>0&&t.qty<=9999&&
        (t.type!=='移库'||(lookup.has(t.destination)&&t.slot!==t.destination))
    }
    if(!value.history.every(t=>taskOK(t)&&Number.isSafeInteger(t.time)&&Math.abs(t.time)<8e15))return false
    const t=value.active
    if(!t)return true
    if(!taskOK(t))return false
    const s=lookup.get(t.slot)
    return t.type==='入库'?!s.qty:s.name===t.name&&s.qty===t.qty&&(t.type!=='移库'||!lookup.get(t.destination).qty)
  }
  return {zones,goods,seed,start,finish,practice,validCache}
})()
if(typeof module!=='undefined')module.exports=Stock
