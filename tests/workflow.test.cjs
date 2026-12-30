// 直接执行应用的网络模块与 Python 服务器，模拟表单控件和浏览器 Cookie 容器。
// 在临时目录建库，跨两次独立服务进程核对暂停、复位、后台计时和整托移库。
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm')
const assert=require('node:assert/strict'),{spawn}=require('node:child_process')
const {setTimeout:delay}=require('node:timers/promises')
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'warevision-'))
let child,base
async function launch(){
  child=spawn(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-B','-X','utf8','backend/server.py','--port','0','--db',path.join(dir,'业务验收.sqlite3')],{cwd:root})
  child.stderr.on('data',d=>process.stderr.write(d))
  let data=''
  for await(const chunk of child.stdout){
    data+=String(chunk)
    const address=data.match(/http:\/\/127\.0\.0\.1:\d+/)
    if(address){base=address[0];return}
  }
  throw Error('服务启动失败 '+data)
}
async function stop(){
  if(child&&child.exitCode===null&&!child.signalCode){
    const done=new Promise(res=>child.once('exit',res))
    child.kill()
    await done
  }
}
function client(){
  let cookie='',state,reloaded=false
  const nodes={}
  const fields={username:{value:'demo-admin',focus(){}},password:{value:'only-for-testing'},repeat:{value:'only-for-testing'}}
  const document={querySelector:q=>q.includes('database')?{}:null,getElementById:id=>nodes[id]??={}}
  nodes.savedAccounts={replaceChildren(){}}
  fields.remember={checked:false}
  const form=nodes.auth={elements:fields,reset(){},querySelector:()=>({}),classList:{toggle(){}},setAttribute(){},removeAttribute(){}}
  const ctx=vm.createContext({document,AbortController,clearTimeout,setTimeout,console,location:{reload(){reloaded=true}},
    fetch:async(url,opts)=>{
      const r=await fetch(base+url,{...opts,headers:{...opts.headers,Cookie:cookie,Origin:base}})
      if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
      return r
    }})
  const link=vm.runInContext(fs.readFileSync(path.join(root,'src/sync.js'),'utf8')+'\nWarehouseLink',ctx)
  return {request:link.request,async login(){
    await link.boot(data=>{state=data})
    assert.equal(state,null)
    assert.ok(link.canLogin && link.practice && !link.enabled)
    assert.ok(form.onsubmit)
    await form.onsubmit({preventDefault(){}})
    assert.equal(reloaded,true)
    state=await link.request('state')
    assert.equal(state.user.username,'demo-admin')
    assert.equal(state.user.role,'管理员')
    return state
  }}
}
async function run(){
  await launch()
  const a=client(), s=await a.login()
  const second=client();await second.login()
  assert.equal(s.slots.length,192)
  const started=await a.request('command',{action:'start',type:'移库',slot:'A-01-01',destination:'A-03-02',version:s.version})
  const id=started.active.id
  const reading=await second.request('state')
  assert.equal(reading.active.id,id)
  const held=await second.request('command',{action:'pause',version:reading.version,id})
  assert.ok(held.paused)
  const backup=await a.request('backup')
  assert.equal(await backup.slice(0,15).text(),'SQLite format 3')
  await stop()
  await launch()
  const b=client(), reopened=await b.login()
  assert.ok(reopened.paused)
  assert.equal(reopened.active.id,id)
  const fast=await b.request('command',{action:'speed',version:reopened.version,id,speed:2})
  await b.request('command',{action:'resume',version:fast.version,id})
  await delay(7300)
  const end=await b.request('state')
  assert.equal(end.active,null);assert.equal(end.history.length,1)
  assert.equal(end.history[0].id,id)
  assert.equal(end.slots[0].qty,0);assert.equal(end.slots[9].qty,s.slots[0].qty)
  assert.equal(end.slots.reduce((n,x)=>n+x.qty,0),2082)
  const diff=await b.request('state?since='+encodeURIComponent(end.version))
  assert.equal(diff.slots,undefined)
  const demo=await (await fetch(base+'/practice.html')).text()
  assert.ok(demo.includes('content="practice"')&&!demo.includes('content="database"'))
  assert.deepEqual((await b.request('state')).history,end.history)
  console.log('Workflow PASS · 初始化、两个会话同步、备份、跨进程重启、暂停恢复、2 倍速移库、增量同步与练习隔离')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await stop();fs.rmSync(dir,{recursive:true,force:true})
})
