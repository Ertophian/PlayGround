import * as THREE from 'three';

const $=(s)=>document.querySelector(s);
const canvas=$('#game');

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x090b0c);scene.fog=new THREE.FogExp2(0x090b0c,.035);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const feedRenderer=new THREE.WebGLRenderer({canvas:$('#feedCanvas'),antialias:true});feedRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));

const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.05,160);camera.position.set(0,1.7,11);
const clock=new THREE.Clock();let elapsed=0,playing=false,inside=false,phase='menu';
let yaw=0,pitch=0,hitCount=0,fireCooldown=0,flashTime=0,scareCooldown=0,toastTimer=0;
let run=false,doorOpen=false,fireHeld=false,encounterTimer=10,encounterAge=0,moveTimer=0;
let cinematic=null,cinematicTimer=0;

const player=new THREE.Vector3(0,1.7,11);camera.position.copy(player);
const creatureRay=new THREE.Raycaster();const cameras=[];let cameraOpen=false,selectedCamera=0;

function mat(color,rough=.85,metal=0){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal})}
function box(w,h,d,x,y,z,m,group=scene){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;group.add(o);return o}
function cyl(r,h,x,y,z,m,group=scene){const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,12),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;group.add(o);return o}

const world=new THREE.Group();scene.add(world);const menuSet=new THREE.Group();world.add(menuSet);

// Exterior and architectural shell.
box(20,.25,20,0,-.12,0,mat(0x252821));
box(12,.18,9,0,.02,-1,mat(0x1a1d1b));
box(12,4,.35,0,2,-5.45,mat(0x33312b));
box(.35,4,9,6,2,-1,mat(0x302f29));box(.35,4,9,-6,2,-1,mat(0x302f29));
box(12,4,.35,0,2,3.45,mat(0x302f29));
box(12,.25,9,0,4.05,-1,mat(0x24231f));
box(4,3.4,.32,0,2,-5.6,mat(0x292923));
const frontDoor=box(2,.8,0.12,0,1.05,3.55,mat(0x4b4438));frontDoor.geometry.translate(0,-.25,0);
frontDoor.position.set(0,1.3,3.55);
// Keep the door pivot functional.
frontDoor.rotation.y=0;

// Interior walls and room divisions.
box(.25,3.7,5.2,-3.2,1.85,-.7,mat(0x6b675b));box(.25,3.7,5.2,3.2,1.85,-.7,mat(0x6b675b));
box(6.2,3.7,.22,0,1.85,-3.25,mat(0x686558));
box(.18,3.7,3.1,-1.6,1.85,-1.55,mat(0x777163));
box(.18,3.7,3.1,1.6,1.85,-1.55,mat(0x777163));
box(3.4,3.7,.18,-4.8,1.85,-1.55,mat(0x6a675d));box(3.4,3.7,.18,4.8,1.85,-1.55,mat(0x6a675d));
// Frames, furniture, lamps.
for(const x of [-4.8,-2.4,2.4,4.8]){box(.08,2.4,.08,x,1.2,-5.35,mat(0x151515));box(1.4,.08,.08,x,2.38,-5.31,mat(0x151515))}
box(2.7,.45,1.1,-4.4,.28,-2.1,mat(0x3d3830));box(1.7,.55,.75,4.3,.34,-2.7,mat(0x4a4034));
box(1.2,.65,1.6,0,.34,-1.7,mat(0x302f2b));
// Warm, worn domestic details.
box(1.8,.06,.9,-4.8,.06,-3.35,mat(0x4b4438));
box(.12,1.05,.12,-5.55,.55,-3.2,mat(0x302d27));box(.12,1.05,.12,-4.05,.55,-3.2,mat(0x302d27));
box(.75,.09,.35,-4.8,.95,-3.28,mat(0x24231f));
// Frames and notes on the walls.
for(const x of [-5.15,-3.72]){const frame=box(.72,.48,.025,x,2.15,-5.19,mat(x<-4?0x8b795d:0x6c6251));box(.58,.34,.012,x,2.15,-5.16,mat(x<-4?0xaaa38f:0x343737))}
for(const z of [-2.8,-.7,1.7]){const rug=box(1.55,.018,1.05,2.8,.05,z,mat(z<0?0x45413a:0x55483b));rug.receiveShadow=true}
// Kitchen counters and bathroom fixtures.
box(2.5,.78,.72,4.65,.39,-4.75,mat(0x5a5a50));box(2.7,.08,.78,4.65,.82,-4.75,mat(0x77766a));
box(.22,.18,.8,4.8,1.12,-4.75,mat(0x92978d));cyl(.38,.12,5.45,.88,-4.78,mat(0x8b9188));
box(.85,1.15,.55,-5.15,.58,-4.72,mat(0xb4b0a1));box(.68,.08,.45,-5.15,1.18,-4.72,mat(0x77756d));
box(.65,.06,.95,5.1,.04,-1.6,mat(0x726558));
box(.18,.38,.18,-4.8,.29,-3.3,mat(0xa58b57));
box(.035,.22,.035,-4.8,.58,-3.3,mat(0xe2d0a3));
for(const x of [-5,-5.2,5.1]){cyl(.08,1.2,x,.62,-4.2,mat(0x161716));cyl(.25,.08,x,1.25,-4.2,mat(0xc3ad75))}

const hemi=new THREE.HemisphereLight(0xaab0a8,0x171711,1.2);scene.add(hemi);
const moon=new THREE.DirectionalLight(0x8da4a0,1.8);moon.position.set(-5,12,8);moon.castShadow=true;scene.add(moon);
const glow=new THREE.PointLight(0xffe7bd,1.5,9);glow.position.set(.1,1.8,2);scene.add(glow);

// Menu scene is initially visible.
world.visible=true;menuSet.visible=true;

// Exterior details: porch, fence, dead trees, and path.
box(5.2,.16,1.15,0,.04,5.35,mat(0x34342f));
for(let i=0;i<7;i++){box(.18,1.1,.18,-4.9+i*1.63,0.55,6.45,mat(0x463f34));box(1.55,.12,.12,-4.9+i*1.63,1.02,6.45,mat(0x463f34))}
for(const x of [-7.4,-6.8,7.2,8]){const trunk=cyl(.11,2.8,x,1.4,1.8,mat(0x30271e));trunk.rotation.z=(x%2?-.12:.15);const crown=new THREE.Mesh(new THREE.ConeGeometry(.7,2.1,6),mat(0x252d22));crown.position.set(x,3.15,1.8);crown.castShadow=true;scene.add(crown)}
box(.65,.08,11,0,.02,8.7,mat(0x777162));

// Location cards.
const locations=[
 {title:'Ashcombe Residence',tag:'RURAL / DERELICT',desc:'A three-room residence with recurring light anomalies.',code:'01'},
 {title:'Saint Orison Motel',tag:'HIGHWAY / ABANDONED',desc:'Last occupied in 1989. Internal motion detected.',code:'02'},
 {title:'Blackwater Station',tag:'CIVIL / ISOLATED',desc:'A disused terminal beneath the northern line.',code:'03'}
];
const list=$('#locations');locations.forEach((s,i)=>{const card=document.createElement('button');card.className='location-card';card.innerHTML=`<div class="preview"><span class="preview-label">SITE ${s.code}</span><i class="scene-house"></i><i class="scene-door"></i><i class="scene-window"></i><i class="tree"></i></div><div class="card-info"><span>${s.tag}</span><strong class="card-title">${s.title}</strong><p>${s.desc}</p></div><i class="card-arrow">›</i>`;card.onclick=()=>dispatch(i,s);list.appendChild(card)});

function dispatch(i,s){
 playing=false;phase='transition';$('#menu').classList.add('hide');
 const tr=$('#transition');tr.classList.add('active');$('#transitionLine').textContent=`DISPATCHING UNIT / ${s.title.toUpperCase()}`;
 setTimeout(()=>{
  tr.classList.remove('active');$('#hud').classList.remove('hidden');$('#objective').textContent='Enter the residence';$('#missionName').textContent=`SITE / ${s.code}`;
  menuSet.visible=false;inside=false;player.set(0,1.7,11);camera.position.copy(player);yaw=0;pitch=.05;
  cinematic={kind:'arrival',elapsed:0,duration:3.8};cinematicTimer=0;
  playing=true;phase='playing';encounterTimer=8;
 },900);
}

function enterHouse(){if(inside)return;inside=true;player.set(0,1.7,1.9);camera.position.copy(player);yaw=0;pitch=0;cinematic={kind:'entry',elapsed:0,duration:2.8};$('#objective').textContent='Locate and neutralize the presence';showToast('RESIDENCE ENTERED');}

// Anomaly rig.
const anomaly=new THREE.Group();scene.add(anomaly);
const mantle=new THREE.Mesh(new THREE.CapsuleGeometry(.42,1.28,5,10),mat(0x171717,.95));mantle.position.y=1.35;mantle.castShadow=true;anomaly.add(mantle);
const core=new THREE.Mesh(new THREE.SphereGeometry(.18,12,12),new THREE.MeshStandardMaterial({color:0xb9c6b7,emissive:0x6f8b72,emissiveIntensity:.8}));core.position.set(0,1.52,.38);anomaly.add(core);
const limbs=[],motes=[];
for(let i=0;i<4;i++){const l=cyl(.055,.9, i<2?-0.55:0.55, i<2?.7:.7,.0,mat(0x151515),anomaly);l.rotation.z=i<2?-.45:.45;limbs.push(l)}
for(let i=0;i<12;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.025,5,5),mat(0x9ab09e));m.position.set((Math.random()-.5)*1.1,.5+(i%6)*.25,(Math.random()-.5)*.8);anomaly.add(m);motes.push(m)}
anomaly.position.set(0,0,-4);anomaly.visible=false;

const muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(.08,8,8),new THREE.MeshBasicMaterial({color:0xfff1b0}));muzzleFlash.position.set(.05,-.05,-.5);camera.add(muzzleFlash);muzzleFlash.visible=false;scene.add(camera);

// Room names and collision.
function roomNode(room){const map={'CONTROL ROOM':[0,-2],'LIVING ROOM':[-4,-2],'KITCHEN':[4,-2],'HALLWAY':[0,-.5],'BEDROOM':[-4.5,-4.5],'BATHROOM':[4.5,-4.5],'BACK HALL':[0,-4.8]};return map[room]||[0,-1]}
function areaAt(x,z){if(z>2.7)return 'FRONT WALK';if(x<-3.2)return z<-3?'BEDROOM':'LIVING ROOM';if(x>3.2)return z<-3?'BATHROOM':'KITCHEN';if(z<-3.8)return 'BACK HALL';if(x>-1.3&&x<1.3)return 'HALLWAY';return 'CONTROL ROOM'}
function blocked(x,z){if(!inside)return Math.abs(x)>7||z<6.5||z>14;return Math.abs(x)>5.7||z>3.1||z<-5.1||((Math.abs(x)<.4&&z<-3&&z>-3.1))}

// CCTV feeds.
const camData=[['LIVING ROOM','WEST WING / WIDE ANGLE',[-4.3,2,-.8],[0,1.1,-2.8]],['HALLWAY','CENTRAL AXIS / LOW LIGHT',[0,2.7,.8],[0,1,-2]],['KITCHEN','EAST WING / WIDE ANGLE',[4.5,2,-1],[4.2,1,-3]],['BACK HALL','REAR CORRIDOR',[0,2.2,-4.8],[0,1,-2.8]]];
for(let i=0;i<camData.length;i++){const d=camData[i],fc=new THREE.PerspectiveCamera(62,16/9,.05,80);fc.position.set(...d[2]);fc.lookAt(...d[3]);cameras.push({camera:fc,room:d[0],desc:d[1]})}
function setCameras(open){cameraOpen=open;$('#cameraOverlay').classList.toggle('hidden',!open);if(open){selectedCamera=Math.max(0,selectedCamera);updateCameraUI()}}
function updateCameraUI(){const c=cameras[selectedCamera];$('#camNumber').textContent=`CAM 0${selectedCamera+1}`;$('#camRoom').textContent=c.room;$('#camDescription').textContent=c.desc;$('#cameraList').innerHTML=cameras.map((x,i)=>`<button class="${i===selectedCamera?'active':''}" data-cam="${i}">0${i+1}<span>${x.room}</span></button>`).join('');document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>{selectedCamera=+b.dataset.cam;updateCameraUI()})}
$('#cameraButton').onclick=()=>setCameras(!cameraOpen);$('#mobileCam').onclick=()=>setCameras(!cameraOpen);$('#closeCameras').onclick=()=>setCameras(false);$('#returnMenu').onclick=()=>location.reload();addEventListener('keydown',e=>{if(e.code==='ArrowLeft'&&cameraOpen)selectedCamera=(selectedCamera-1+cameras.length)%cameras.length;if(e.code==='ArrowRight'&&cameraOpen)selectedCamera=(selectedCamera+1)%cameras.length});

function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();feedRenderer.setSize($('#feedCanvas').clientWidth||640,$('#feedCanvas').clientHeight||360,false);cameras.forEach(c=>{c.camera.aspect=(innerWidth>700?16/9:1.6);c.camera.updateProjectionMatrix()})}
addEventListener('resize',resize);
function showToast(text){$('#toast').textContent=text;$('#toast').classList.add('show');toastTimer=2.8}
function cue(type){try{const ctx=new(window.AudioContext||window.webkitAudioContext)();const o=ctx.createOscillator(),g=ctx.createGain();o.type=type==='hit'?'square':'sawtooth';o.frequency.value=type==='hit'?150:55;g.gain.setValueAtTime(.025,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.12);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+.13)}catch{}}
function audioOn(){return}

// --- Runtime controls and game loop ---
const keys=new Set();
const isTouch=matchMedia('(pointer: coarse)').matches || innerWidth<=700;

addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='KeyF'&&phase==='playing')setCameras(!cameraOpen);if(e.code==='Escape'&&cameraOpen)setCameras(false);if(e.code==='KeyE')interact()});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&playing&&!cameraOpen){yaw-=e.movementX*.00335;pitch-=e.movementY*.00305;pitch=Math.max(-1.25,Math.min(1.25,pitch))}});
canvas.addEventListener('click',()=>{if(playing&&!cameraOpen&&!isTouch)canvas.requestPointerLock?.();if(playing&&!cameraOpen)audioOn()});
addEventListener('mousedown',e=>{if(e.button===0&&playing&&!cameraOpen){fireHeld=true;audioOn();shoot()}});addEventListener('mouseup',e=>{if(e.button===0)fireHeld=false});

const stick={x:0,y:0,touch:null},stickZone=$('#stickZone'),stickKnob=$('#stick');
if(stickZone){stickZone.addEventListener('pointerdown',e=>{stick.touch=e.pointerId;stickZone.setPointerCapture(e.pointerId);updateStick(e)});stickZone.addEventListener('pointermove',e=>{if(e.pointerId===stick.touch)updateStick(e)});for(const ev of ['pointerup','pointercancel'])stickZone.addEventListener(ev,e=>{if(e.pointerId===stick.touch){stick.touch=null;stick.x=0;stick.y=0;stickKnob.style.transform='translate(0,0)'}})}
function updateStick(e){const r=stickZone.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy,l=Math.hypot(dx,dy),m=r.width*.32;if(l>m){dx*=m/l;dy*=m/l}stick.x=dx/m;stick.y=dy/m;stickKnob.style.transform=`translate(${dx}px,${dy}px)`}
let lookTouch=null,lastLookX=0,lastLookY=0;const lookZone=$('#lookZone');
if(lookZone){
 const beginLook=e=>{if(e.pointerType==='mouse'||cameraOpen||cinematic)return;e.preventDefault();lookTouch=e.pointerId;lastLookX=e.clientX;lastLookY=e.clientY;lookZone.setPointerCapture?.(e.pointerId);lookZone.classList.add('active')};
 const moveLook=e=>{if(e.pointerId!==lookTouch)return;e.preventDefault();const dx=e.clientX-lastLookX,dy=e.clientY-lastLookY;const portrait=innerHeight>innerWidth;yaw-=dx*(portrait?.0072:.0062);pitch-=dy*(portrait?.0062:.0052);pitch=Math.max(-1.25,Math.min(1.25,pitch));lastLookX=e.clientX;lastLookY=e.clientY};
 const endLook=e=>{if(e.pointerId!==lookTouch)return;lookTouch=null;lookZone.classList.remove('active')};
 lookZone.addEventListener('pointerdown',beginLook,{passive:false});lookZone.addEventListener('pointermove',moveLook,{passive:false});for(const ev of ['pointerup','pointercancel','lostpointercapture'])lookZone.addEventListener(ev,endLook);
 addEventListener('blur',()=>{lookTouch=null;lookZone.classList.remove('active')});document.addEventListener('visibilitychange',()=>{if(document.hidden){lookTouch=null;lookZone.classList.remove('active')}});
}
$('#mobileFire')?.addEventListener('pointerdown',e=>{e.preventDefault();if(playing&&!cameraOpen){audioOn();shoot()}});

function interact(){if(!playing)return;if(!inside){const dist=Math.hypot(player.x,player.z-8.1);if(dist<3.2||Math.hypot(player.x,player.z-3.55)<2.4){doorOpen=true;enterHouse()}else showToast('MOVE CLOSER TO THE FRONT DOOR')}}
function shoot(){if(!playing||cameraOpen||phase!=='playing'||fireCooldown>0)return;fireCooldown=.48;flashTime=.09;glow.intensity=5;muzzleFlash.visible=true;cue('shot');creatureRay.setFromCamera(new THREE.Vector2(0,0),camera);creatureRay.far=18;if(anomaly.visible){const hits=creatureRay.intersectObject(anomaly,true);if(hits.length){hitCount=Math.min(5,hitCount+1);$('#hitCount').textContent=String(hitCount).padStart(2,'0');cue('hit');anomaly.position.y=.18;anomaly.rotation.y+=.7;showToast(hitCount===5?'THE PRESENCE IS COLLAPSING':'DIRECT IMPACT CONFIRMED');if(hitCount>=5)completeMission()}}}
function completeMission(){if(phase==='complete')return;phase='complete';playing=false;anomaly.visible=false;cue('sting');$('#objective').textContent='Presence destroyed';setTimeout(()=>{$('#hud').classList.add('hidden');$('#endScreen').classList.remove('hidden')},1300)}

let anomalyTarget=new THREE.Vector3(...roomNode('HALLWAY'),0),anomalyMode='hidden';
function chooseAnomalyTarget(){const rooms=['CONTROL ROOM','LIVING ROOM','KITCHEN','HALLWAY','BEDROOM','BATHROOM','BACK HALL'];let room=rooms[Math.floor(Math.random()*rooms.length)];if(player&&Math.random()<.45)room=areaAt(player.x,player.z);const p=roomNode(room);anomalyTarget.set(p[0]+(Math.random()-.5)*1.3,0,p[1]+(Math.random()-.5)*1.1);anomalyMode=Math.random()<.55?'stalk':'search';moveTimer=5+Math.random()*5}
function updateAnomaly(dt){if(!inside||phase!=='playing')return;encounterTimer-=dt;if(encounterTimer<=0&&!anomaly.visible){chooseAnomalyTarget();anomaly.visible=true;anomaly.position.set(anomalyTarget.x+(Math.random()-.5)*3,0,anomalyTarget.z+(Math.random()-.5)*3);encounterTimer=18+Math.random()*14;cue('sting');showToast('UNIDENTIFIED MOVEMENT DETECTED')}if(!anomaly.visible)return;encounterAge+=dt;moveTimer-=dt;if(moveTimer<=0)chooseAnomalyTarget();const dx=anomalyTarget.x-anomaly.position.x,dz=anomalyTarget.z-anomaly.position.z,dist=Math.hypot(dx,dz);if(dist>.2){const speed=(anomalyMode==='stalk'?1.05:.62)*dt;anomaly.position.x+=dx/dist*speed;anomaly.position.z+=dz/dist*speed}else anomaly.rotation.y+=dt*.5;const faceDir=Math.atan2(player.x-anomaly.position.x,player.z-anomaly.position.z);anomaly.rotation.y+=(faceDir-anomaly.rotation.y)*Math.min(1,dt*2);limbs.forEach((l,i)=>{l.rotation.z=.18*Math.sin(elapsed*2.1+i*1.7);l.rotation.x=.25*Math.cos(elapsed*1.8+i)});motes.forEach((m,i)=>m.position.y=.4+(i%9)*.31+Math.sin(elapsed*1.3+i)*.08);mantle.rotation.y=Math.sin(elapsed*.7)*.04;anomaly.position.y=.05+Math.sin(elapsed*1.6)*.035;if(anomaly.position.distanceTo(player)<2.15&&scareCooldown<=0){scareCooldown=9;cue('sting');showToast('IT FOUND YOU—BREAK LINE OF SIGHT')}}

function updateMovement(dt){if(!playing||cameraOpen)return;let mx=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+stick.x,mz=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0)-stick.y;const len=Math.hypot(mx,mz);if(len>1){mx/=len;mz/=len}const moving=len>.08;run=keys.has('ShiftLeft')||keys.has('ShiftRight');const speed=(run?4.2:2.65)*dt,forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));const dx=(right.x*mx+forward.x*mz)*speed,dz=(right.z*mx+forward.z*mz)*speed,nx=player.x+dx,nz=player.z+dz;if(!blocked(nx,player.z))player.x=nx;if(!blocked(player.x,nz))player.z=nz;camera.position.copy(player);camera.position.y=player.y+(moving?Math.abs(Math.sin(elapsed*(run?11:7)))*.035:Math.sin(elapsed*1.4)*.008);camera.rotation.set(pitch,yaw,moving?Math.sin(elapsed*(run?8:5))*0.012:0)}
function updateCinematic(dt){
 if(!cinematic)return;
 cinematic.elapsed+=dt;const t=Math.min(1,cinematic.elapsed/cinematic.duration),ease=t*t*(3-2*t);
 if(cinematic.kind==='arrival'){
  camera.position.set(THREE.MathUtils.lerp(-5.8,player.x,ease),THREE.MathUtils.lerp(2.8,player.y,ease)+Math.sin(t*Math.PI)*.32,THREE.MathUtils.lerp(7.2,player.z,ease));
  yaw=THREE.MathUtils.lerp(.48,0,ease);pitch=THREE.MathUtils.lerp(-.16,.05,ease);
 }else if(cinematic.kind==='entry'){
  camera.position.set(THREE.MathUtils.lerp(0,player.x,ease),THREE.MathUtils.lerp(2.05,player.y,ease)+Math.sin(t*Math.PI)*.18,THREE.MathUtils.lerp(2.8,player.z,ease));
  yaw=THREE.MathUtils.lerp(.18,0,ease);pitch=THREE.MathUtils.lerp(-.08,0,ease);
 }
 camera.rotation.set(pitch,yaw,Math.sin(t*Math.PI*2)*.018*(1-t));
 if(t>=1)cinematic=null;
}

function updatePrompt(){if(!playing||cameraOpen)return;const text=!inside&&Math.hypot(player.x,player.z-3.55)<2.4?'E  OPEN FRONT DOOR':'';$('#prompt').textContent=text;$('#prompt').classList.toggle('show',!!text)}
function renderCCTV(){if(!cameraOpen)return;const c=cameras[selectedCamera];feedRenderer.render(scene,c.camera);const now=new Date();$('#cctvTime').textContent=now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'});updateCameraUI()}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);elapsed+=dt;updateCinematic(dt);updateMovement(dt);updateAnomaly(dt);updatePrompt();if(fireHeld&&flashTime<=0&&phase==='playing')shoot();fireCooldown=Math.max(0,fireCooldown-dt);flashTime=Math.max(0,flashTime-dt);scareCooldown=Math.max(0,scareCooldown-dt);if(flashTime<=0){muzzleFlash.visible=false;glow.intensity=0}core.material.emissiveIntensity=.8+Math.sin(elapsed*4)*.25;if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('#toast').classList.remove('show')}if(inside)$('#roomName').textContent=areaAt(player.x,player.z);if(cameraOpen)renderCCTV();else renderer.render(scene,camera)}

resize();animate();