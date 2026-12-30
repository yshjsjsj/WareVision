// 日界线固定在北京时间零点，移库仅计入搬运量。
const Reports=(()=>{
  const day=ms=>new Date(ms+8*3600000).toISOString().slice(0,10)
  const kinds=['入库','出库','移库']
  function aggregate(db,now,span){
    const days=Array.from({length:span},(_,i)=>({date:day(now-(span-1-i)*86400000),qty:[0,0,0],count:0}))
    const byDate=new Map(days.map(d=>[d.date,d]))
    const stats=kinds.map(name=>({name,qty:0,count:0}))
    for(const task of db.history){
      if(!task.time||task.time>now)continue
      const row=byDate.get(day(task.time)),i=kinds.indexOf(task.type)
      if(!row||i<0)continue
      row.qty[i]+=task.qty;row.count++
      stats[i].qty+=task.qty;stats[i].count++
    }
    const goods=new Map()
    for(const s of db.slots)if(s.qty)goods.set(s.name,(goods.get(s.name)||0)+s.qty)
    const share=Array.from(goods,([name,value])=>({name,value})).sort((a,b)=>b.value-a.value)
    const net=stats[0].qty-stats[1].qty,total=share.reduce((t,d)=>t+d.value,0)
    let balance=total
    for(let i=span-1;i>=0;i--){
      const d=days[i]
      d.balance=balance
      balance+=d.qty[1]-d.qty[0]
    }
    return {days,stats,share,net,total,count:stats.reduce((n,t)=>n+t.count,0)}
  }
  const palette=['#63ddfb','#ab9aff','#ffc36b','#5bd9b4','#7599ff','#67b5c6','#d293de']
  function options(report){
    const common={animation:false,color:palette,textStyle:{color:'#c7daf1'},
      tooltip:{confine:true,renderMode:'richText',backgroundColor:'#112841',borderColor:'#375372',textStyle:{color:'#edf6ff'}}}
    const trend={...common,tooltip:{...common.tooltip,trigger:'axis'},grid:{left:12,right:20,top:40,bottom:12,containLabel:true},
      legend:{top:2,right:12,textStyle:{color:'#bad1ed'},itemWidth:12,itemHeight:8},
      xAxis:{type:'category',data:report.days.map(d=>d.date.slice(5)),axisLine:{lineStyle:{color:'#334f6b'}},axisLabel:{color:'#aac5dd',hideOverlap:true}},
      yAxis:{type:'value',minInterval:1,splitLine:{lineStyle:{color:'#8ec3fa18'}},axisLabel:{color:'#a3bbd6'}},
      series:kinds.map((name,i)=>({type:'bar',name,barMaxWidth:19,itemStyle:{borderRadius:[4,4,0,0]},data:report.days.map(d=>d.qty[i])}))}
    const share={...common,series:[{type:'pie',name:'库存件数',radius:['62%','88%'],label:{show:false},avoidLabelOverlap:true,
      itemStyle:{borderColor:'#0e2037',borderWidth:2,borderRadius:4},data:report.share}]}
    return {trend,share}
  }
  return {aggregate,options,day,palette}
})()
if(typeof module!=='undefined')module.exports=Reports
