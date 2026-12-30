const {createApp,computed,reactive,ref,onMounted,nextTick}=Vue
const cacheKey='warevision.local.v1'
function startUI(initial){
createApp({
  components:{WvIcon},
  setup(){
    const storageOK=ref(true),practice=WarehouseLink.practice,openPractice=WarehouseLink.openPractice
    const flat=ref(false),noGL=ref(false),floorZone=ref('A')
    function showPlan(){
      if(noGL.value)return
      const toPlan=!flat.value
      view('总览');flat.value=toPlan
      if(toPlan)floorZone.value=target.value.zone
    }
    const canLogin=WarehouseLink.canLogin,arriving=ref(canLogin)
    function login(){arriving.value=false;WarehouseLink.login()}
    function tryInbound(){
      if(!canLogin||db.active||!free.value.length)return
      create(free.value.find(s=>s.id==='A-02-01')||free.value[0])
      submit()
    }
    const server=WarehouseLink.enabled,connected=ref(true),sending=ref(false)
    const user=initial?.user, admin=user?.role==='管理员', canWork=user?.role!=='访客'
    const panel=ref({}),profile=ref({})
    async function accounts(data){
      try{
        panel.value=await WarehouseLink.request('accounts',data)
        dialog.value='账号与日志'
      }catch(e){flash(e.message,'warn')}
    }
    function editUser(type,u=user){
      profile.value={username:type==='创建账号'?'':u.username,role:type==='创建账号'?'操作员':u.role}
      dialog.value=type
    }
    async function logout(){
      try{await WarehouseLink.request('logout',{});location.reload()}
      catch{flash('退出失败，请检查网络','warn')}
    }
    const locked=computed(()=>server&&(!connected.value||sending.value))
    let old=initial?{slots:initial.slots,products:initial.products||[],active:initial.active,history:initial.history,serial:initial.serial}:null
    if(practice)old=Stock.practice()
    if(!server&&!practice)try {
      const cached=localStorage.getItem(cacheKey)
      if(cached){
        const candidate=JSON.parse(cached)
        if(Stock.validCache(candidate))old=candidate
        else storageOK.value=false
      }
    }catch{storageOK.value=false}
    const db=reactive(old||Stock.seed()), tabs=['全景监控','库存管理','任务调度','商品档案','统计分析'], modes=['总览','跟随','漫游','巡航','答辩']
    const sheet=ref(false),expanded=ref(false),jobQuery=ref(""),jobType=ref("")
    const page=ref(tabs[0]),mode=ref(modes[0]),clean=ref(false),clock=ref(''),msg=ref(''),zone=ref(''),query=ref(''),state=ref('')
    const dialog=ref(''),selected=ref(),draft=reactive({}),percent=ref(db.active?(initial?Math.floor(100*initial.elapsed/initial.duration):0):db.history.length?100:0)
    const speed=ref(initial?.speed||1),paused=ref(initial?.paused||false)
    const item=ref({}),warning=ref(''),fromDay=ref(''),toDay=ref(''),traceKey=ref('')
    const products=computed(()=>Catalog.summarize(db.slots,db.products))
    const alerts=computed(()=>products.value.filter(p=>p.status!=='正常'))
    const filtered=computed(()=>products.value.filter(p=>
      (!warning.value||p.status===warning.value||warning.value==='预警'&&p.status!=='正常')&&
      [p.code,p.name,p.category].some(v=>v.toUpperCase().includes(query.value.toUpperCase()))))
    function editProduct(product){
      item.value=product?{...product,editing:true}:{category:'工业零件',low:0,high:Catalog.max,editing:false}
      dialog.value=product?'维护商品':'新建商品'
    }
    const traceProduct=ref(false),exactName=ref('')
    function historyFor(key,isProduct=false){
      open('任务调度');traceKey.value=key;traceProduct.value=isProduct
    }
    const free=computed(()=>db.slots.filter(s=>!s.qty))
    const day=Reports.day
    const timeText=ms=>new Date(ms+28800000).toISOString().slice(0,19).replace('T',' ')
    const span=ref(7),asOf=ref(initial?.now||Date.now()),palette=Reports.palette
    const report=computed(()=>Reports.aggregate(db,asOf.value,span.value))
    function reportList(type='',date=''){
      const days=report.value.days
      open('任务调度');jobType.value=type
      fromDay.value=date||days[0].date;toDay.value=date||days.at(-1).date
      onlyDone.value=true
    }
    const onlyDone=ref(false)
    function exportReports(){
      const r=report.value
      WarehouseLink.csv('仓储统计-'+span.value+'日',[
        ['日期（北京时间）','已完成笔数','入库件数','出库件数','移库件数','净入库件数','日末库存（今日截至当前）'],
        ...r.days.map(d=>[d.date,d.count,...d.qty,d.qty[0]-d.qty[1],d.balance]),
        [],['当前商品','件数','占比'],...r.share.map(d=>[d.name,d.value,(100*d.value/r.total).toFixed(2)+'%']),
        [],['库区','已用库位','总库位','利用率'],...zoneList.value.map(z=>[z.name,z.used,z.max,(100*z.used/z.max).toFixed(1)+'%'])
      ])
    }
    const graphs=new Map()
    function disposeGraphs(){graphs.forEach(c=>c.dispose());graphs.clear()}
    function drawReports(){
      if(page.value!=='统计分析')return
      const opts=Reports.options(report.value)
      for(const [key,opt] of Object.entries(opts)){
        const el=document.getElementById('graph-'+key)
        if(!el||!el.clientWidth||!el.clientHeight)continue
        let c=graphs.get(key)
        if(!c){
          c=echarts.init(el)
          c.on('click',d=>key==='trend'?reportList(d.seriesName,report.value.days[d.dataIndex].date):stockList('','',d.name))
          graphs.set(key,c)
        }
        c.resize();c.setOption(opt,true)
      }
    }
    Vue.watch([page,report],()=>{if(page.value==='统计分析')nextTick(drawReports);else disposeGraphs()})
    const preview=computed(()=>!db.active&&!db.history.length)
    const task=computed(()=>db.active||db.history[0]||{id:'RK-'+new Date().getFullYear()+'-018',slot:'A-03-02',type:'入库',name:'伺服电机',qty:12})
    const target=computed(()=>db.slots.find(s=>s.id===Catalog.leg(task.value,percent.value/100).slot))
    let drivingTo=''
    function drive(progress){
      const leg=Catalog.leg(db.active,progress)
      if(drivingTo!==leg.slot){
        if(flat.value)floorZone.value=leg.slot[0]
        world?.target(db.slots.find(s=>s.id===leg.slot),true)
        drivingTo=leg.slot
      }
      world?.move(leg.p,leg.out)
    }
    const shown=computed(()=>dialog.value==='库位详情'&&!db.active?selected.value:target.value)
    const kind=computed(()=>dialog.value==='库位详情'&&!db.active?'focus':db.active||preview.value?'active':'done')
    const fmt=n=>n.toLocaleString('en-US')
    const rank=computed(()=>{
      const m=new Map()
      for(const s of db.slots)if(s.qty)m.set(s.name,(m.get(s.name)||0)+s.qty)
      return Array.from(m,([name,qty])=>({name,qty})).sort((a,b)=>b.qty-a.qty).slice(0,5)
    })
    const zoneList=computed(()=>Stock.zones.map(name=>{
      const slots=db.slots.filter(s=>s.zone===name)
      return {name,used:slots.filter(s=>s.qty).length,max:slots.length}
    }))
    const dot=reactive({x:30,y:113})
    const trace=computed(()=>{
      const x=30+Stock.zones.indexOf(target.value.zone)*60
      return 'M30 113H'+(x+28)+'V'+(96-(target.value.col-.5)*8)+'H'+x
    })
    function track(x,z){
      const lane=30+Stock.zones.indexOf(target.value.zone)*60+28
      dot.x=z>=15?30+(x+9.36)/(targetX()+3.62+9.36)*(lane-30):lane
      dot.y=z>8?96+(z-8)*17/7.03:(z+16)*4
    }
    function targetX(){return -9+6*Stock.zones.indexOf(target.value.zone)}
    const used=computed(()=>db.slots.filter(s=>s.qty).length)
    const rate=computed(()=>+(used.value/db.slots.length*100).toFixed(1))
    const total=computed(()=>db.slots.reduce((n,s)=>n+s.qty,0))
    const results=computed(()=>db.slots.filter(s=>(!exactName.value||s.name===exactName.value)&&(!zone.value||zone.value===s.zone)&&(!state.value||state.value===(s.qty?'已占用':'空闲'))&&(s.id.includes(query.value.toUpperCase())||s.name.toUpperCase().includes(query.value.toUpperCase()))))
    const totals=computed(()=>db.history.reduce((a,t)=>{
      a[t.type]+=t.qty
      return a
    },{'入库':0,'出库':0,'移库':0}))
    const moved=type=>totals.value[type]
    const jobs=computed(()=>(db.active?[db.active,...db.history]:db.history).filter(t=>
      (!onlyDone.value||t.time)&&(!jobType.value||t.type===jobType.value)&&
      (!traceKey.value||(traceProduct.value?t.name===traceKey.value:[t.slot,t.destination].includes(traceKey.value)))&&
      (!fromDay.value||day(t.time||t.started||Date.now())>=fromDay.value)&&
      (!toDay.value||day(t.time||t.started||Date.now())<=toDay.value)&&
      [t.id,t.slot,t.destination||'',t.name,t.actor||''].some(v=>v.toUpperCase().includes(jobQuery.value.toUpperCase()))))
    const sheetNum=ref(1),pageSize=40
    const matched=computed(()=>page.value===tabs[1]?results.value:page.value===tabs[2]?jobs.value:filtered.value)
    const pages=computed(()=>Math.max(1,Math.ceil(matched.value.length/pageSize)))
    const visibleRows=computed(()=>matched.value.slice((sheetNum.value-1)*pageSize,sheetNum.value*pageSize))
    Vue.watch(pages,n=>sheetNum.value=Math.min(sheetNum.value,n))
    Vue.watch([zone,state,query,jobQuery,jobType,traceKey,onlyDone,warning,fromDay,toDay,exactName],()=>sheetNum.value=1)
    const available=computed(()=>db.slots.filter(s=>draft.type==='入库'?!s.qty:s.qty))
    const chosen=computed(()=>available.value.find(s=>s.id===draft.slot))
    const suggested=computed(()=>{
      if(dialog.value!=='新建任务'||draft.type==='出库')return null
      const moving=draft.type==='移库'
      return Catalog.recommend(db.slots,moving?chosen.value?.name:draft.name,moving?draft.slot:'')
    })
    function useSuggestion(){
      if(suggested.value)draft[draft.type==='移库'?'destination':'slot']=suggested.value.id
    }
    const phase=computed(()=>server&&!connected.value?'待同步':task.value.type==='移库'?(percent.value<50?'移出中':'移入中'):task.value.type==='入库'?(percent.value<70?'运输中':'上架中'):(percent.value<30?'取货中':'运输中'))
    let world,chart,timer,elapsed=0
    const high=ref(true),tone=ref('info')
    function switchQuality(){
      high.value=!high.value
      world?.quality(high.value)
      flash(high.value?'高清模式 · 已开启地面反射':'流畅模式 · 已关闭地面反射')
    }
    function flash(t,level='info'){tone.value=level;msg.value=t;clearTimeout(timer);timer=setTimeout(()=>msg.value='',3400)}
    function save(){
      if(practice||!storageOK.value)return
      try{localStorage.setItem(cacheKey,JSON.stringify(db))}
      catch{storageOK.value=false;flash('本地存储不可用，关闭后本次进度会丢失','warn')}
    }
    // 服务端为唯一记账方。客户端只按最后一次采样的计时基准插值。
    let version=initial?.version,sequence=0,pollTimer,sampleTime=performance.now()
    let sampled=initial?.elapsed||0,duration=initial?.duration||14000
    const lastSync=ref(initial?Date.now():0),backing=ref(false)
    const statusText=computed(()=>canLogin?'体验模式':practice?'答辩练习':server?(connected.value?'正式库':'连接中断'):(storageOK.value?'本地仿真':'临时演示'))
    const syncTime=computed(()=>lastSync.value?new Date(lastSync.value).toTimeString().slice(0,8):'—')
    function planPoll(delay){
      clearTimeout(pollTimer)
      if(server)pollTimer=setTimeout(poll,delay??(!connected.value?1650:db.active?590:1450))
    }
    function disconnect(){
      if(connected.value)flash('连接中断，已暂停界面更新。正在重连…','warn')
      connected.value=false
    }
    function accept(data,own=false){
      const recovering=!connected.value
      connected.value=true;lastSync.value=Date.now()
      if(Reports.day(asOf.value)!==Reports.day(data.now))asOf.value=data.now
      sampled=data.elapsed;duration=data.duration;sampleTime=performance.now()
      paused.value=data.paused;speed.value=data.speed
      if(data.version!==version){
        const before=db.active?.id,latest=db.history[0]?.id
        version=data.version;asOf.value=data.now
        // 保持原数组与节点的引用，Three.js 的实例和表格共用相同库位。
        data.slots.forEach((slot,i)=>Object.assign(db.slots[i],slot))
        if(!own&&dialog.value==='维护商品'){
          const oldRow=db.products.find(p=>p.code===item.value.code)
          const nextRow=data.products.find(p=>p.code===item.value.code)
          if(JSON.stringify(oldRow)!==JSON.stringify(nextRow)){
            dialog.value=''
            flash('其他窗口已更新此商品，请核对后重新编辑','warn')
          }
        }
        db.products=data.products
        if(!data.after)db.history=data.history
        else if(data.history.length)db.history=data.history.concat(db.history)
        db.active=data.active;db.serial=data.serial
        const changed=before!==db.active?.id||latest!==db.history[0]?.id
        if(changed){
          if(!own&&['新建任务','库位详情'].includes(dialog.value)){
            dialog.value=''
            flash('仓库状态已变化，已更新库位信息','warn')
          }
          percent.value=db.active?Math.floor(100*sampled/duration):db.history.length?100:0
          world?.target(target.value,false)
          if(db.active||preview.value){
            drivingTo=''
            if(db.active)drive(sampled/duration)
          }else{
            if(before&&!guiding.value)view('总览')
            const t=db.history[0]
            flash(t.slot+'　'+t.name+' '+t.qty+' 件已'+t.type,'success')
          }
          if(page.value===tabs[0]&&!clean.value)nextTick(draw)
        }
      }
      if(recovering)flash('连接已恢复，仓库状态已同步','success')
    }
    async function poll(){
      if(!server||sending.value)return
      const ticket=++sequence
      clearTimeout(pollTimer)
      try{
        const data=await WarehouseLink.request('state?since='+encodeURIComponent(version)+
          (db.history.length?'&after='+encodeURIComponent(db.history[0].id):''))
        if(ticket===sequence)accept(data)
      }catch{if(ticket===sequence)disconnect()}
      finally{if(ticket===sequence)planPoll()}
    }
    async function send(action,params={}){
      if(sending.value||!connected.value)return false
      sending.value=true;sequence++;clearTimeout(pollTimer)
      try{
        const data=await WarehouseLink.request('command',{...params,action,version,after:db.history[0]?.id})
        accept(data,true)
        return true
      }catch(e){
        if(e.status&&e.status<500)flash(e.message,'warn')
        else disconnect()
        return false
      }finally{sending.value=false;planPoll(150)}
    }
    function changeSpeed(){
      const next=speed.value===1?2:1
      if(server)return send('speed',{id:db.active.id,speed:next})
      speed.value=next
    }
    function exportList(kind){
      const all=dialog.value==='数据中心'
      if(kind==='商品'){
        WarehouseLink.csv('商品档案',[['编码','名称','分类','件数','下限','上限','预警'],
          ...filtered.value.map(p=>[p.code,p.name,p.category,p.qty,p.low,p.high,p.status])])
      }else if(kind==='库存'){
        const rows=all?db.slots:results.value
        WarehouseLink.csv('库位清单',[['库位编号','库区','列','层','商品名称','数量（件）','状态'],
          ...rows.map(s=>[s.id,s.zone,s.col,s.level,s.name,s.qty,s.qty?'已占用':'空闲'])])
      }else{
        const rows=all?db.history:jobs.value
        WarehouseLink.csv('任务流水',[['任务编号','类型','商品名称','数量（件）','库位','移入库位','发起人','状态','完成时间'],
          ...rows.map(t=>[t.id,t.type,t.name,t.qty,t.slot,t.destination,t.actor,t.time?'已完成':paused.value?'已暂停':phase.value,
          t.time?timeText(t.time):''])])
      }
    }
    async function backup(){
      backing.value=true
      try{
        await WarehouseLink.backup()
        flash('已生成数据库备份，请查看浏览器下载记录','success')
      }catch{flash('备份失败，请检查服务和下载权限后重试','error')}
      finally{backing.value=false}
    }
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    function draw(){
      const el=document.getElementById('chart')
      if(!el||!el.clientWidth||!el.clientHeight)return
      if(!chart||chart.getDom()!==el){
        chart?.dispose()
        chart=echarts.init(el)
      }
      chart.resize()
      // 图表只画轨道，五行文字使用对应的原生按钮，支持键盘操作。
      const data=rank.value.map(g=>g.qty)
      chart.setOption({
        animation:false,grid:{top:0,left:0,right:0,bottom:0},
        xAxis:{show:false,type:'value',max:Math.max(1,data[0]*1.035)},
        yAxis:{show:false,type:'category',inverse:true,data:rank.value.map(g=>g.name)},
        series:[{type:'bar',silent:true,barWidth:Math.max(4,el.clientHeight/42),showBackground:true,
          backgroundStyle:{color:'#253a56',borderRadius:4},
          itemStyle:{borderRadius:4,color:new echarts.graphic.LinearGradient(0,0,1,0,[{offset:0,color:'#7087ff'},{offset:.58,color:'#52bdff'},{offset:1,color:'#64eafa'}])},data}]
      })
    }
    async function full(){
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
      catch{flash('浏览器未允许全屏，可按 F11 切换')}
    }
    function stockList(st='',z='',name=''){
      open(tabs[1])
      zone.value=z;state.value=st;exactName.value=name
    }
    const guiding=computed(()=>['巡航','答辩'].includes(mode.value))
    const shot=ref(0),halt=ref(false),tourTitles=Tour.titles
    let cruiseTime=0,priorClean=false
    const caption=computed(()=>[
      '01 号仓分为四个库区，每区 12 列、4 层，共 192 个库位。当前已用 '+used.value+' 个。',
      '月台是出入库交接点。入库按托上架，出库按整托取走，内部调拨经过交接点转运。',
      '货架前的数字显示实际占用。当前全仓有 '+fmt(total.value)+' 件商品，空闲 '+free.value.length+' 个库位。',
      db.active?'FL-02 正在执行 '+db.active.id+'，当前进度 '+percent.value+'%。完工前库存保持不变。':'FL-02 正在待命。系统保留 '+db.history.length+' 笔已完成任务，可按商品、库位和发起人追溯。',
      '库位利用率 '+rate.value+'%，'+alerts.value.length+' 种商品触发预警。统计页可按最近 7 天或 30 天查看出入库记录。'
    ][shot.value])
    function stepTour(delta){
      shot.value=(shot.value+delta+Tour.count)%Tour.count
      cruiseTime=shot.value*Tour.seconds
    }
    function open(t){
      if(guiding.value)view('总览')
      zone.value=query.value=state.value=jobType.value=jobQuery.value=''
      exactName.value='';traceProduct.value=false;sheetNum.value=1
      onlyDone.value=false
      warning.value=traceKey.value=fromDay.value=toDay.value=''
      sheet.value=false;page.value=t;dialog.value=''
      if(t===tabs[0])nextTick(draw)
    }
    function view(m){
      if(flat.value&&!['总览','答辩'].includes(m)&&!noGL.value)flat.value=false
      if(noGL.value&&!['答辩','总览'].includes(m))return flash('当前设备使用平面模式','warn')
      const guide=m==='巡航'||m==='答辩'
      if(guide&&!guiding.value)priorClean=clean.value
      if(!guide&&guiding.value)clean.value=priorClean
      if(guide){if(!noGL.value)flat.value=false;clean.value=true;shot.value=0;cruiseTime=0;halt.value=false}
      sheet.value=false;mode.value=m;world?.setView(m)
    }
    function locate(s){
      const wasFlat=flat.value
      open(tabs[0]);view('总览');flat.value=wasFlat
      selected.value=s;dialog.value='库位详情'
      clean.value=false
      floorZone.value=s.zone
      if(!db.active)world?.target(s,false,true)
    }
    function create(s,transfer=false){
      if(db.active)return flash('当前车辆正在作业','warn')
      Object.assign(draft,{destination:free.value[0]?.id||'',type:transfer?'移库':s?.qty?'出库':'入库',slot:s?.id||db.slots.find(v=>!v.qty)?.id||'',name:'伺服电机',qty:12})
      dialog.value='新建任务'
    }
    async function submit(){
      if(locked.value)return
      if(admin&&['新建商品','维护商品'].includes(dialog.value)){
        if(await send('product',item.value)){dialog.value='';flash('商品档案已保存','success')}
        return
      }
      if(dialog.value==='修改密码'){
        try{await WarehouseLink.request('password',profile.value);location.reload()}
        catch(e){flash(e.message,'warn')}
        return
      }
      const op=({'创建账号':'create','重置密码':'reset','变更角色':'role'})[dialog.value]
      if(op&&admin)return accounts({...profile.value,op})
      if(dialog.value!=='新建任务'||!canWork)return
      if(server){
        const ok=await send('start',{slot:draft.slot,type:draft.type,destination:draft.destination,name:draft.name,qty:draft.qty})
        if(ok){clean.value=false;open(tabs[0]);view('总览')}
        return
      }
      try{Stock.start(db,draft.slot,draft.name,draft.qty,draft.type,draft.destination)}
      catch(e){return flash(e.message,'error')}
      save();elapsed=0;percent.value=0;paused.value=false;clean.value=false
      open(tabs[0]);view('总览')
      drivingTo='';drive(0)
    }
    function demo(){create(target.value);submit()}
    function toggle(){
      if(server)return send(paused.value?'resume':'pause',{id:db.active.id})
      paused.value=!paused.value
    }
    // 弹窗打开时进入可操作控件，关闭后把键盘焦点交还入口。
    let trigger
    Vue.watch(dialog,(value,prior)=>{
      if(prior&&!['修改密码','重置密码','变更角色','创建账号'].includes(value))profile.value={}
      if(value&&!prior)trigger=document.activeElement
      nextTick(()=>{
        if(value)(document.querySelector('.shade form label input:not(:disabled),.shade form select,.shade form .dataRow,.shade form .primary:not(:disabled)')||document.querySelector('.shade form h2 button'))?.focus()
        else if(trigger?.isConnected)trigger.focus()
      })
      if(prior==='库位详情'&&!db.active){
        world?.target(target.value,preview.value)
        if(preview.value)world?.move(0,false)
      }
    })
    Vue.watch([sheet,rank,clean],()=>nextTick(draw))
    Vue.watch([zone,state,query,jobQuery,jobType,sheetNum,warning,traceKey,onlyDone,fromDay,toDay],()=>{const el=document.querySelector('.scroll');if(el)el.scrollTop=0})
    onMounted(()=>{
      Vue.watch(high,value=>document.getElementById('app').classList.toggle('eco',!value))
      if(!storageOK.value)flash('本地记录不可用，已进入临时模式并保留原记录','warn')
      const tick=()=>clock.value=new Date().toTimeString().slice(0,8)
      tick();setInterval(tick,1000)
      nextTick(draw)
      document.addEventListener('fullscreenchange',()=>expanded.value=!!document.fullscreenElement)
      window.addEventListener('resize',()=>{draw();drawReports()})
      if(!server)setInterval(()=>{if(Reports.day(asOf.value)!==Reports.day(Date.now()))asOf.value=Date.now()},60000)
      window.addEventListener('keydown',e=>{
        if(guiding.value&&!dialog.value){
          if(e.key==='Escape'){view('总览');return}
          if(e.key==='ArrowRight'||e.key==='ArrowLeft'){stepTour(e.key==='ArrowRight'?1:-1);e.preventDefault();return}
        }
        if(e.key==='Escape'){dialog.value='';sheet.value=false}
        if(dialog.value&&e.key==='Tab'){
          const items=Array.from(document.querySelectorAll('.shade form button:not(:disabled),.shade form input,.shade form select'))
          const first=items[0],last=items[items.length-1]
          if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
          else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
        }
      })
      try{
        world=createWarehouse(document.querySelector('#scene'),db,s=>{
          if(dialog.value||guiding.value)return
          if(db.active){flash(s.id+'　'+(s.qty?s.name+' '+s.qty+' 件':'空闲库位'));return}
          locate(s)
        },track)
        world.target(target.value,preview.value||!!db.active)
        document.querySelector('#scene canvas').addEventListener('webglcontextlost',event=>{
          event.preventDefault();flat.value=noGL.value=true;view('总览')
          flash('图形上下文已丢失，切换为平面模式。可刷新重试。','warn')
        })
        if(preview.value)world.move(0,false)
        if(db.active&&!server)flash('正在恢复未完成任务，从起点重新演示')
      }catch(e){
        console.warn('三维视图不可用',e)
        world=null;flat.value=true;noGL.value=true
        flash('WebGL 2 不可用，已切换至平面库位图','warn')
      }
      if(server){
        planPoll(50)
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
      }
      let last=performance.now(),lastDraw=last,motion=0
      let introStart
      function frame(now){
        const dt=Math.max(0,Math.min((now-last)/1000,.32));last=now
        if(db.active?!paused.value&&connected.value:!reduced.matches)motion+=dt*1000*(db.active?speed.value:1)
        if(db.active&&server){
          if(connected.value){
            const passed=paused.value?0:Math.max(0,now-sampleTime)*speed.value
            const p=Math.min(.99999,(sampled+passed)/duration)
            percent.value=Math.floor(100*p)
            drive(p)
          }
        }else if(db.active){
          if(!paused.value)elapsed+=dt*speed.value
          const p=Math.min(1,elapsed/14)
          percent.value=Math.floor(100*p)
          drive(p)
          if(p===1){
            const t=db.active
            Stock.finish(db,t.id);asOf.value=Date.now();save()
            world?.target(target.value,false);if(!guiding.value)view('总览')
            flash(t.slot+'　'+t.name+' '+t.qty+' 件已'+t.type+(storageOK.value?'':' · 本次进度未保存'),storageOK.value?'success':'warn')
            if(page.value===tabs[0]&&!clean.value)nextTick(draw)
          }
        }
        if(guiding.value){
          if(mode.value==='巡航'&&!halt.value&&!dialog.value)cruiseTime+=dt
          const f=Tour.frame(cruiseTime)
          shot.value=f.index
          world?.tourShot(f.index,(mode.value==='答辩'||reduced.matches) ? .5 : f.t)
        }
        if(page.value===tabs[0]&&!flat.value&&!document.hidden&&world){
          const interval=high.value?0:1000/30
          if(now-lastDraw>=interval){
            if(arriving.value)introStart??=now
            const intro=arriving.value?Math.min(1,(now-introStart)/3000):1
            if(intro>=1||reduced.matches)arriving.value=false
            world.render(Math.min(.32,(now-lastDraw)/1000),motion,now,reduced.matches,intro)
            lastDraw=now
          }
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    return {login,canLogin,arriving,tryInbound,timeText,practice,openPractice,flat,noGL,showPlan,floorZone,sheetNum,pages,visibleRows,suggested,useSuggestion,exactName,
      guiding,shot,halt,tourTitles,caption,stepTour,span,report,palette,reportList,onlyDone,exportReports,item,products,filtered,warning,alerts,fromDay,toDay,traceKey,historyFor,editProduct,free,user,admin,canWork,accounts,profile,editUser,panel,logout,server,connected,statusText,locked,backing,backup,syncTime,poll,exportList,changeSpeed,db,tabs,modes,sheet,expanded,jobQuery,jobType,mode,kind,fmt,rank,zoneList,dot,trace,moved,full,stockList,page,clock,clean,storageOK,open,view,task,phase,paused,speed,toggle,percent,preview,demo,create,submit,dialog,draft,available,chosen,selected,locate,results,query,zone,state,rate,used,total,target,shown,zones:Stock.zones,goods:Stock.goods,jobs,msg,tone,high,switchQuality}
  }
}).mount('#app')


}
WarehouseLink.boot(startUI)
