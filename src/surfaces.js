// 使用固定种子，使同一仓库每次打开时拥有相同的建筑轮廓、地面纹理和灯光。
function makeSurfaces({T,scene,renderer,camera,texture,panel}){
  let seed=2027
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const sky=texture(4096,1024,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h)
    ;['#030917','#07112a','#1d315d','#706b97','#182d4c'].forEach((v,k)=>grad.addColorStop(k/4,v))
    g.fillStyle=grad;g.fillRect(0,0,w,h)
    for(let layer=0;layer<3;layer++){
      for(let x=0;x<w;){
        const wide=30+Math.floor(rand()*84),y=Math.floor(330+layer*106+rand()*245)
        g.fillStyle=['#35436a','#222f50','#101e35'][layer]
        g.fillRect(x,y,wide,h-y)
        g.fillRect(x+wide*.2,y-10,wide*.5,10)
        if(rand()<.25){
          g.fillRect(x+wide/2,y-48,2,42)
          g.fillStyle='#ffa3c2';g.fillRect(x+wide/2-1,y-48,4,4)
        }
        g.fillStyle='#010c224a';g.fillRect(x,y,wide*.28,h-y)
        for(let j=y+7;j<h;j+=8){
          const tint=rand()
          for(let k=x+4;k<x+wide-5;k+=6)if(rand()<.42){
            g.fillStyle=(tint>.88?'rgba(211,196,255,':'rgba(159,205,255,')+(.18+rand()*.68)+')'
            g.fillRect(k,j,3.6,3)
          }
        }
        if(rand()>.52){
          g.fillStyle=rand()>.5?'#9796fa':'#5fbcff'
          g.fillRect(x+wide*.28,y,1.5,110)
          g.fillRect(x+wide*.28,y,wide*.72,2)
        }
        x+=wide+rand()*32
      }
      const fog=g.createLinearGradient(0,435,0,925)
      fog.addColorStop(0,'#8390ee00');fog.addColorStop(1,'#9d9dec6e')
      g.fillStyle=fog;g.fillRect(0,0,w,h)
    }
  })
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    const backdrop=panel(sky,-66*Math.sin(a),14,-66*Math.cos(a),132.1,46,a)
    backdrop.material.fog=false
    backdrop.material.color.set(0xc0c3ec)
  }
  const tile=texture(2048,2048,(g,w,h)=>{
    g.scale(w/50,h/50);g.translate(25,25)
    g.fillStyle='#28344b';g.fillRect(-25,-25,50,50)
    for(let x=-25;x<25;x+=2)for(let z=-25;z<25;z+=2){
      g.fillStyle='rgba(139,172,216,'+(.09*rand())+')';g.fillRect(x,z,2,2)
      g.lineWidth=.018;g.strokeStyle='#53647e';g.strokeRect(x+.02,z+.02,2,2)
      g.strokeStyle='#152137';g.strokeRect(x,z,2,2)
    }
    for(let x=-18;x<=15;x+=6){
      const l=g.createLinearGradient(x-2.6,0,x+2.6,0)
      ;['#5390ff00','#a6d2ff1a','#c3def648','#a6d2ff1a','#5390ff00'].forEach((v,k)=>l.addColorStop(k/4,v))
      g.fillStyle=l;g.fillRect(x-2.6,-19,5.2,38)
    }
    function patch(x,z,w,d){
      g.shadowColor='#000616';g.shadowBlur=40;g.fillStyle='#0a1426'
      g.fillRect(x,z,w,d);g.shadowBlur=0
    }
    patch(-17.1,7.6,2.65,9.8);patch(-14,6.7,1.9,9.4)
    patch(-19,-19,7,25.65);patch(-11.98,4.6,1.28,6)
    for(let x=-9;x<=9;x+=6){
      patch(x-1.22,-16.1,2.44,24.24)
      g.strokeStyle='#72849b';g.lineWidth=.055;g.strokeRect(x-1.46,-16.35,2.92,24.8)
      g.fillStyle='#a3b5cb'
      for(let i=0;i<8;i++){g.beginPath();g.moveTo(x-1.38+i*.34,8.62);g.lineTo(x-1.2+i*.34,8.87);g.lineWidth=.115;g.stroke()}
    }
    g.fillStyle='#7c94ac';for(let i=-10;i<16;i+=1.45)g.fillRect(i,16.35,.8,.07)
    g.fillStyle='#7d9bb8';g.fillRect(-11.5,11.34,.08,6);g.fillRect(-17.6,7,.07,11)
    // 货架前沿和交接区的地坪标识一次绘制，不增加逐帧几何开销。
    g.save()
    g.textAlign='center';g.textBaseline='middle';g.font='bold .62px Arial'
    for(let i=0;i<4;i++){
      const x=-9+i*6
      g.fillStyle='#c1d8ed';g.fillText('0'+(i+1)+'   /   '+'ABCD'[i],x,9.65)
      for(const edge of [x+1.45,x+4.52]){
        g.fillStyle='#8faecc88'
        for(let j=0;j<14;j++)g.fillRect(edge,7.6-j*1.72,.047,.9)
      }
      for(let j=0;j<4;j++){
        g.fillStyle='#adc6dc99'
        g.fillRect(x+1.55+j*.78,10.3,.52,1.38)
      }
    }
    g.strokeStyle='#7dbde8';g.lineWidth=.07;g.strokeRect(-11.4,13.68,5.86,2.5)
    g.fillStyle='#a5d8f2';g.font='bold .42px Arial';g.fillText('01   /   TRANSFER',-8.43,17.1)
    g.restore()
    for(let i=0;i<100;i++){
      g.fillStyle='#00091b18';g.fillRect(-20+rand()*40,11+rand()*4,rand()*5,.02)
    }
    for(let j=0;j<84000;j++){g.fillStyle=j%2?'#a7caed19':'#010c191e';g.fillRect(rand()*50-25,rand()*50-25,.05,.04)}
  })
  // 以地坪为镜面建立翻转相机。用低分辨率纹理和多点采样模拟磨砂环氧地面。
  const reflection=new T.WebGLRenderTarget(640,360,{depthBuffer:true})
  const reflected=new T.PerspectiveCamera()
  const pv=new T.Matrix4(),dir=new T.Vector3(),up=new T.Vector3()
  const uniforms={surface:{value:tile},mirror:{value:reflection.texture},pv:{value:pv},strength:{value:1}}
  const ground=new T.Mesh(new T.PlaneGeometry(50,50),new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 vUv;
      varying vec4 proj;
      varying vec3 eye;
      uniform mat4 pv;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*viewMatrix*p;
        eye=cameraPosition-p.xyz;proj=pv*p;vUv=uv;
      }`,
    fragmentShader:`
      uniform sampler2D surface;
      uniform sampler2D mirror;
      uniform float strength;
      varying vec4 proj;
      varying vec3 eye;
      varying vec2 vUv;
      void main(){
        vec3 paint=texture2D(surface,vUv).rgb;
        vec2 u=proj.xy/proj.w*.5+.5;
        float grazing=1.-abs(normalize(eye).y);
        vec2 d=vec2(.0018,.006);
        u+=.001*vec2(sin(vUv.y*5000.),cos(vUv.x*6000.));
        vec3 r=texture2D(mirror,u).rgb*.36;
        r+=.19*(texture2D(mirror,u+d).rgb+texture2D(mirror,u-d).rgb);
        d.x=-d.x;
        r+=.13*(texture2D(mirror,u+2.*d).rgb+texture2D(mirror,u-2.*d).rgb);
        float ao=smoothstep(.003,.07,paint.b);
        gl_FragColor=vec4(paint*.86+r*(.135+.23*grazing*grazing)*strength*ao,1.);
        #include <colorspace_fragment>
      }`
  }))
  ground.rotation.x=-Math.PI/2;scene.add(ground)
  let last=-Infinity,updated=false
  function draw(time,quality,changed){
    uniforms.strength.value=quality?1:0
    const interval=changed?45:260
    if(quality&&(!updated||time-last>=interval)){
      reflected.position.copy(camera.position);reflected.position.y*=-1
      camera.getWorldDirection(dir);dir.y*=-1
      up.set(0,1,0).applyQuaternion(camera.quaternion);up.y*=-1
      reflected.up.copy(up)
      reflected.lookAt(dir.add(reflected.position))
      reflected.projectionMatrix.copy(camera.projectionMatrix)
      reflected.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      reflected.updateMatrixWorld()
      pv.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
      ground.visible=false
      renderer.setRenderTarget(reflection)
      renderer.render(scene,reflected)
      renderer.setRenderTarget(null)
      ground.visible=true;last=time;updated=true
    }
    renderer.render(scene,camera)
  }
  return {draw,invalidate(){updated=false}}
}
