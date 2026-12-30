// 手动讲解与自动巡航共用五组镜头。相机沿库前、巷道和屋顶上方移动。
const Tour=(()=>{
  const count=5,seconds=10
  const titles=['全仓布局','月台交接','巷道与货架','叉车作业','库区利用']
  function pose(index,t,vehicle,aspect){
    const k=.5-.5*Math.cos(Math.min(1,Math.max(0,t))*Math.PI)
    const wide=Math.min(1,Math.max(.35,aspect/1.55))
    switch(index){
      case 0:return {eye:[-13+23*k,17+3*k,33],look:[-1,1.65,0],zoom:wide}
      case 1:return {eye:[-6-4*k,4.6,21-2*k],look:[-14,2,9],zoom:Math.min(1,wide+.1)}
      case 2:return {eye:[.15,3.4+.65*k,11-20*k],look:[-1.2,2.9,4-20*k],roof:true,zoom:.84}
      case 3:return {eye:[vehicle.x+.45,4.5,vehicle.z+6.1],look:[vehicle.x,1.6,vehicle.z-1.3],roof:true,zoom:.86}
      case 4:return {eye:[2-4*k,37,6],look:[0,0,-3],zoom:wide}
    }
  }
  function frame(time){
    const n=(time/seconds)%count
    return {index:Math.floor(n),t:n%1}
  }
  return {titles,count,seconds,pose,frame}
})()
if(typeof module!=='undefined')module.exports=Tour
