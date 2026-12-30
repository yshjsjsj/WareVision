// 可复用结构件、托盘和周转箱。静态结构按材质合并为少量实例批次。
function equipment({T,scene,texture,panel,instances,box,light,halo}){
  const metal=0x516683,edge=0x9bacbf,ink=0x111a28,ice=0x91dfff
  const ax=new T.Vector3(0,1,0)
  const beamParts=[]
  function rod(a,b,r,c=metal,list=beamParts){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),d=to.clone().sub(from)
    const m=new T.Matrix4().compose(from.lerp(to,.5),
      new T.Quaternion().setFromUnitVectors(ax,d.clone().normalize()),new T.Vector3(r,d.length(),r))
    list.push([m,c])
  }
  function assemble(list,parent=scene,mat=new T.MeshPhongMaterial({specular:0x707f9e,shininess:38})){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,list.length)
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))})
    parent.add(mesh);return mesh
  }
  function tire(x,y,z,r,w,parent,roller=false){
    const hub=new T.Group();parent.add(hub);hub.position.set(x,y,z)
    const band=(radius,width,color)=>{
      const m=new T.Mesh(new T.CylinderGeometry(radius,radius,width,24),new T.MeshPhongMaterial({color,shininess:22}))
      m.rotation.z=Math.PI/2;hub.add(m)
    }
    band(r,w,roller?edge:0x0a0e17);band(.61*r,w+.018,metal);band(.41*r,w+.035,0x253142);band(.22*r,w+.04,edge)
    return hub
  }
  function plate(text,x,y,z,w,h,ry=0,parent=scene,fg='#eff7ff',bg='#0b1425'){
    const tex=texture(512,128,(g,W,H)=>{
      g.fillStyle=bg;g.fillRect(0,0,W,H)
      g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font='bold 86px Microsoft YaHei, sans-serif'
      g.fillText(text,256,65,470)
    })
    const p=panel(tex,x,y,z,w,h,ry);parent.add(p);return p
  }
  const stripe=texture(128,128,g=>{
    g.fillStyle='#111722';g.fillRect(0,0,128,128)
    g.lineWidth=23;g.strokeStyle='#ffb641'
    for(let i=-2;i<5;i++){g.beginPath();g.moveTo(0,i*52);g.lineTo(128,i*52+128);g.stroke()}
  })
  function racks(){
    const bolts=[]
    for(let n=0;n<4;n++){
      const x=-9+n*6
      for(const z of [8,-16]){
        for(const side of [-1,1]){
          const a=x+side*1.05
          box(a,.36,z,.26,.72,.27,ink)
          box(a,.075,z,.35,.15,.37,metal)
          if(z>0)panel(stripe,a,.395,z+.138,.26,.53)
          for(let l=0;l<4;l++){
            const y=.29+l*1.44
            box(a,y+.035,z,.14,.27,.165,metal)
            for(let b of [-.045,.097])bolts.push([a,y+b,z+.092,.045,.045,.025,0xcbd6df])
          }
        }
        for(let l=0;l<3;l++){
          const y=.45+l*1.44
          rod([x-1,y,z+.073],[x+1,y+1.23,z+.073],.052,metal)
          rod([x+1,y,z+.073],[x-1,y+1.23,z+.073],.052,metal)
        }
      }
      for(let col=0;col<12;col++){
        const z=7-col*2
        for(let l=0;l<4;l++){
          const y=.29+l*1.44
          box(x+1.143,y,z-.75,.012,.084,.31,0xd2dae0)
          box(x+1.143,y,z+.82,.012,.084,.15,0x59a8d9)
          for(let b of [-.032,.032])bolts.push([x+1.15,y+b,z+.965,.019,.035,.039,edge])
        }
      }
    }
    instances(bolts)
  }
  // 顶面独立绘制封箱胶带，立面绘制凹槽、物流标签和保护扣。
  function crateMap(carton){
    return texture(512,1024,(g,w,h)=>{
      const gradient=g.createLinearGradient(0,0,0,512)
      gradient.addColorStop(0,carton?'#e0c09e':'#b6c4d9')
      gradient.addColorStop(.14,carton?'#d1ab85':'#72839c')
      gradient.addColorStop(.92,carton?'#b59475':'#435472')
      gradient.addColorStop(1,'#263042')
      g.fillStyle=gradient;g.fillRect(0,0,512,512)
      g.fillStyle=carton?'#d2b18a':'#8a9cb4';g.fillRect(0,512,512,512)
      if(carton){
        g.fillStyle='#e6c998';g.fillRect(222,0,68,92);g.fillRect(222,512,68,512)
        g.fillStyle='#856141';g.fillRect(254,512,4,512)
        g.fillStyle='#9a795f';g.fillRect(0,0,512,8)
        g.fillStyle='#604734';g.font='bold 58px Arial';g.fillText('↑ ↑',40,424)
        g.fillRect(0,476,512,12)
      }else{
        g.fillStyle='#253346';g.fillRect(0,57,512,18);g.fillRect(0,420,512,14)
        g.fillStyle='#334154';g.fillRect(186,101,140,38)
        g.fillStyle='#bec9da';g.fillRect(192,104,128,7)
        for(let i=0;i<4;i++){
          g.fillStyle='#344462';g.fillRect(52+120*i,557,46,416)
          g.fillStyle='#677b91';g.fillRect(57+120*i,563,40,404)
        }
        for(const i of [4,450]){
          g.fillStyle='#1b273b';g.fillRect(i,0,58,512);g.fillRect(i,512,58,512)
          g.fillStyle='#a7b4c7';g.fillRect(i+5,0,9,512);g.fillRect(i+5,512,9,512)
          g.fillStyle='#879bb5';g.fillRect(i+10,32,43,82);g.fillRect(i+10,359,43,80)
          g.fillStyle='#202d46';g.fillRect(i+17,47,27,46);g.fillRect(i+17,374,27,46)
        }
      }
      g.fillStyle='#f1f3f4';g.fillRect(290,193,146,137)
      g.fillStyle='#212632';g.font='bold 18px Arial';g.fillText('WV   /   01',301,219)
      for(let x=301;x<423;x+=5){const b=(x*37%7)%4+1;g.fillRect(x,228,b,71)}
      g.font='14px monospace';g.fillText('S T O R A G E',301,319)
      g.fillStyle=carton?'#312826':'#c8d3e2';g.font='bold 18px Arial';g.fillText('W  /  01',86,248)
    })
  }
  const crateGeo=new T.BoxGeometry()
  const uv=crateGeo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,(i>=8&&i<16?0:.5)+.5*uv.getY(i))
  const crateMats=[false,true].map(c=>new T.MeshPhongMaterial({map:crateMap(c),shininess:c?8:42,specular:c?0x171412:0x546583}))
  const tray=[[0,.13,0,1.84,.055,1.74,0x73869a],[0,.023,0,1.84,.046,1.74,0x283246]]
  for(const x of [-.78,0,.78])tray.push([x,.078,0,.18,.067,1.72,0x49596c])
  const colorOf=s=>[0xbbcde7,0xa6b1c1,0xe3eaff,0xd6dce3][(s.col+2*s.level+s.zone.charCodeAt(0))%4]
  function cardboard(s){return (s.col+3*s.level+s.zone.charCodeAt(0))%5===0}
  function arrange(s,put){
    if(cardboard(s)){
      for(const x of [-.444,.444])for(const z of [-.425,.425])
        put(1,x,.63,z,.86,.94,.824,0xf3e3d5)
    }else put(0,0,.665,0,1.79,1.01,1.67,colorOf(s))
  }
  function cargo(slots,xyz){
    const sets=crateMats.map((m,i)=>new T.InstancedMesh(crateGeo,m,slots.length*(i?4:1)))
    const pallets=instances(slots.flatMap(s=>{
      const p=xyz(s)
      return tray.map(([x,y,z,w,h,d,c])=>[p.x+x,p.y+y,p.z+z,w,h,d,c])
    }))
    const base=pallets.instanceMatrix.array.slice(),dummy=new T.Object3D()
    sets.forEach(m=>scene.add(m))
    return function refresh(hide){
      sets.forEach(m=>m.count=0)
      let offset=0
      slots.forEach((s,i)=>{
        if(!s.qty||s.id===hide)return
        const p=xyz(s),size=tray.length*16
        pallets.instanceMatrix.array.set(base.subarray(i*size,(i+1)*size),offset*size);offset++
        arrange(s,(k,x,y,z,w,h,d,c)=>{
          const mesh=sets[k],a=mesh.count++
          dummy.position.set(p.x+x,p.y+y,p.z+z);dummy.scale.set(w,h,d);dummy.updateMatrix()
          mesh.setMatrixAt(a,dummy.matrix);mesh.setColorAt(a,new T.Color(c))
        })
      })
      pallets.count=offset*tray.length
      for(const m of [...sets,pallets]){
        m.instanceMatrix.needsUpdate=true
        if(m.instanceColor)m.instanceColor.needsUpdate=true
        m.boundingSphere=null
      }
    }
  }
  function payload(parent){
    const group=new T.Group();parent.add(group)
    instances(tray,group)
    const stack=new T.Group();group.add(stack)
    const singles=[0,1,2,3].map(()=>{const m=new T.Mesh(crateGeo,crateMats[0]);stack.add(m);return m})
    group.change=s=>{
      let i=0
      singles.forEach(m=>m.visible=false)
      arrange(s,(k,x,y,z,w,h,d)=>{
        const m=singles[i++];m.material=crateMats[k];m.visible=true;m.position.set(x,y,z);m.scale.set(w,h,d)
      })
    }
    group.change({col:1,level:1,zone:'A'})
    return group
  }
  function dock(){
    const truckX=-15.87
    // 货运车厢、驾驶室、后视镜和多轴车轮
    const cab=new T.Group();scene.add(cab)
    cab.position.set(truckX,0,16.15)
    const truck=[]
    truck.push([0,.74,-3.58,2.37,.28,9.23,ink],[0,2.32,-4.75,2.57,2.72,6.9,0x344963])
    for(const y of [1.02,3.68])truck.push([0,y,-4.75,2.67,.11,6.95,edge])
    for(let k=0;k<30;k++)truck.push([0,2.36,-8.08+.228*k,2.62,2.55,.048,metal])
    for(let k=0;k<7;k++)truck.push([-.9+.3*k,3.77,-4.75,.045,.048,6.66,0x778ba4])
    truck.push([0,1.81,0,2.46,2.55,2.31,metal],[0,2.17,.48,2.5,.96,1.45,0x0c1c30],
      [0,2.95,0,2.53,.36,2.38,0x849bb4],[0,.64,1.19,2.52,.29,.22,0x1d2938],
      [0,1.16,1.18,1.56,.81,.1,ink],[0,2.14,1.23,.06,.9,.1,metal])
    for(let i=0;i<5;i++)truck.push([0,.86+i*.134,1.25,1.49,.042,.04,metal])
    for(const side of [-1,1]){
      truck.push([side*1.35,2.25,.94,.35,.12,.09,ink],[side*1.51,2.27,1,.14,.48,.2,ink])
      box(side*.99,.93,1.21,.4,.14,.05,ice,cab,true)
      box(side*.78,2.83,1.21,.74,.055,.05,ice,cab,true)
      for(const z of [.03,-2.03,-5.95,-7.16])tire(side*1.12,.524,z,.52,.37,cab)
    }
    instances(truck,cab)
    plate('W / 01',1.332,2.35,-4.9,3.2,.88,Math.PI/2,cab)
    // 传送带经过卷帘门。货物进入末端遮挡段后循环回到门内。
    const x=-12.96
    box(x,.62,11,1.66,.34,8.92,ink)
    for(let i=0;i<44;i++)box(x,.83,6.7+i*.2,1.66,.115,.139,i%2===0?metal:edge)
    for(const side of [-1,1]){
      box(x+side*.865,.74,11,.095,.29,8.94,0x406894)
      box(x+side*.865,.91,11,.102,.032,8.94,edge)
      for(let z=7;z<=15;z+=2)box(x+side*.8,.32,z,.11,.65,.11,metal)
    }
    for(let i=0;i<2;i++)box(x+(i?1:-1)*.865,1.28,14,.104,1.19,.12,metal)
    box(x,1.92,14,1.86,.09,.15,ink)
    box(x,1.85,14,1.52,.044,.066,ice,scene,true)
    const parcels=[]
    for(let i=0;i<3;i++){
      const m=new T.Mesh(crateGeo,crateMats[1])
      m.scale.set(1.05,.73,1.13);m.position.set(x,1.26,0);scene.add(m);parcels.push(m)
    }
    plate('装 卸 月 台',-15.33,4.23,6.825,4.2,.83)
    for(let k=0;k<20;k++){
      const y=4.4-k*.22,z=4.6+k*.29
      if(k%3===0)box(-10.91,y+.51,z,.045,1,.045,edge)
    }
    rod([-10.91,5.4,4.6],[-10.91,1.22,10.11],.062,edge)
    for(const x of [-10.96,-12.04])rod([x,4.23,4.6],[x,.07,10.11],.14,ink)
    for(let k=0;k<5;k++)box(-15.3,7.96,5.8-k*3.91,6.4,.15,.1,metal)
    return (t)=>parcels.forEach((m,i)=>{
      m.position.z=6.22+(i*3+t*.0009)%9
      m.scale.y=.73*Math.min(1,(15.24-m.position.z)*2)
      m.position.y=.89+m.scale.y/2
    })
  }
  function roof(){
    const overhead=new T.Group(),beams=[],lamps=[]
    const cover=new T.Mesh(new T.BoxGeometry(37,.22,32.6),new T.MeshPhongMaterial({color:0x273b59}))
    cover.position.set(-1,10.27,-3.5);overhead.add(cover)
    for(let z=-18;z<13;z+=6){
      for(const y of [8.57,9.85])rod([-18.6,y,z],[16.75,y,z],.18,metal,beams)
      for(let j=0;j<22;j++)rod([-18.6+j*1.6,j%2?8.57:9.85,z],[-17+j*1.6,j%2?9.85:8.57,z],.089,metal,beams)
      for(let x=-18;x<17;x+=6){
        lamps.push([x,8.27,z,3.7,.085,.22,0xc4edff])
        rod([x-2,8.43,z],[x+2,8.43,z],.21,ink,beams)
      }
    }
    for(let x=-16;x<17;x+=3)rod([x,9.9,-19.5],[x,9.9,12.7],.21,ink,beams)
    for(let x=-12;x<=12;x+=6){
      const pipe=new T.Mesh(new T.CylinderGeometry(.21,.21,31.8,14),new T.MeshPhongMaterial({color:0x8094ae}))
      pipe.rotation.x=Math.PI/2;pipe.position.set(x+.6,8.93,-3.6);overhead.add(pipe)
    }
    assemble(beams,overhead);instances(lamps,overhead,new T.MeshBasicMaterial())
    scene.add(overhead);return overhead
  }
  function install(){
    racks()
    const run=dock(),cap=roof()
    assemble(beamParts)
    return {cap,run}
  }
  return {install,cargo,payload,plate,tire}
}
