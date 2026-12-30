// 在 Node 中执行实际 Vue 模板与 setup 函数，不模拟 WebGL 或网络。
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8')
const ctx=vm.createContext({console,window:{},document:{
  querySelector:()=>null,getElementById:()=>null,createElement:()=>({
    set innerHTML(v){this.textContent=v.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');this.children=[{getAttribute:()=>v.split('"')[1]}]}
  })
},localStorage:{getItem:()=>null},matchMedia:()=>({matches:false}),performance,setTimeout:()=>0,clearTimeout(){}})
const run=source=>vm.runInContext(source,ctx)
run(read('vendor/vue.js'))
const template=read('index.html').split('id="app" v-cloak>')[1].split(/\n<\/div>\s*<div id="boot"/)[0]
assert.ok(template.includes('新建任务'))
ctx.template=template
ctx.window.Vue={...ctx.window.Vue}
ctx.window.Vue.createApp=opt=>({mount:()=>{ctx.ui=ctx.window.Vue.proxyRefs(opt.setup())}})
ctx.window.Vue.onMounted=()=>{}
run('const Vue=window.Vue, render=Vue.compile(template), WarehouseLink={boot(){},enabled:true}')
run(read('src/stock.js'));run(read('src/icons.js'))
for(const f of ['reports','catalog','tour']){
  if(fs.existsSync(require('node:path').join(__dirname,'../src/'+f+'.js')))run(read('src/'+f+'.js'))
}
run(read('src/app.js'))
function labels(){
  const tree=run('render(ui,[])')
  const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(' '):node?.children?text(node.children):''
  return text(tree)
}
for (const role of ['管理员','访客','操作员','离线']){
  ctx.role=role
  run("WarehouseLink.enabled=role!=='离线';startUI(WarehouseLink.enabled?{...Stock.seed(),elapsed:0,duration:14000,user:{role,username:'用户'}}:null)")
  const u=ctx.ui
  assert.equal(u.total,2082)
  assert.equal(u.used,144)
  assert.equal(labels().includes('启动入库演示'),role!=='访客')
  u.stockList('空闲');assert.equal(u.results.length,48)
  assert.equal(labels().includes('新建任务'),role!=='访客')
  u.stockList('','A');u.query='A-03-02';assert.equal(u.results.length,1)
  u.locate(u.results[0]);assert.ok(labels().includes('空闲库位'))
  u.open('任务调度');assert.ok(labels().includes('暂无任务'))
  u.dialog='数据中心';assert.equal(labels().includes('备份整个数据库'),role==='管理员')
  if(role==='管理员'){
    u.panel={users:[],audit:[]};u.dialog='账号与日志'
    assert.ok(labels().includes('创建账号'))
    u.editUser('创建账号');assert.ok(labels().includes('确认创建账号'))
  }
  if(role!=='访客'){u.create();assert.ok(labels().includes('确认并启动'))}
}
console.log('Vue PASS · 模板编译、三角色与离线界面、筛选、库位和表单')
run("WarehouseLink.enabled=true;startUI({...Stock.seed(),products:[{code:'WV-X',name:'新轴',category:'试验',low:1,high:2}],user:{role:'管理员',username:'testadmin'}})")
const u=ctx.ui
u.open('商品档案');assert.ok(labels().includes('新轴'));assert.equal(u.alerts.length,1)
u.editProduct();assert.ok(labels().includes('保存商品'))
u.create(u.db.slots[0],true);assert.ok(labels().includes('目标空库位'))
u.db.history=[{id:'YK-1',slot:'A-01-01',destination:'A-03-02',type:'移库',name:'轴',qty:1,time:1800000000000}]
u.historyFor('A-03-02');assert.equal(u.jobs.length,1);assert.ok(labels().includes('YK-1'))
u.fromDay='2099-01-01';assert.equal(u.jobs.length,0)
u.open('统计分析');assert.ok(labels().includes('库区利用率'))
u.reportList('移库');assert.equal(u.page,'任务调度');assert.equal(u.onlyDone,true)
u.open('全景监控');u.view('答辩');assert.ok(labels().includes('全仓布局'))
u.stepTour(-1);assert.ok(labels().includes('库区利用'));assert.equal(u.shot,4)
u.open('统计分析');assert.equal(u.guiding,false);assert.equal(u.clean,false)

u.stockList();assert.equal(u.pages,5);u.sheetNum=5;assert.equal(u.visibleRows.length,32)
u.open('全景监控');u.showPlan();assert.ok(labels().includes('平面库位'))
u.create();assert.ok(labels().includes('建议库位'));u.useSuggestion()
assert.ok(u.free.some(s=>s.id===u.draft.slot))
run("WarehouseLink.enabled=false;WarehouseLink.practice=true;startUI(null)")
assert.ok(labels().includes('刷新复原'))
assert.ok(ctx.ui.db.history.length>=21)
ctx.ui.open('统计分析');assert.ok(labels().includes('在库件数'))
run("WarehouseLink.canLogin=true;startUI(null)")
assert.ok(labels().includes('登录') && labels().includes('体验入库'))
assert.equal(ctx.ui.total,2131)
ctx.ui.tryInbound()
assert.equal(ctx.ui.db.active.slot,'A-02-01')
assert.equal(ctx.ui.db.active.qty,12)
assert.equal(ctx.ui.total,2131)
console.log('Preview PASS · 首页、体验入库、在途库存')
