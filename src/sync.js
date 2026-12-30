// 只有由内置服务返回的页面才启用数据库。连接中断时绝不切到另一份库存。
const WarehouseLink=(()=>{
  const enabled=!!document.querySelector('meta[name="warevision-mode"][content="database"]')
  let openLogin=()=>{};let practice=!enabled&&(!!document.querySelector('meta[name="warevision-mode"][content="practice"]')||location.hash==='#practice')
  function openPractice(){
    const url=new URL(location.href)
    if(enabled)url.pathname='/practice.html'
    url.hash='practice';url.search=''
    window.open(url.href,'_blank','noopener')
  }
  let owner
  const local=enabled&&location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)
  let pairing=local&&location.hash.match(/^#pair=([A-Za-z0-9_-]{43})$/)?.[1]
  if(pairing)history.replaceState(null,'',location.pathname+location.search)
  async function request(path,body){
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),path==='backup'?30000:7000)
    try{
      const options={signal:controller.signal,cache:'no-store',headers:{'X-WareVision':'1'}}
      if(body){
        options.method='POST'
        options.headers['Content-Type']='application/json'
        options.body=JSON.stringify(body)
      }
      if(owner)options.headers['X-Account']=encodeURIComponent(owner)
      const r=await fetch('/api/'+path,options)
      if(owner&&r.status===401)location.reload()
      if(!r.ok){
        const details=await r.json().catch(()=>({message:r.status===429?'尝试频繁，请稍后再试':'数据服务暂时不可用'}))
        const e=Error(details.message||'数据服务暂时不可用')
        e.status=r.status
        throw e
      }
      if(path==='backup')return await r.blob()
      return await r.json()
    }finally{clearTimeout(timeout)}
  }
  async function boot(mount){
    if(!enabled)return mount(null)
    const label=document.getElementById('bootText')
    label.textContent='正在连接本机仓库数据库…'
    let data
    try{
      if(pairing){
        try{await request('pair',{code:pairing})}
        catch(e){if(e.status!==403)throw e}
        pairing=null
      }
      try{data=await request('state')}
      catch(e){
        if(e.status!==401)throw e
        practice=true;const {setup}=await request('status')
        const form=document.getElementById('auth'), f=form.elements
        label.textContent=setup?'首次使用 · 请创建自己的管理员账号':'WAREVISION   /   01 号仓'
        document.getElementById('authTitle').textContent=setup?'初始化管理员':'账号登录'
        document.getElementById('confirmRow').hidden=!setup
        f.repeat.required=setup
        f.password.autocomplete=setup?'new-password':'current-password'
        const btn=form.querySelector('button[type="submit"]')
        btn.textContent=setup?'创建并进入':'进入仓库'
        const msg=document.getElementById('authError'),panel=document.getElementById('savedPanel')
        const list=document.getElementById('savedAccounts'),manage=document.getElementById('manageCards')
        document.getElementById('rememberRow').hidden=!local
        let editing=false,busy=false,cards=[]
        function render(){
          panel.hidden=!cards.length
          form.classList.toggle('withCards',!!cards.length)
          manage.textContent=editing?'完成':'管理'
          list.replaceChildren()
          for(const {username,role} of cards){
            const row=document.createElement('button')
            row.type='button';row.className='savedCard';row.dataset.role=role
            const icon=document.createElement('span'),name=document.createElement('strong')
            const tag=document.createElement('small'),action=document.createElement('span')
            icon.textContent=(username.match(/[0-9]{2}$/)?.[0]||username.slice(0,1)).toUpperCase()
            name.textContent=username;name.title=username
            tag.textContent=role;action.textContent=editing?'移除':'→'
            row.append(icon,name,tag,action)
            row.setAttribute('aria-label',(editing?'移除 ':'登录 ')+username+' '+role)
            row.onclick=()=>{
              if(editing&&!confirm('从快捷登录移除 '+username+'？账号和库存都会保留。'))return
              submit(editing?'cards':'quick',{username})
            }
            list.append(row)
          }
        }
        manage.onclick=()=>{if(!busy){editing=!editing;render()}}
        async function submit(path,payload){
          if(busy)return
          busy=true;btn.disabled=true;msg.textContent=''
          form.setAttribute('aria-busy','true')
          try{
            const result=await request(path,payload)
            if(path==='cards'){cards=result.cards;render();return}
            form.reset();form.hidden=true
            location.reload()
          }catch(error){
            msg.textContent=error.message
            if(path==='quick'&&error.status===401){cards=cards.filter(c=>c.username!==payload.username);render()}
            if(error.status===409)location.reload()
          }finally{busy=false;btn.disabled=false;form.removeAttribute('aria-busy')}
        }
        form.onsubmit=event=>{
          event.preventDefault()
          if(setup&&f.password.value!==f.repeat.value){msg.textContent='两次密码不一致';return}
          return submit(setup?'setup':'login',{username:f.username.value.trim(),password:f.password.value,
                                    remember:local&&f.remember.checked})
        }
        if(local&&!setup)cards=(await request('cards')).cards
        render();form.hidden=false
        const dialog=document.getElementById('signIn')
        form.querySelector('.closeLogin').onclick=()=>dialog.close()
        dialog.onclose=()=>{form.reset();msg.textContent='';editing=false}
        openLogin=()=>{render();dialog.showModal();(list.firstElementChild||f.username).focus()}
        return mount(null)
      }
      owner=data.user.username
      if(!data.version||data.slots.length!==192)throw Error('仓库数据不完整')
    }catch{
      label.textContent='未连接到仓库数据库，请检查启动窗口。3 秒后自动重试…'
      setTimeout(()=>boot(mount),3000)
      return
    }
    mount(data)
  }
  function download(blob,file){
    const url=URL.createObjectURL(blob)
    const a=document.createElement('a')
    a.href=url;a.download=file
    document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  function stamp(){
    const d=new Date()
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19).replace(/[T:]/g,'-')
  }
  async function backup(){
    const blob=await request('backup')
    if(blob.size<512||await blob.slice(0,15).text()!=='SQLite format 3')throw Error('备份格式异常')
    download(blob,'WareVision-'+stamp()+'.sqlite3')
  }
  function csv(title,rows){
    function cell(v){
      let s=String(v??'')
      // 商品名称是用户输入。导入表格时让公式前缀按纯文本处理。
      if(/^\s*[=+@-]/.test(s))s="'"+s
      return '"'+s.replaceAll('"','""')+'"'
    }
    const content=rows.map(row=>row.map(cell).join(',')).join('\r\n')
    download(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}),(practice?'练习样例-':'')+title+'-'+stamp()+'.csv')
  }
  return {get enabled(){return enabled&&!practice},get practice(){return practice},get canLogin(){return enabled&&practice},login:()=>openLogin(),openPractice,boot,request,backup,csv}
})()
