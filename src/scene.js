// 坐标单位是米。仓库纵深朝 -Z，货架向 +X 开放。
function createWarehouse(host,db,select,track){
  const T=THREE, V=T.Vector3, scene=new T.Scene()
  const camera=new T.PerspectiveCamera(46,1,.08,190)
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45))
  const canvas=renderer.domElement
  host.appendChild(canvas)
  scene.background=new T.Color(0x101c38)
  scene.fog=new T.FogExp2(0x182948,.007)
  scene.add(new T.HemisphereLight(0xc1deff,0x8191b2,1.79))
  const key=new T.DirectionalLight(0xe1f0ff,2.52)
  key.position.set(10,18,6);scene.add(key)
  const rim=new T.DirectionalLight(0x8585ff,1.3)
  rim.position.set(-4,5,-9);scene.add(rim)
  const cube=new T.BoxGeometry(), batch=[], materials=new Map(), dummy=new T.Object3D()
  function box(x,y,z,w,h,d,c,parent=null,flat=false,angle=0){
    if(!parent){batch.push([x,y,z,w,h,d,c,angle]);return}
    const id=c+':'+flat
    if(!materials.has(id))materials.set(id,flat?new T.MeshBasicMaterial({color:c}):new T.MeshLambertMaterial({color:c}))
    const obj=new T.Mesh(cube,materials.get(id))
    obj.scale.set(w,h,d);obj.position.set(x,y,z);obj.rotation.y=angle
    parent.add(obj);return obj
  }
  function instances(parts,parent=scene,mat=new T.MeshLambertMaterial()){
    const mesh=new T.InstancedMesh(cube,mat,parts.length)
    parts.forEach(([x,y,z,w,h,d,c,a],i)=>{
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.y=a||0
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c))
    })
    parent.add(mesh);return mesh
  }
  function texture(w,h,paint){
    const c=document.createElement('canvas');c.width=w;c.height=h
    paint(c.getContext('2d'),w,h)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
  }
  function panel(t,x,y,z,w,h,ry=0,rx=0,opacity=1){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:opacity<1,opacity,depthWrite:opacity===1}))
    m.rotation.set(rx,ry,0,'YXZ');m.position.set(x,y,z);scene.add(m);return m
  }
  function sign(str,x,y,z,w,h,ry=0){
    const tex=texture(512,256,(g,W,H)=>{
      g.fillStyle='#101f39';g.fillRect(0,0,W,H)
      g.strokeStyle='#86dfff';g.lineWidth=8;g.strokeRect(4,4,W-8,H-8)
      g.fillStyle='#e3f7ff';g.shadowColor='#44abff';g.shadowBlur=15
      g.font='bold '+Math.min(184,760/str.length)+'px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(str,256,138)
    })
    return panel(tex,x,y,z,w,h,ry)
  }
  const dark=0x172437,steel=0x536784,edge=0x90aaca,ice=0x96edff,amber=0xffad40
  const surfaces=makeSurfaces({T,scene,renderer,camera,texture,panel})
  const halo=texture(128,128,g=>{
    const gradient=g.createRadialGradient(64,64,0,64,64,64)
    gradient.addColorStop(0,'#a2eaff');gradient.addColorStop(.32,'#3a92ff65');gradient.addColorStop(1,'#0768ff00')
    g.fillStyle=gradient;g.fillRect(0,0,128,128)
  })
  function light(x,y,z,w,h,angle=0){
    const b=panel(halo,x,y,z,w,h,angle,0,.72)
    b.material.blending=T.AdditiveBlending
  }
  box(0,4,-19.5,41,8,.3,dark)
  box(0,8,-19.2,41,.35,1.6,0x101c31)
  for(let i=-18;i<=17;i+=5)light(i,7.46,-18.65,7,2.42)
  // 右墙上的高窗、横梁和冷光灯带
  box(16.9,4,-4,.38,8,31,dark)
  box(16.6,8,-4,1.26,.35,31,0x101c31)
  for(let z=-18;z<11;z+=3.6){
    box(16.6,4,z,.6,8,.17,0x394f6b)
    box(16.6,4.79,z+1.7,.18,2.4,3.12,0x3d6394)
    box(16.42,4.79,z+1.7,.12,.07,3.16,dark)
    box(16.42,4.79,z+1.7,.12,2.4,.07,dark)
    box(16.29,7.08,z+1.76,.12,.11,2.53,ice,scene,true)
    light(16.18,7.08,z+1.76,6,2.4,-Math.PI/2)
    box(16.25,.56,z+1.76,.2,.13,3.55,0x52688b)
    box(16.25,.24,z+1.76,.2,.13,3.55,0x52688b)
  }
  for(let i=-20;i<=20;i+=.55)box(i,4,-19.3,.07,7.9,.12,0x253952)
  for(let i=-20;i<=20;i+=5){
    box(i,4,-19.05,.26,8,.5,steel)
    if(i<20)box(i+2.5,7.5,-18.84,3.8,.11,.16,ice,scene,true)
  }
  box(-18.8,4,-3,.3,8,33,dark)
  for(let i=-18;i<14;i+=4){
    box(-18.4,4,i,.45,8,.18,steel)
    box(-18.3,7.5,i+1.9,.12,.09,3,ice,scene,true)
  }
  // 装卸月台与二层控制室
  box(-15.35,4,-3,6.5,8,19,0x1c304c)
  box(-15.35,4,6.6,6.5,.25,.4,steel)
  box(-15.35,1.8,6.6,5,3.45,.14,0x09111d)
  for(let i=0;i<12;i++)box(-15.35,2.35+i*.1,6.7,4.8,.08,.12,steel)
  for(const x of [-17.94,-12.77])box(x,1.8,6.75,.08,3.6,.1,ice,scene,true)
  box(-15.35,3.56,6.75,5.2,.08,.08,ice,scene,true)
  sign('W / 01',-15.35,6,6.73,4.5,1.8)
  for(let i=0;i<10;i++)box(-12.06,6,-12+i*1.8,.1,1.55,1.65,0x4889ba)
  box(-11.43,4.4,-4,1.5,.14,17,steel)
  for(let i=-12;i<=4;i++)box(-10.8,4.93,i,.045,1,.045,edge)
  box(-10.8,5.42,-4,.05,.05,16,edge)
  for(let i=0;i<20;i++)box(-11.5,4.4-i*.22,4.6+i*.29,1.18,.13,.3,steel)
  const kit=equipment({T,scene,texture,panel,instances,box})
  const {cap,run}=kit.install()
  // 货架和库位分离；同类几何用实例化绘制，避免逐箱发出绘制命令。
  const xyz=s=>new V(-9+Stock.zones.indexOf(s.zone)*6,.38+(s.level-1)*1.44,9-s.col*2)
  for(let n=0;n<4;n++){
    const x=-9+n*6
    for(let k=0;k<=12;k++)for(let side of [-1,1]){
      box(x+side*1.05,3,8-k*2,.105,6,.13,steel)
      box(x+side*1.05,.33,8-k*2,.17,.64,.19,0xc88029)
      box(x+side*1.05,6,8-k*2,.14,.06,.18,edge)
    }
    for(let l=0;l<4;l++){
      const y=.29+l*1.44
      box(x,y,-4,2.2,.15,24,dark)
      for(let a of [-1,1])box(x+a*1.1,y,-4,.07,.09,24,edge)
      box(x,y,8,2.2,.12,.07,edge)
    }
    for(const side of [-1,1])box(x+side*1.05,6.03,-4,.09,.08,24,edge)
    for(let k=0;k<=12;k++)box(x,6.03,8-k*2,2.2,.06,.07,steel)
    box(x,6.12,8.08,2.14,.04,.04,ice,scene,true)
    sign(Stock.zones[n],x,5.32,8.135,1.9,1.35)
    light(x,6.15,8.15,3.52,.86)
    sign(Stock.zones[n]+'  /  0'+(n+1),x,6.25,-18.75,3,1.32)
  }
  light(-15.35,3.57,6.84,8,1.9)
  instances(batch,scene,new T.MeshPhongMaterial({specular:0x515d77,shininess:33}))
  const updateCargo=kit.cargo(db.slots,xyz)
  // 牌面始终读取已记账库存。只在库存变化后更新纹理。
  const signs=Stock.zones.map((name,i)=>{
    const tex=texture(512,112,()=>{})
    panel(tex,-9+6*i,4.36,8.166,1.92,.42)
    return {tex,name}
  })
  function refresh(hidden){
    updateCargo(hidden)
    for(const sign of signs){
      const {tex,name}=sign
      const n=db.slots.filter(s=>s.zone===name&&s.qty).length
      if(n===sign.last)continue
      sign.last=n
      const g=tex.image.getContext('2d')
      g.fillStyle='#0b2038';g.fillRect(0,0,512,112)
      g.fillStyle='#ceeaff';g.textBaseline='middle';g.font='600 60px Arial'
      g.fillText(n+' / 48',18,57)
      for(let i=0;i<12;i++){
        g.fillStyle=i*4<n?'#75e4ff':'#284563';g.fillRect(239+21*i,28,14,56)
      }
      tex.needsUpdate=true
    }
  }
  const picks=instances(db.slots.map(s=>{const p=xyz(s);return [p.x,p.y+.59,p.z,2,1.23,1.87,0xffffff]}))
  picks.visible=false
  refresh()
  const vehicle=new T.Group(), carriage=new T.Group()
  scene.add(vehicle);vehicle.add(carriage)
  // 车头在局部 -Z，门架和货叉跟随车身旋转
  function body(x,y,z,w,h,d,color,parent=vehicle,lamp=false){return box(x,y,z,w,h,d,color,parent,lamp)}
  const wheels=[],blinker=new T.Group(),mast=new T.Group()
  vehicle.add(blinker,mast)
  body(0,.46,0,1.27,.47,2.04,0x141b29)
  body(0,.86,.2,1.39,.67,1.67,0xffa620)
  body(0,1.19,.37,1.2,.09,1.22,0x252b36)
  body(0,.84,1.05,1.03,.24,.06,0x222a37)
  body(0,.89,1.09,.82,.052,.04,amber,vehicle,true)
  body(0,1.29,.33,.64,.16,.56,dark)
  body(0,1.56,.61,.64,.55,.13,dark).rotation.x=.14
  body(0,1.37,-.45,.74,.24,.23,0x101d2d)
  const steer=new T.Mesh(new T.TorusGeometry(.215,.026,7,18),new T.MeshPhongMaterial({color:0x101622}))
  steer.position.set(0,1.58,-.41);steer.rotation.x=-.91;vehicle.add(steer)
  for(const side of [-1,1]){
    for(const z of [-.68,.74]){
      const w=kit.tire(side*.65,.345,z,.345,.255,vehicle)
      wheels.push(w)
      for(let j=0;j<5;j++){
        const angle=j*Math.PI*.4
        body(side*.146,.153*Math.sin(angle),.153*Math.cos(angle),.025,.048,.048,edge,w)
      }
      body(side*.54,1.67,z,.095,1.22,.095,0x1a2233)
    }
    body(side*.645,1.15,.04,.062,.06,1.6,steel)
    body(side*.54,2.27,-.77,.2,.1,.09,ice,vehicle,true)
    body(side*.51,1.52,-.96,.144,2.93,.14,0x202a37)
    body(side*.51,1.5,-1.037,.065,2.82,.026,edge)
    body(side*.414,1.49,-1.04,.112,2.79,.1,steel,mast)
    body(side*.414,1.53,-1.098,.055,2.6,.03,0xb6c3cd,mast)
    body(side*.4,.43,-1.14,.096,1.03,.12,steel,carriage)
    body(side*.4,-.038,-2,.17,.076,1.83,edge,carriage)
    body(side*.7,.76,.38,.045,.14,.56,0xd67617)
    kit.plate('FL-02',side*.7,.913,.16,.72,.26,side*Math.PI/2,vehicle,'#0b1827','#ffa320')
  }
  body(0,2.33,.03,1.39,.12,1.64,0xffa327)
  body(0,2.405,.04,1.24,.045,1.24,dark)
  for(let z=-.4;z<.6;z+=.24)body(0,2.44,z,1.3,.05,.058,steel)
  body(0,2.56,.5,.22,.13,.22,0x142e48)
  body(0,2.7,.5,.157,.15,.157,ice,blinker,true)
  body(0,2.96,-.96,1.15,.14,.16,steel)
  body(0,2.855,-1.06,.91,.095,.135,edge,mast)
  body(0,.82,-1.15,1.04,.08,.07,steel,carriage)
  body(0,.13,-1.15,1.04,.09,.07,steel,carriage)
  const load=kit.payload(carriage);load.position.z=-2.09
  const beacon=new T.PointLight(amber,2,3.4);beacon.position.set(0,.82,1.35);vehicle.add(beacon)
  const lamp=new T.PointLight(0xbdeaff,2,5);lamp.position.set(0,2.14,-1.5);vehicle.add(lamp)
  const focus=new T.Mesh(cube,new T.MeshBasicMaterial({color:amber,transparent:true,opacity:.23,depthWrite:false,depthTest:false}))
  focus.renderOrder=4
  focus.scale.set(2.12,1.26,1.92);scene.add(focus)
  const frame=new T.LineSegments(new T.EdgesGeometry(cube),new T.LineBasicMaterial({color:0xffce70,depthTest:false,transparent:true}))
  frame.renderOrder=5
  focus.add(frame)
  const hoverFrame=new T.LineSegments(frame.geometry,new T.LineBasicMaterial({color:0xc2f6ff,transparent:true,opacity:.87}))
  hoverFrame.scale.copy(focus.scale)
  hoverFrame.visible=false
  scene.add(hoverFrame)
  const route=new T.Group();scene.add(route)
  const shine=new T.MeshBasicMaterial({color:0xffbc46})
  for(let k=0;k<2;k++)route.add(new T.Mesh(cube,shine))
  const point=new T.Mesh(new T.SphereGeometry(.115,10,8),shine);scene.add(point)
  const glow=texture(128,16,g=>{
    const a=g.createLinearGradient(0,0,128,0)
    ;['#ff830000','#ff84007a','#ffe1a8','#ff84007a','#ff830000'].forEach((v,i)=>a.addColorStop(i/4,v))
    g.fillStyle=a;g.fillRect(0,0,128,16)
  })
  const beams=[0,Math.PI/2].map(a=>{
    const beam=panel(glow,0,.027,0,.94,1,a,-Math.PI/2,.95)
    beam.material.blending=T.AdditiveBlending
    return beam
  })
  const arrows=Array.from({length:14},()=>{
    const arrow=new T.Group()
    for(const side of [-1,1]){
      const bar=new T.Mesh(cube,shine)
      bar.scale.set(.087,.04,.42);bar.position.x=side*.135;bar.rotation.y=side*.78;arrow.add(bar)
    }
    scene.add(arrow);return arrow
  })
  let dest,corner,parking,travel,hideId,site,reverse=false
  vehicle.name='FL-02';carriage.name='托架';load.name='货托';focus.name='目标库位'
  const home=new V(-9.36,0,15.03)
  const shadowTex=texture(128,128,g=>{
    const a=g.createRadialGradient(64,64,12,64,64,63)
    a.addColorStop(0,'#01040a');a.addColorStop(.58,'#010817b0');a.addColorStop(1,'#01081700')
    g.fillStyle=a;g.fillRect(0,0,128,128)
  })
  const shade=panel(shadowTex,0,.015,0,3.5,6.5,0,-Math.PI/2,.84)
  vehicle.add(shade);shade.position.z=-.75
  let inspection=false,inspectMix=0
  const inspectCenter=new V(),inspectEye=new V(),aimAt=new V()
  function target(s,active,selected=false){
    inspection=selected
    if(selected){
      inspectCenter.copy(xyz(s));inspectCenter.y+=.61
      inspectEye.copy(inspectCenter).add(new V(3.62,2.3,4.9))
    }
    // 移库后半段仍隐藏源货托，直到两格在数据库内一同结算。
    const source=db.active?.type==='移库'?db.slots.find(v=>v.id===db.active.slot):null
    if(active&&source){hideId=source.id;refresh(hideId)}
    site=s;load.change(source||s);surfaces.invalidate();dest=xyz(s);focus.position.copy(dest);focus.position.y+=.61
    const color=selected?0x61e6ff:active?amber:0x55f5be
    focus.material.color.set(color);frame.material.color.set(active?0xffcf6b:color)
    corner=new V(dest.x+3.62,0,home.z)
    parking=new V(corner.x,0,dest.z)
    travel=home.distanceTo(corner)+corner.distanceTo(parking)
    const [a,b]=route.children
    a.position.set((home.x+corner.x)/2,.036,home.z);a.scale.set(corner.x-home.x,.028,.077)
    b.position.set(corner.x,.036,(home.z+dest.z)/2);b.scale.set(.077,.028,home.z-dest.z)
    route.visible=point.visible=active
    beams[0].position.set(corner.x,.024,b.position.z);beams[0].scale.y=b.scale.z
    beams[1].position.set(a.position.x,.024,home.z);beams[1].scale.y=a.scale.x
    beams.forEach(v=>v.visible=active)
    arrows.forEach(v=>v.visible=false)
    if(!active){vehicle.position.copy(home);vehicle.rotation.y=-Math.PI/2;mast.position.y=0;carriage.position.set(0,.2,0);load.visible=false;refresh();hideId=null;track(home.x,home.z)}
  }
  function along(v,d){
    const first=corner.x-home.x
    if(d<first)v.set(home.x+d,0,home.z)
    else v.set(corner.x,0,home.z-(d-first))
  }
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
  function move(p,outgoing){
    reverse=outgoing
    const t=outgoing?1-p:p
    const f=corner.x-home.x
    const dist=clamp(t/.7)*travel
    along(vehicle.position,dist)
    // 进巷后先升降，再对准库位。伸叉阶段只移动货叉，底盘停在货架外。
    const smooth=k=>k*k*(3-2*k)
    const turn=smooth(clamp((t-.823)/.092))
    vehicle.rotation.y= -Math.PI/2*clamp((f+.85-dist)/1.7)+turn*Math.PI/2
    const lift=smooth(clamp((t-.70)/.123))
    carriage.position.y=.2+lift*(dest.y-.2)
    mast.position.y=Math.max(0,carriage.position.y-1.72)
    for(const wheel of wheels)wheel.rotation.x=-dist/.345
    const reach=smooth(clamp((t-.915)/.085))
    track(vehicle.position.x,vehicle.position.z)
    vehicle.position.x-=1.28*reach
    carriage.position.z=-.25*reach
    load.visible=true
    if(outgoing && hideId!==site.id){hideId=site.id;refresh(hideId)}
  }
  // 三种相机共用同一场景和库位拾取逻辑。
  const initial={az:.132,elev:.407,radius:39.3}
  let mode='总览',{az,elev,radius}=initial,walkAngle=0,pitch=0
  const center=new V(-5.08,1.92,2.62),walker=new V(-5.9,1.65,13),keys=new Set()
  function setView(name){
    hideTip();mode=name;keys.clear();surfaces.invalidate()
    if(name!=='总览')inspectMix=0
    if(mode==='总览')({az,elev,radius}=initial)
    if(mode==='漫游'){walker.set(-5.9,1.65,13);walkAngle=0;pitch=0}
  }
  const cruiseEye=new V(),cruiseAim=new V()
  let shot=null
  function tourShot(index,t){shot={index,t}}
  function updateCamera(dt,reduced,intro){
    if((mode==='巡航'||mode==='答辩')&&shot){
      const {eye,look,zoom,roof}=Tour.pose(shot.index,shot.t,vehicle.position,camera.aspect)
      if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix()}
      camera.position.copy(cruiseEye.fromArray(eye))
      camera.lookAt(cruiseAim.fromArray(look))
      cap.visible=!!roof
      camera.updateMatrixWorld()
      return
    }
    // 窄屏扩大视角，避免相机后退到远景外。查看详情时从巷道方向观察目标货架。
    const compact=camera.aspect<1.1
    const zoom=mode==='总览'&&compact&&!inspection?Math.max(.26,camera.aspect/1.32):1
    if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix();surfaces.invalidate()}
    if(mode==='总览'){
      // 右侧两区作业时随车辆横移观察中心，防止车辆驶入俯视图下方。
      const shift=compact ? .28 : .55
      center.x=-5.08+Math.max(0,vehicle.position.x+2)*shift
      const r=radius*(compact?1:Math.max(1,1.89/camera.aspect))
      const angle=compact?clamp(elev+.25,.12,1.48):elev
      camera.position.set(r*Math.sin(az)*Math.cos(angle),r*Math.sin(angle),r*Math.cos(az)*Math.cos(angle)).add(center)
      inspectMix=clamp(inspectMix+(inspection?1:-1)*(reduced||compact?1:dt*2.35))
      const mix=inspectMix*inspectMix*(3-2*inspectMix)
      camera.position.lerp(inspectEye,mix)
      camera.lookAt(aimAt.copy(center).lerp(inspectCenter,mix))
      if(intro<1&&!reduced){
        const t=.5-.5*Math.cos(Math.PI*intro),u=1-t
        const a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t
        const end=camera.position
        end.set(-20*a-17*b-5*c+end.x*d,29*a+5*b+6*c+end.y*d,30*a+24*b+22*c+end.z*d)
        const focus=Math.sin(Math.PI*t)**2
        camera.lookAt(aimAt.copy(center).lerp(cruiseAim.set(-8.4,1.55,10.3),focus))
      }
    }else if(mode==='跟随'){
      const p=vehicle.position
      // 保持相机在通道上方，避免取高层货物时镜头穿过相邻货架。
      const height=carriage.position.y
      const aim=-Math.sin(vehicle.rotation.y)
      camera.position.set(p.x+.5+Math.max(0,aim)*1.7,4.35+height*.42,p.z+7.6)
      camera.lookAt(p.x+aim*1.05,1.26+height*.46,p.z-1.4)
    }else{
      const step=dt*(keys.has('ShiftLeft')?7:4)
      const fw=(keys.has('KeyW')-keys.has('KeyS'))*step, rt=(keys.has('KeyD')-keys.has('KeyA'))*step
      const dx=rt*Math.cos(walkAngle)+fw*Math.sin(walkAngle), dz=rt*Math.sin(walkAngle)-fw*Math.cos(walkAngle)
      const ok=(x,z)=>Math.abs(x)<15&&z<17&&z>-18&&x>-10.75&&
        (z>8.45||z< -16.45||![-9,-3,3,9].some(a=>Math.abs(x-a)<1.52))
      if(ok(walker.x+dx,walker.z))walker.x+=dx
      if(ok(walker.x,walker.z+dz))walker.z+=dz
      camera.position.copy(walker);camera.rotation.set(pitch,-walkAngle,0,'YXZ')
    }
    cap.visible=mode!=='总览'
    camera.updateMatrixWorld()
  }
  const ray=new T.Raycaster()
  // 为主体建筑与外墙添加拾取遮挡，避免在墙外选中墙内的库位。
  const walls=instances([[0,4,-19.5,41,8,.3,dark],[-18.8,4,-3,.3,8,33,dark],
    [-15.35,4,-3,6.5,8,19,dark],[16.9,4,-4,.38,8,31,dark]])
  walls.visible=false
  const tip=document.getElementById('hoverCard')
  const main=document.querySelector('main')
  const obstacles=Array.from(main.querySelectorAll('.panel,.tools,.views,.hint,.sheet'))
  const collision=(a,b)=>a.x<b.right+6&&a.y<b.bottom+6&&a.right+6>b.x&&a.bottom+6>b.y
  function protectedRects(){
    return obstacles.map(el=>el.getBoundingClientRect()).filter(b=>b.width&&b.height)
  }
  function pick(e){
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},camera)
    const h=ray.intersectObject(picks,false)[0]
    if(!h)return
    const w=ray.intersectObject(walls,false)[0]
    if(w&&w.distance<h.distance)return
    return db.slots[h.instanceId]
  }
  function hideTip(){tip.hidden=true;canvas.style.cursor='';hoverFrame.visible=false}
  function hover(e){
    if(e.pointerType==='touch')return
    const s=pick(e)
    if(!s)return hideTip()
    canvas.style.cursor='pointer'
    hoverFrame.position.copy(xyz(s));hoverFrame.position.y+=.61
    hoverFrame.visible=s.id!==site.id
    tip.textContent=s.id+'　'+(s.qty?s.name+' · '+s.qty+' 件':'空闲库位')
    tip.hidden=false
    const tw=tip.offsetWidth,th=tip.offsetHeight,top=canvas.getBoundingClientRect().top
    const boxes=protectedRects()
    for(const x of [e.clientX+16,e.clientX-tw-16,e.clientX-tw/2]){
      for(const y of [e.clientY-th-16,e.clientY+16]){
        if(x<4||x+tw>innerWidth-4||y<top+4||y+th>innerHeight-4)continue
        if(boxes.some(b=>collision({x,y,right:x+tw,bottom:y+th},b)))continue
        tip.style.transform='translate3d('+x+'px,'+(y-top)+'px,0)'
        return
      }
    }
    tip.hidden=true
  }
  let drag
  canvas.onpointerleave=hideTip
  canvas.onpointerdown=e=>{hideTip();canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,n:0}}
  canvas.onpointermove=e=>{
    if(!drag)return hover(e)
    const x=e.clientX-drag.x,y=e.clientY-drag.y
    drag.n+=Math.abs(x)+Math.abs(y);drag.x=e.clientX;drag.y=e.clientY
    if(mode==='总览'){az-=x*.006;elev=clamp(elev+y*.005,.12,1.48)}
    if(mode==='漫游'){walkAngle+=x*.005;pitch=clamp(pitch-y*.005,-1.2,1.2)}
  }
  canvas.onpointercancel=()=>drag=null
  canvas.onpointerup=e=>{
    const prev=drag;drag=null
    if(!prev||prev.n>5)return
    const s=pick(e)
    if(s){hideTip();select(s)}
  }
  canvas.onwheel=e=>{hideTip();e.preventDefault();if(mode==='总览')radius=clamp(radius+e.deltaY*.023,13,59)}
  window.addEventListener('keydown',e=>{if(!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))keys.add(e.code)})
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  resize();window.addEventListener('resize',resize)
  // 先放库位标签，再为叉车找空隙。空间不足时隐藏，避免与按钮或另一标签重叠。
  const labels=[document.getElementById('dest'),document.getElementById('lift')]
  function placeLabels(){
    if((mode==='答辩'||mode==='巡航')&&shot?.index!==3){
      labels.forEach(el=>el.hidden=true)
      return
    }
    const safe=protectedRects()
    for(const el of main.querySelectorAll('.guide,.tourBadge'))safe.push(el.getBoundingClientRect())
    const card=document.querySelector('.side form')
    if(card)safe.push(card.getBoundingClientRect())
    const bounds=host.getBoundingClientRect()
    if(!tip.hidden)safe.push(tip.getBoundingClientRect())
    const sizes=labels.map(el=>[el.offsetWidth,el.offsetHeight])
    labels.forEach((el,i)=>{
      const pos=(i?vehicle.position:focus.position).clone()
      pos.y+=i?2.95:.76
      pos.project(camera)
      const px=(pos.x+1)*bounds.width/2,py=(1-pos.y)*bounds.height/2
      if(mode==='漫游'||(mode==='跟随'&&i)||(inspection&&i)||Math.abs(pos.x)>1||Math.abs(pos.y)>1||pos.z<0||pos.z>1){
        el.hidden=true
        return
      }
      el.hidden=false
      const [w,h]=sizes[i]
      if(!w){el.style.visibility='hidden';return}
      for(const dx of (i?[0,34,-34]:[34,-34,0])){
        const dy=dx?29:16
        const x=px+dx-w/2,y=py-dy-h+bounds.top
        const rect={x,y,right:x+w,bottom:y+h}
        if(x<6||y<bounds.top+6||rect.right>bounds.right-6||rect.bottom>bounds.bottom-6||safe.some(b=>collision(rect,b)))continue
        el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y-bounds.top)+'px,0)'
        el.style.setProperty('--angle',Math.atan2(dx,dy)+'rad')
        el.style.setProperty('--len',Math.hypot(dx,dy)+'px')
        el.style.visibility='visible'
        safe.push(rect)
        return
      }
      el.style.visibility='hidden'
    })
  }
  let high=true
  function quality(enabled){
    high=enabled
    renderer.setPixelRatio(enabled?Math.min(devicePixelRatio,1.45):Math.min(1,devicePixelRatio))
    surfaces.invalidate()
    resize()
  }
  const prior=new T.Matrix4()
  function render(dt,time,now,reduced,intro=1){
    if(keys.size&&mode==='漫游')hideTip()
    updateCamera(dt,reduced,intro)
    focus.material.opacity=inspection ? .15 : reduced ? .33 : .36+.15*Math.sin(time*.004)
    if(point.visible){
      const dir=reverse?-1:1
      along(point.position,(travel+(dir*time*.006)%travel)%travel);point.position.y=.1
      arrows.forEach((arrow,i)=>{
        const d=i*3.4+((dir*time*.0016)%3.4+3.4)%3.4
        arrow.visible=d<travel-.25
        along(arrow.position,d);arrow.position.y=.08
        arrow.rotation.y=(d<corner.x-home.x?-Math.PI/2:0)+(reverse?Math.PI:0)
      })
    }
    placeLabels()
    run(time)
    blinker.visible=(time%1150)<800
    surfaces.draw(now,high,!camera.matrixWorld.equals(prior))
    prior.copy(camera.matrixWorld)
  }
  return {target,move,render,refresh,setView,quality,tourShot}
}

