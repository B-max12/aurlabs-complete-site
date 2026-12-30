import * as THREE from 'three';
import type {AuriMood} from '@/lib/auri-guides';

/** Generates a soft procedural knit texture so Auri's winter cap and scarf look woven, not plastic. */
function createKnitTexture(baseHex:string,ribHex:string){
 const c=document.createElement('canvas');c.width=64;c.height=64;
 const ctx=c.getContext('2d');
 if(ctx){
  ctx.fillStyle=baseHex;ctx.fillRect(0,0,64,64);
  ctx.strokeStyle=ribHex;ctx.lineWidth=2;
  for(let x=4;x<64;x+=8){
   ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,64);ctx.stroke();
   for(let y=0;y<64;y+=8){
    ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x,y+4);ctx.lineTo(x+3,y);ctx.stroke();
   }
  }
 }
 const tex=new THREE.CanvasTexture(c);
 tex.wrapS=THREE.RepeatWrapping;tex.wrapT=THREE.RepeatWrapping;
 tex.repeat.set(3,2);tex.colorSpace=THREE.SRGBColorSpace;
 return tex;
}

/** Luxury Pearl (#EDE8E4) & Brushed Bronze (#8D6613) procedural 3D companion dressed for winter. */
export function mountAuri(canvas:HTMLCanvasElement,options:{motion:()=>boolean;mood:()=>AuriMood}){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));renderer.setSize(88,105,false);renderer.setClearColor(0,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1.62,1.62,2.04,-1.76,.1,20);
 camera.position.set(0,.14,6);camera.lookAt(0,.14,0);
 // Warm Pearl sky light + rich Bronze ground bounce + champagne-gold rim lighting
 scene.add(new THREE.HemisphereLight(0xfffaf2,0x6b4d0e,3.1));
 const key=new THREE.DirectionalLight(0xffffff,3.8);key.position.set(-3,5,4);scene.add(key);
 const rim=new THREE.DirectionalLight(0xf3cf82,2.7);rim.position.set(3,1.5,-2);scene.add(rim);

 const crimsonTex=createKnitTexture('#b92630','#8d1922');
 const creamTex=createKnitTexture('#fbf6ef','#e2d7c8');
 const goldTex=createKnitTexture('#dfb043','#b58319');

 const pearl=new THREE.MeshStandardMaterial({color:0xede8e4,metalness:.2,roughness:.22});
 const bronze=new THREE.MeshStandardMaterial({color:0x8d6613,metalness:.62,roughness:.26});
 const burnished=new THREE.MeshStandardMaterial({color:0xc89628,metalness:.74,roughness:.22});
 const visor=new THREE.MeshStandardMaterial({color:0x191306,metalness:.36,roughness:.12});
 const eye=new THREE.MeshStandardMaterial({color:0xfbe3a4,emissive:0xd49b27,emissiveIntensity:1.35,roughness:.32});
 const woolCrimson=new THREE.MeshStandardMaterial({map:crimsonTex,color:0xffffff,metalness:.03,roughness:.88});
 const woolCream=new THREE.MeshStandardMaterial({map:creamTex,color:0xffffff,metalness:.02,roughness:.92});
 const woolGold=new THREE.MeshStandardMaterial({map:goldTex,color:0xffffff,metalness:.08,roughness:.78});

 const model=new THREE.Group();scene.add(model);model.rotation.y=-.14;
 const sphere=new THREE.SphereGeometry(1,28,20);
 const domeGeo=new THREE.SphereGeometry(1,28,18,0,Math.PI*2,0,Math.PI*.56);
 const cuffGeo=new THREE.TorusGeometry(.95,.145,16,36);
 const capStripeGeo=new THREE.TorusGeometry(.91,.062,12,32);
 const scarfLoopGeo=new THREE.TorusGeometry(.60,.175,16,36);
 const scarfAccentGeo=new THREE.TorusGeometry(.61,.052,12,32);
 const tailGeo=new THREE.BoxGeometry(1,1,1);
 const fringeGeo=new THREE.CylinderGeometry(.022,.028,.12,8);

 const part=(material:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,parent:THREE.Object3D=model)=>{
  const mesh=new THREE.Mesh(sphere,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
 };

 // Pearlescent head & obsidian-bronze glass visor
 part(pearl,0,.48,0,1,.73,.57);part(visor,0,.45,.48,.78,.39,.22);
 // Luminous champagne-gold eyes & smile
 const eyes=[part(eye,-.29,.48,.69,.092,.145,.035),part(eye,.29,.48,.69,.092,.145,.035)];
 part(eye,0,.23,.7,.11,.024,.02);
 // Brushed bronze ear pods with pearl outer caps
 part(bronze,-1.0,.44,0,.13,.30,.26);part(bronze,1.0,.44,0,.13,.30,.26);
 part(burnished,-1.08,.44,0,.05,.18,.18);part(burnished,1.08,.44,0,.05,.18,.18);

 // Cozy knitted winter beanie cap perched snugly above the visor
 const capGroup=new THREE.Group();
 capGroup.position.set(0,.81,-.02);
 capGroup.rotation.set(-.09,0,.11);
 model.add(capGroup);

 const beanieDome=new THREE.Mesh(domeGeo,woolCrimson);
 beanieDome.scale.set(.96,.78,.66);
 beanieDome.position.set(0,.02,0);
 capGroup.add(beanieDome);

 const capStripe=new THREE.Mesh(capStripeGeo,woolGold);
 capStripe.rotation.x=Math.PI/2;
 capStripe.scale.set(1,.69,1);
 capStripe.position.set(0,.19,.01);
 capGroup.add(capStripe);

 const capCuff=new THREE.Mesh(cuffGeo,woolCream);
 capCuff.rotation.x=Math.PI/2;
 capCuff.scale.set(1.01,.70,1.06);
 capCuff.position.set(0,.04,.02);
 capGroup.add(capCuff);

 // Fluffy winter pom-pom on top of the beanie
 const pomGroup=new THREE.Group();
 pomGroup.position.set(.02,.83,0);
 capGroup.add(pomGroup);
 part(woolCream,0,0,0,.21,.20,.21,pomGroup);
 const puffs:readonly [number,number,number][]=[
  [.14,.05,.04],[-.14,.04,.05],[.03,.14,.04],[-.04,.12,-.07],[.08,-.05,.12],[-.09,-.04,.11]
 ];
 for(const [px,py,pz] of puffs){part(woolCream,px,py,pz,.115,.115,.115,pomGroup);}

 // Cozy wrapped winter scarf around Auri's neck
 const scarfGroup=new THREE.Group();
 scarfGroup.position.set(0,-.14,.02);
 model.add(scarfGroup);

 const scarfCollar=new THREE.Mesh(scarfLoopGeo,woolCrimson);
 scarfCollar.rotation.x=Math.PI/2;
 scarfCollar.scale.set(1.10,.86,1.04);
 scarfGroup.add(scarfCollar);

 const scarfBand=new THREE.Mesh(scarfAccentGeo,woolGold);
 scarfBand.rotation.set(Math.PI/2+.10,0,0);
 scarfBand.scale.set(1.12,.87,1);
 scarfBand.position.set(0,-.06,.04);
 scarfGroup.add(scarfBand);

 // Snug front scarf knot
 part(woolCrimson,.28,-.06,.50,.20,.16,.16,scarfGroup);
 part(woolGold,.29,-.06,.55,.11,.055,.11,scarfGroup);

 // Swaying fringed scarf tails hanging over Auri's chest
 const scarfTailGroup=new THREE.Group();
 scarfTailGroup.position.set(.30,-.10,.50);
 scarfGroup.add(scarfTailGroup);

 const mainTail=new THREE.Mesh(tailGeo,woolCrimson);
 mainTail.scale.set(.23,.48,.075);
 mainTail.position.set(.07,-.24,.02);
 mainTail.rotation.z=.12;
 scarfTailGroup.add(mainTail);

 const mainTailStripe=new THREE.Mesh(tailGeo,woolGold);
 mainTailStripe.scale.set(.24,.065,.082);
 mainTailStripe.position.set(.09,-.38,.025);
 mainTailStripe.rotation.z=.12;
 scarfTailGroup.add(mainTailStripe);

 for(const fx of [-.065,0,.065]){
  const tassel=new THREE.Mesh(fringeGeo,woolCream);
  tassel.position.set(.10+fx,-.51,.02);
  tassel.rotation.z=.12;
  scarfTailGroup.add(tassel);
 }

 const innerTail=new THREE.Mesh(tailGeo,woolCrimson);
 innerTail.scale.set(.16,.32,.065);
 innerTail.position.set(-.09,-.16,0);
 innerTail.rotation.z=-.18;
 scarfTailGroup.add(innerTail);

 const innerStripe=new THREE.Mesh(tailGeo,woolCream);
 innerStripe.scale.set(.168,.05,.072);
 innerStripe.position.set(-.11,-.26,.004);
 innerStripe.rotation.z=-.18;
 scarfTailGroup.add(innerStripe);

 // Metallic bronze torso with pearl chest core
 part(bronze,0,-.54,0,.67,.46,.47);part(pearl,0,-.49,.45,.19,.15,.04);part(burnished,0,-.49,.48,.08,.08,.02);
 // Pearl hands & feet
 part(pearl,-.87,-.49,.03,.16,.30,.20);const hand=part(pearl,.88,-.47,.02,.16,.30,.20);hand.rotation.z=-.4;
 part(pearl,-.30,-.96,.02,.23,.13,.29);part(pearl,.30,-.96,.02,.23,.13,.29);

 let disposed=false,last=0,visible=true,lastMood='',lastMotion:boolean|undefined;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const draw=(t:number)=>{
  if(disposed||!visible||document.hidden||t-last<32)return;
  last=t;
  const animate=options.motion()&&!reduced.matches,mood=options.mood();
  if(!animate&&lastMood===mood&&lastMotion===false)return;
  lastMood=mood;lastMotion=animate;
  model.position.y=animate?Math.sin(t*.0018)*.065:0;
  model.rotation.y=animate?-.14+Math.sin(t*.0008)*.09:-.14;
  model.rotation.z=mood==='error'?-.07:0;
  hand.rotation.z=animate&&mood==='explaining'?-.55-Math.sin(t*.004)*.35:-.4;
  pomGroup.position.y=.83+(animate?Math.sin(t*.0018-.7)*.022:0);
  scarfTailGroup.rotation.z=animate?Math.sin(t*.0023)*.07:0;
  const blink=animate&&t%4800>4600?.16:1;
  eyes.forEach(e=>e.scale.y=(mood==='success'?.085:.145)*blink);
  eye.color.setHex(mood==='success'?0x6ee7b7:mood==='error'?0xfda4af:0xfbe3a4);
  eye.emissive.setHex(mood==='success'?0x10b981:mood==='error'?0xf43f5e:0xd49b27);
  renderer.render(scene,camera);
 };
 const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true});observer.observe(canvas);
 renderer.setAnimationLoop(draw);draw(100);
 const lost=(event:Event)=>{event.preventDefault();canvas.style.opacity='0';canvas.parentElement?.classList.remove('webgl-ready')};
 canvas.addEventListener('webglcontextlost',lost);
 return ()=>{
  disposed=true;observer.disconnect();canvas.removeEventListener('webglcontextlost',lost);
  renderer.setAnimationLoop(null);
  [sphere,domeGeo,cuffGeo,capStripeGeo,scarfLoopGeo,scarfAccentGeo,tailGeo,fringeGeo].forEach(g=>g.dispose());
  [pearl,bronze,burnished,visor,eye,woolCrimson,woolCream,woolGold].forEach(m=>m.dispose());
  [crimsonTex,creamTex,goldTex].forEach(tex=>tex.dispose());
  renderer.dispose();renderer.forceContextLoss();
 };
}
