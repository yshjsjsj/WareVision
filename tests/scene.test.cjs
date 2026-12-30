// 使用项目自带 Three.js 计算场景树、相机投影和货叉位置。
// 在没有显卡的 Node 环境中只替换像素输出、纹理绘图和 DOM 测量。
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
const noop=()=>{}, gradient=()=>({addColorStop:noop})
const drawing=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]||noop})
const stub=()=>({getContext:()=>drawing,querySelectorAll:()=>[],style:{setProperty:noop},offsetWidth:60,offsetHeight:20,hidden:false,
  getBoundingClientRect:()=>({x:0,y:0,top:60,bottom:800,width:1280,height:740,right:1280}),appendChild:noop,clientWidth:1280,clientHeight:740})
const document={createElement:stub,createElementNS:stub,getElementById:stub,querySelector:q=>q==='main'?stub():null}
const ctx=vm.createContext({window:{addEventListener:noop},document,console,devicePixelRatio:1,performance,innerWidth:1280,innerHeight:800})
const run=s=>vm.runInContext(s,ctx)
run(read('vendor/three.js'))
let scene,camera
class Capture {
  domElement=stub()
  setPixelRatio(){}
  setSize(){}
  setRenderTarget(){}
  render(root,cam){scene=root;camera=cam;root.updateMatrixWorld(true)}
}
ctx.THREE={...ctx.window.THREE,WebGLRenderer:Capture}
for(const file of ['stock','tour','surfaces','equipment','scene'])run(read('src/'+file+'.js'))
const db=run('Stock.seed()'), host=stub(),world=ctx.createWarehouse(host,db,noop,noop)
const Tour=require('../src/tour.js')
world.target(db.slots[0],false)
world.render(.016,0,0,false)
assert.ok(scene.getObjectByName('FL-02'))
const V=ctx.THREE.Vector3
for(const slot of db.slots){
  world.target(slot,true)
  for(const p of [0,.35,.7,.825,.92,1]){
    world.move(p,false)
    const pos=scene.getObjectByName('货托').getWorldPosition(new V())
    assert.ok([pos.x,pos.y,pos.z].every(Number.isFinite))
    if(p===1){
      assert.ok(Math.abs(pos.x-(-9+'ABCD'.indexOf(slot.zone)*6))<.01)
      assert.ok(Math.abs(pos.y-(.38+(slot.level-1)*1.44))<.01)
      assert.ok(Math.abs(pos.z-(9-slot.col*2))<.01)
    }
  }
}
world.target(db.slots[0],false)
for(const mode of ['总览','漫游','跟随','巡航','答辩']){
  world.setView(mode)
  for(let i=0;i<Tour.count;i++)for(const f of [0,.5,1]){
    world.tourShot(i,f)
    world.render(.016,i*1000,i*1000,false)
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
    assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
    assert.ok(camera.position.y>1.5)
  }
}
assert.equal(Tour.frame(50).index,0)
assert.equal(Tour.frame(39).index,3)
console.log('Three.js PASS · 192 个库位的货叉落点、5 种视角、巡航循环和投影矩阵（无像素渲染）')
