(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('map');
  const mctx = mapCanvas.getContext('2d');
  const W = canvas.width, H = canvas.height, FOV = Math.PI / 3;
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2;
  const world = Array.from({length: 16}, () => Array(20).fill(1));
  const room = (x1,y1,x2,y2) => { for(let y=y1;y<=y2;y++) for(let x=x1;x<=x2;x++) world[y][x]=0; };
  room(1,5,5,9); room(6,6,16,8); room(9,2,13,5); room(11,5,11,6); room(8,9,13,12); room(10,8,10,9); room(16,5,18,9);
  // Messy FNaF 2-inspired layout: a tight office, long halls, dining room,
  // parts room, prize corner, side storage and a collapsed show-stage wing.
  room(2,1,5,4); room(6,2,8,5); room(14,2,17,4); room(16,10,18,13); room(1,11,7,14);
  room(8,13,13,14);
  // Seal the northwest kitchen, but leave a worn doorway and storage alcove.
  for(let y=2;y<=4;y++) for(let x=2;x<=5;x++) world[y][x]=1;
  for(let x=2;x<=5;x++) world[1][x]=1;
  room(3,3,4,4); world[5][4]=0;
  // Open/partial walls create a cramped, improvised service network.
  world[7][6]=0; world[8][6]=0; world[9][6]=0;
  world[5][14]=0; world[5][15]=0; world[6][17]=0;
  world[10][14]=0; world[10][15]=0; world[11][14]=0;
  world[12][15]=0; world[13][15]=0;
  for(let y=11;y<=13;y++) for(let x=15;x<=18;x++) world[y][x]=1;
  room(16,11,17,12); world[10][17]=0;
  const isWall=(x,y)=>!world[Math.floor(y)] || world[Math.floor(y)][Math.floor(x)]!==0;
  const office={x1:1,y1:5,x2:5,y2:9};
  const isOffice=(x,y)=>x>=office.x1&&x<office.x2+1&&y>=office.y1&&y<office.y2+1;
  const player={x:3.5,y:7.5,angle:0,health:100,battery:100,ammo:18,reserve:200, crouch:false, flashlight:true};
  const spawnPoints=[{x:17.2,y:7.5},{x:12,y:3.2},{x:11.5,y:11.2},{x:8.5,y:6.5}];
  const patrolPoints=[{x:17,y:7},{x:14,y:7},{x:12,y:3},{x:9,y:6},{x:10,y:11},{x:7,y:7},{x:6,y:7},{x:12,y:10},{x:17,y:8}];

  // Diner furnishings are independent of the wall grid. Tables and chairs stay readable
  // at distance and block movement just enough to create room-scale obstacles.
  const scenery=[
    {kind:'table',x:7.3,y:6.8,r:.38},{kind:'chair',x:7.85,y:6.35,r:.18,rot:.15},
    {kind:'table',x:8.8,y:8.4,r:.38},{kind:'chair',x:9.35,y:8.65,r:.18,rot:2.8},
    {kind:'table',x:12.8,y:6.9,r:.38},{kind:'chair',x:13.35,y:6.55,r:.18,rot:.05},
    {kind:'table',x:14.7,y:7.9,r:.38},{kind:'chair',x:15.3,y:7.55,r:.18,rot:-.8},
    {kind:'table',x:10.3,y:10.4,r:.38},{kind:'chair',x:9.75,y:10.7,r:.18,rot:2.4},
    {kind:'table',x:5.8,y:7.9,r:.36},{kind:'chair',x:6.15,y:8.45,r:.18,rot:1.9},
    {kind:'table',x:9.1,y:11.65,r:.38},{kind:'chair',x:8.65,y:11.15,r:.18,rot:-1.2},
    {kind:'table',x:12.2,y:11.25,r:.38},{kind:'chair',x:12.9,y:11.65,r:.18,rot:.7},
    {kind:'chair',x:11.2,y:10.05,r:.18,rot:1.6},{kind:'chair',x:13.1,y:9.8,r:.18,rot:-.5},
    {kind:'stage',x:11.1,y:3.15,r:.62},{kind:'stageCurtain',x:10.55,y:2.75,r:.48},
    {kind:'stageCurtain',x:12.05,y:2.75,r:.48},{kind:'speaker',x:9.55,y:3.15,r:.22},
    {kind:'speaker',x:13.05,y:3.15,r:.22},
    {kind:'crate',x:6.55,y:3.15,r:.3,rot:.18},{kind:'crate',x:7.2,y:4.25,r:.28,rot:-.25},
    {kind:'debris',x:8.25,y:10.1,r:.24,rot:.4},{kind:'debris',x:14.15,y:6.1,r:.24,rot:-.2},
    {kind:'arcade',x:17.2,y:6.1,r:.32,rot:Math.PI},{kind:'crate',x:16.55,y:12.3,r:.3,rot:.3}
  ];
  const isScenerySolid=(x,y)=>scenery.some(s=>s.kind!=='stageCurtain'&&Math.hypot(x-s.x,y-s.y)<(s.r||.25));
  let enemies=[], gameOn=false, ended=false, paused=false, elapsed=0, last=performance.now(), fireAt=0, spawnAt=12, enemySerial=0, flash=0, shotKick=0, kills=0, soundOn=true, footTimer=0, hitAt=0, toastAt=0, audioCtx=null, reloading=false, reloadTimer=null, musicNodes=[], musicGain=null, musicTimer=null, musicStep=0;
  const keys={};
  const notice=(text,sub='')=>{ $('notice').innerHTML=`${text} <span>${sub}</span>`; $('notice').classList.add('show'); toastAt=performance.now()+2200; };
  function getAudio(){audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();return audioCtx;}
  function beep(freq=130,dur=.08,type='square',vol=.035){if(!soundOn)return;try{const ac=getAudio(),o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+dur);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+dur);}catch(e){}}
  function playMusicNote(){if(!soundOn||!musicGain||!audioCtx)return;const notes=[110,146.83,164.81,123.47,98,130.81],freq=notes[musicStep++%notes.length],o=audioCtx.createOscillator(),g=audioCtx.createGain(),now=audioCtx.currentTime;o.type='sine';o.frequency.setValueAtTime(freq,now);g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.045,now+1.1);g.gain.exponentialRampToValueAtTime(.0001,now+4.4);o.connect(g);g.connect(musicGain);o.start(now);o.stop(now+4.5);}
  function startMusic(){if(!soundOn)return;try{const ac=getAudio();if(!musicGain){musicGain=ac.createGain();musicGain.gain.value=.0001;musicGain.connect(ac.destination);for(const [freq,vol] of [[55,.045],[82.41,.023]]){const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=freq;g.gain.value=vol;o.connect(g);g.connect(musicGain);o.start();musicNodes.push(o,g);}}musicGain.gain.cancelScheduledValues(ac.currentTime);musicGain.gain.setTargetAtTime(.72,ac.currentTime,.7);if(musicTimer===null){playMusicNote();musicTimer=setInterval(playMusicNote,3600);}}catch(e){}}
  function stopMusic(){if(musicTimer!==null){clearInterval(musicTimer);musicTimer=null;}if(musicGain&&audioCtx){musicGain.gain.cancelScheduledValues(audioCtx.currentTime);musicGain.gain.setTargetAtTime(.0001,audioCtx.currentTime,.12);}}
  function spawnEnemy(initial=false){
    const choices=spawnPoints.filter(p=>Math.hypot(p.x-player.x,p.y-player.y)>6 && !enemies.some(e=>Math.hypot(p.x-e.x,p.y-e.y)<2));
    const p=initial?choices.sort((a,b)=>Math.hypot(b.x-player.x,b.y-player.y)-Math.hypot(a.x-player.x,a.y-player.y))[0]:choices[Math.floor(Math.random()*choices.length)]||spawnPoints[0];
    const kinds=['rabbit','bear','jester'];
    const kind=kinds[enemySerial%kinds.length];
    enemySerial++;
    enemies.push({x:p.x,y:p.y,kind,speed:.38+Math.random()*.12,next:0,attack:0,stun:0,patrol:Math.floor(Math.random()*patrolPoints.length),lastOffice:0,guarded:0,hp:1});
    if(gameOn) notice('MOTION DETECTED','— CHECK YOUR SIX');
  }
  function startGame(){
    if(reloadTimer!==null)clearTimeout(reloadTimer);reloadTimer=null;reloading=false;
    player.x=3.5;player.y=7.5;player.angle=0;player.health=100;player.battery=100;player.ammo=18;player.reserve=200;player.flashlight=true;player.crouch=false;
    enemies=[]; elapsed=0;kills=0;spawnAt=10;gameOn=true;ended=false;paused=false;flash=0; $('overlay').classList.add('hidden');$('briefing').classList.remove('hidden');$('endCard').classList.add('hidden'); $('footStatus').textContent='MOTION TRACKING ACTIVE';
    startMusic();spawnEnemy(); notice('NIGHT SHIFT STARTED','— KEEP YOUR EYES OPEN');last=performance.now();
  }
  function finish(win){ gameOn=false;ended=true;paused=false;stopMusic(); $('overlay').classList.remove('hidden');$('briefing').classList.add('hidden');$('endCard').classList.remove('hidden'); $('endTitle').textContent=win?'SHIFT COMPLETE':'SIGNAL LOST';$('endTitle').style.color=win?'#dfaa57':'#ed6b5b';$('endText').textContent=win?'6:00 AM. The doors are open. You made it through the night.':'Your shift ended before sunrise. The building goes quiet again… for now.';$('resultStats').innerHTML=`<div><small>ANIMATRONICS STOPPED</small>${kills}</div><div><small>ROUNDS LEFT</small>${player.ammo+player.reserve}</div><div><small>VITALS</small>${Math.ceil(player.health)}%</div>`;beep(win?520:70,.5,'sawtooth',.045); }
  function reload(){
    if(!gameOn||paused||reloading||player.ammo===18||player.reserve<=0)return;
    reloading=true;
    $('weaponMode').textContent='RELOADING · 1.5s';
    beep(260,.07,'triangle');
    reloadTimer=setTimeout(()=>{
      const needed=18-player.ammo,loaded=Math.min(needed,player.reserve);
      player.ammo+=loaded;player.reserve-=loaded;reloading=false;reloadTimer=null;
      if(gameOn)$('weaponMode').textContent=player.ammo===0?'EMPTY · PRESS R':'SEMI-AUTO · READY';
      beep(520,.07,'triangle',.025);
    },1500);
  }
  function shoot(){if(!gameOn||paused||reloading||performance.now()<fireAt)return;fireAt=performance.now()+150;if(player.ammo<=0){beep(90,.03,'square',.02);notice('MAGAZINE EMPTY','— PRESS R TO RELOAD');return;}player.ammo--;shotKick=1;flash=.11;beep(105,.09,'sawtooth',.055);beep(430,.04,'triangle',.022);
    let target=null,best=.14;
    for(const e of enemies){const dx=e.x-player.x,dy=e.y-player.y,d=Math.hypot(dx,dy);let da=Math.atan2(dy,dx)-player.angle;while(da>Math.PI)da-=TAU;while(da<-Math.PI)da+=TAU;if(d<9&&Math.abs(da)<best&&clearShot(player.x,player.y,e.x,e.y)){best=Math.abs(da);target=e;}}
    if(target){target.stun=1.35;target.hp=(target.hp||1)-1;if(target.hp<=0){enemies.splice(enemies.indexOf(target),1);kills++;notice('THREAT NEUTRALIZED',`— ${kills} STOPPED`);beep(190,.16,'triangle',.04);}else notice('HIT CONFIRMED','— KEEP MOVING');}
    else if(enemies.length) notice('SHOT MISSED','— AIM FOR THE EYES');
  }
  function clearShot(x1,y1,x2,y2){let d=Math.hypot(x2-x1,y2-y1),steps=Math.ceil(d*12);for(let i=1;i<steps;i++){let t=i/steps;if(isWall(x1+(x2-x1)*t,y1+(y2-y1)*t))return false;}return true;}
  function movePlayer(dt){
    let f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),s=(keys.d?1:0)-(keys.a?1:0);
    if(keys.arrowleft||keys.q)player.angle-=1.9*dt;if(keys.arrowright||keys.e)player.angle+=1.9*dt;
    if(!f&&!s)return;
    const mag=Math.hypot(f,s);f/=mag;s/=mag;
    const crouch=keys.control||keys.c;player.crouch=crouch;
    const run=(keys.shift&&!crouch)?1.8:1;const speed=(crouch?1.35:2.25)*run;
    const dx=(Math.cos(player.angle)*f-Math.sin(player.angle)*s)*speed*dt,dy=(Math.sin(player.angle)*f+Math.cos(player.angle)*s)*speed*dt;
    const radius=.20;
    const nextX=player.x+dx+Math.sign(dx)*radius,nextY=player.y+dy+Math.sign(dy)*radius;
    if(!isWall(nextX,player.y)&&!isScenerySolid(nextX,player.y))player.x+=dx;
    if(!isWall(player.x,nextY)&&!isScenerySolid(player.x,nextY))player.y+=dy;
    footTimer+=dt*(run>1?1.7:1);if(footTimer>=(crouch?1.1:.48)){footTimer=0;if(!crouch)beep(run>1?48:38,.025,'sine',run>1?.018:.007);}
  }
  function moveEnemies(now,dt){
    for(const e of enemies){
      if(e.stun>0){e.stun-=dt;continue;}
      const d=Math.hypot(player.x-e.x,player.y-e.y),inOffice=isOffice(player.x,player.y);

      // The office is a protected boundary: monsters cannot enter or damage the player inside it.
      if(isOffice(e.x,e.y)){
        if(!inOffice){
          e.guarded=0;
          e.patrol=(e.patrol+1+Math.floor(Math.random()*2))%patrolPoints.length;
        } else {
          const gate={x:6,y:7};
          if(now>e.next){e.next=now+900;const path=nextStep(e.x,e.y,gate.x,gate.y);if(path){const dx=path.x+.5-e.x,dy=path.y+.5-e.y,pd=Math.hypot(dx,dy);if(pd>.05){e.x+=dx/pd*.10;e.y+=dy/pd*.10;}}}
          continue;
        }
      }

      if(d<1.02){if(now>e.attack&&(!inOffice)){e.attack=now+1250;player.health=Math.max(0,player.health-(player.crouch?7:13));hitAt=now;beep(52,.24,'sawtooth',.07);$('damageFlash').style.opacity='.6';setTimeout(()=>$('damageFlash').style.opacity='0',130);notice('CONTACT!','— CREATE DISTANCE');}continue;}
      const seen=d<5&&clearShot(e.x,e.y,player.x,player.y);
      if(seen&&!inOffice){e.guarded=now+2200;e.patrol=-1;}
      const target=seen||e.guarded>now?{x:player.x,y:player.y}:patrolPoints[e.patrol]||patrolPoints[0];
      if(now>e.next){e.next=now+(player.crouch?1.35:.78);const path=nextStep(e.x,e.y,target.x,target.y);if(path){let dx=path.x+.5-e.x,dy=path.y+.5-e.y,pd=Math.hypot(dx,dy);if(pd>.05){e.x+=dx/pd*.12;e.y+=dy/pd*.12;}}}
      if(seen||e.guarded>now){const hear=keys.shift&&!player.crouch?1.25:1,step=Math.min(e.speed*hear*dt,.018),dd=Math.max(.01,Math.hypot(player.x-e.x,player.y-e.y));if(inOffice&&d<2.2){e.guarded=0;e.patrol=(e.patrol+1)%patrolPoints.length;continue;}let dx=(player.x-e.x)/dd*step,dy=(player.y-e.y)/dd*step;if(!isWall(e.x+dx,e.y)&&!isOffice(e.x+dx,e.y)&&!isScenerySolid(e.x+dx,e.y))e.x+=dx;if(!isWall(e.x,e.y+dy)&&!isOffice(e.x,e.y+dy)&&!isScenerySolid(e.x,e.y+dy))e.y+=dy;}else if(Math.hypot(e.x-target.x,e.y-target.y)<.8){e.patrol=(e.patrol+1+Math.floor(Math.random()*2))%patrolPoints.length;e.next=now+1500;}
    }
  }
  function nextStep(sx,sy,tx,ty){
    const start={x:Math.floor(sx),y:Math.floor(sy)},goal={x:Math.floor(tx),y:Math.floor(ty)};if(start.x===goal.x&&start.y===goal.y)return null;
    const q=[start],came=new Map([[`${start.x},${start.y}`,null]]);let found=false;
    for(let i=0;i<q.length&&i<400;i++){const p=q[i];if(p.x===goal.x&&p.y===goal.y){found=true;break;}for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=p.x+dx,y=p.y+dy,k=`${x},${y}`;if(!isWall(x+.5,y+.5)&&!came.has(k)){came.set(k,`${p.x},${p.y}`);q.push({x,y});}}}
    if(!found)return null;let cur=`${goal.x},${goal.y}`,prev=came.get(cur);while(prev&&prev!==`${start.x},${start.y}`){cur=prev;prev=came.get(cur);}const [x,y]=cur.split(',').map(Number);return{x,y};
  }
  function render(){
    const horizon=H*.49+(player.crouch?32:0),dirX=Math.cos(player.angle),dirY=Math.sin(player.angle),planeX=-dirY*Math.tan(FOV/2),planeY=dirX*Math.tan(FOV/2);
    const sky=ctx.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,'#080c12');sky.addColorStop(.8,'#171a1c');sky.addColorStop(1,'#282521');ctx.fillStyle=sky;ctx.fillRect(0,0,W,horizon);
    // Sparse overhead fixtures glow through dusty air.
    for(let i=0;i<4;i++){const x=((i*311+120)%W);ctx.fillStyle='#b8a6780b';ctx.fillRect(x,32,55,2);ctx.fillStyle='#ddc68d16';ctx.fillRect(x+8,33,38,1);}
    const floor=ctx.createLinearGradient(0,horizon,0,H);floor.addColorStop(0,'#24221e');floor.addColorStop(.3,'#151616');floor.addColorStop(1,'#080b0f');ctx.fillStyle=floor;ctx.fillRect(0,horizon,W,H-horizon);
    // Perspective seams, slightly irregular like old linoleum.
    for(let i=1;i<10;i++){let y=horizon+(H-horizon)*Math.pow(i/10,1.9);ctx.strokeStyle=`rgba(172,150,108,${.045+i*.004})`;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    for(let i=-9;i<=9;i++){ctx.strokeStyle='#c1a8750b';ctx.beginPath();ctx.moveTo(W/2+i*8,horizon);ctx.lineTo(W/2+i*76,H);ctx.stroke();}
    const zbuf=new Float32Array(W);const step=2;
    for(let sx=0;sx<W;sx+=step){const cam=2*sx/W-1,rx=dirX+planeX*cam,ry=dirY+planeY*cam;let mx=Math.floor(player.x),my=Math.floor(player.y),ddx=Math.abs(1/rx),ddy=Math.abs(1/ry),stx=rx<0?-1:1,sty=ry<0?-1:1,sdx=(rx<0?player.x-mx:mx+1-player.x)*ddx,sdy=(ry<0?player.y-my:my+1-player.y)*ddy,side=0,guard=0;while(guard++<50&&!isWall(mx,my)){if(sdx<sdy){sdx+=ddx;mx+=stx;side=0;}else{sdy+=ddy;my+=sty;side=1;}}
      let dist=side===0?sdx-ddx:sdy-ddy;dist=Math.max(.08,dist);zbuf[sx]=dist;zbuf[sx+1]=dist;
      const wallH=Math.min(H*1.7,H/dist),top=Math.max(0,horizon-wallH/2),bottom=Math.min(H,horizon+wallH/2);
      let hit=side===0?player.y+dist*ry:player.x+dist*rx;hit-=Math.floor(hit);
      let light=clamp(1.05-dist*.095,.18,.83)*(side===1?.78:1);const rayAngle=Math.atan2(ry,rx),angleDiff=Math.abs(Math.atan2(Math.sin(rayAngle-player.angle),Math.cos(rayAngle-player.angle)));
      if(player.flashlight&&player.battery>0){const cone=clamp(1-angleDiff/.68,0,1);light+=cone*Math.max(0,1-dist/9)*.92;}
      const tile=((mx*7+my*13)%3);const palette=[['#665d4d','#4b493f'],['#59615f','#404846'],['#65544b','#4a413a']][tile];const base=side?palette[1]:palette[0];ctx.fillStyle=shade(base,light);ctx.fillRect(sx,top,step+1,bottom-top);
      // panel seams, grime bands and a chair-rail trim make the architecture readable
      if(hit>.48&&hit<.51){ctx.fillStyle=`rgba(10,13,15,${.28+dist*.025})`;ctx.fillRect(sx,top,step+1,bottom-top);}
      let rail=horizon+wallH*.22;if(rail>top&&rail<bottom){ctx.fillStyle=`rgba(18,18,16,${clamp(.65-dist*.04,.12,.55)})`;ctx.fillRect(sx,rail,step+1,Math.max(1,wallH*.018));}
      const corner=(mx===6||mx===14||my===5||my===9);if(corner&&hit>.25&&hit<.29){ctx.fillStyle=`rgba(189,139,65,${clamp(.34-dist*.025,0,.24)})`;ctx.fillRect(sx,top,step+1,bottom-top);}
      // subtle distance haze
      if(dist>5){ctx.fillStyle=`rgba(5,8,11,${clamp((dist-5)*.045,0,.3)})`;ctx.fillRect(sx,top,step+1,bottom-top);}
    }
    // Tiny room-sign glows in the distance.
    ctx.fillStyle='#c79d5621';ctx.fillRect(W*.66,horizon-35,40,5);ctx.fillStyle='#c69a5e55';ctx.fillRect(W*.66+7,horizon-34,14,1);
    drawEnemies(zbuf,horizon,dirX,dirY,planeX,planeY);
    drawScenery(zbuf,horizon,dirX,dirY,planeX,planeY);
    drawFlashlight(horizon);drawGun();
    // static and film grain, a restrained analog-camera finish
    if(Math.random()<.6){ctx.fillStyle='#d9dfdf0b';for(let i=0;i<15;i++)ctx.fillRect(Math.random()*W,Math.random()*H,1,1);}
  }
  function shade(hex,a){const n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;return `rgb(${Math.floor(r*a)},${Math.floor(g*a)},${Math.floor(b*a)})`;}
  function drawEnemies(zbuf,horizon,dx,dy,px,py){
    const sorted=enemies.map(e=>({e,d:Math.hypot(e.x-player.x,e.y-player.y)})).sort((a,b)=>b.d-a.d);
    for(const item of sorted){const e=item.e,ex=e.x-player.x,ey=e.y-player.y,dist=Math.hypot(ex,ey),ang=Math.atan2(ey,ex)-player.angle,wrapped=Math.atan2(Math.sin(ang),Math.cos(ang));if(Math.abs(wrapped)>FOV*.74||dist<.25)continue;
      const sx=W/2+Math.tan(wrapped)*(W/(2*Math.tan(FOV/2))),wall=zbuf[clamp(Math.round(sx),0,W-1)];if(dist>wall+.18)continue;
      const size=clamp(H/dist*.78,12,260),cx=sx,baseY=horizon+size*.50+(player.crouch?24:0),bodyW=size*.47,headR=size*.19;
      const dark=dist>6&&!player.flashlight,glow=dark?1:clamp(1-dist/11,.25,1);ctx.save();ctx.translate(cx,baseY);if(e.stun>0)ctx.rotate(Math.sin(performance.now()/28)*.06);ctx.globalAlpha=clamp(1-(dist-8)*.075,.38,1);
      // long shadow
      ctx.fillStyle='#02030480';ctx.beginPath();ctx.ellipse(0,1,size*.38,size*.075,0,0,TAU);ctx.fill();
      const fur=e.kind==='bear'?'#514238':e.kind==='jester'?'#5f4a52':'#45544c',fur2=e.kind==='bear'?'#78644e':e.kind==='jester'?'#9b6c72':'#758777';
      // legs and blocky old mascot suit
      ctx.fillStyle='#171715';ctx.fillRect(-bodyW*.36,-size*.34,bodyW*.27,size*.33);ctx.fillRect(bodyW*.1,-size*.34,bodyW*.27,size*.33);
      ctx.fillStyle=fur;ctx.beginPath();ctx.roundRect(-bodyW*.43,-size*.69,bodyW*.86,size*.50,size*.11);ctx.fill();
      ctx.fillStyle=fur2;ctx.beginPath();ctx.ellipse(0,-size*.79,headR*1.12,headR*.95,0,0,TAU);ctx.fill();
      if(e.kind==='bear'){ctx.beginPath();ctx.arc(-headR*.72,-size*.91,headR*.32,0,TAU);ctx.arc(headR*.72,-size*.91,headR*.32,0,TAU);ctx.fillStyle=fur;ctx.fill();ctx.fillStyle='#c3a77c';ctx.beginPath();ctx.ellipse(0,-size*.72,headR*.58,headR*.25,0,0,TAU);ctx.fill();}
      else{ctx.fillStyle=fur2;ctx.beginPath();ctx.moveTo(-headR*.7,-size*.9);ctx.lineTo(-headR*.56,-size*1.28);ctx.lineTo(-headR*.1,-size*.94);ctx.fill();ctx.beginPath();ctx.moveTo(headR*.28,-size*.94);ctx.lineTo(headR*.62,-size*1.2);ctx.lineTo(headR*.7,-size*.88);ctx.fill();}
      const eyeY=-size*.82,eyeX=headR*.42;ctx.shadowColor='#ff3129';ctx.shadowBlur=dark?17:8;ctx.fillStyle='#ff5343';ctx.beginPath();ctx.ellipse(-eyeX,eyeY,Math.max(1.5,size*.027),Math.max(1.5,size*.03),0,0,TAU);ctx.ellipse(eyeX,eyeY,Math.max(1.5,size*.027),Math.max(1.5,size*.03),0,0,TAU);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#211c18';ctx.fillRect(-headR*.45,-size*.68,headR*.9,size*.08);ctx.fillStyle='#d7cfb5';for(let tooth=-2;tooth<=2;tooth++)ctx.fillRect(tooth*headR*.15,-size*.68,Math.max(1,size*.035),size*.045);
      // fractured plating marks
      ctx.strokeStyle='#171817aa';ctx.lineWidth=Math.max(1,size*.018);ctx.beginPath();ctx.moveTo(bodyW*.14,-size*.64);ctx.lineTo(bodyW*.03,-size*.48);ctx.lineTo(bodyW*.19,-size*.4);ctx.stroke();
      ctx.restore();
    }
  }
  function drawScenery(zbuf,horizon,dx,dy,px,py){
    const sorted=scenery.map(s=>({s,d:Math.hypot(s.x-player.x,s.y-player.y)})).sort((a,b)=>b.d-a.d);
    for(const item of sorted){const s=item.s,ox=s.x-player.x,oy=s.y-player.y,dist=Math.hypot(ox,oy),ang=Math.atan2(oy,ox)-player.angle,wrapped=Math.atan2(Math.sin(ang),Math.cos(ang));if(Math.abs(wrapped)>FOV*.72||dist<.22)continue;const sx=W/2+Math.tan(wrapped)*(W/(2*Math.tan(FOV/2))),wall=zbuf[clamp(Math.round(sx),0,W-1)];if(dist>wall+.12)continue;const size=clamp(H/dist*.58,10,210),cx=sx,base=horizon+size*.48+(player.crouch?24:0);ctx.save();ctx.translate(cx,base);ctx.rotate(s.rot||0);const lit=clamp(1-dist/12,.28,1);ctx.globalAlpha=lit;
      if(s.kind==='table'){ctx.fillStyle='#4d3524';ctx.beginPath();ctx.ellipse(0,0,size*.46,size*.13,0,0,TAU);ctx.fill();ctx.fillStyle='#75604a';ctx.beginPath();ctx.ellipse(0,-size*.18,size*.44,size*.105,0,0,TAU);ctx.fill();ctx.strokeStyle='#2a2118';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-size*.28,-size*.08);ctx.lineTo(-size*.34,size*.28);ctx.moveTo(size*.28,-size*.08);ctx.lineTo(size*.34,size*.28);ctx.stroke();}
      else if(s.kind==='chair'){ctx.fillStyle='#4d4133';ctx.fillRect(-size*.22,-size*.17,size*.44,size*.34);ctx.fillStyle='#252620';ctx.fillRect(-size*.28,-size*.5,size*.56,size*.26);ctx.strokeStyle='#171815';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-size*.18,size*.16);ctx.lineTo(-size*.24,size*.42);ctx.moveTo(size*.18,size*.16);ctx.lineTo(size*.24,size*.42);ctx.stroke();}
      else if(s.kind==='stage'||s.kind==='stageCurtain'){ctx.fillStyle=s.kind==='stage'?'#4f493e':'#4a1f27';ctx.fillRect(-size*.5,-size*.22,size, size*.44);if(s.kind==='stageCurtain'){ctx.fillStyle='#6d2934';ctx.fillRect(-size*.38,-size*.52,size*.76,size*.5);ctx.strokeStyle='#aa5b61';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-size*.05,-size*.5);ctx.lineTo(-size*.05,-size*.05);ctx.stroke();}}
      else if(s.kind==='speaker'){ctx.fillStyle='#191b1b';ctx.fillRect(-size*.28,-size*.55,size*.56,size*.67);ctx.fillStyle='#55544d';ctx.beginPath();ctx.arc(0,-size*.32,size*.14,0,TAU);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(0,-size*.32,size*.075,0,TAU);ctx.fill();}
      else if(s.kind==='crate'){ctx.fillStyle='#60492f';ctx.fillRect(-size*.38,-size*.38,size*.76,size*.76);ctx.strokeStyle='#31261a';ctx.lineWidth=3;ctx.strokeRect(-size*.34,-size*.34,size*.68,size*.68);ctx.beginPath();ctx.moveTo(-size*.32,-size*.32);ctx.lineTo(size*.32,size*.32);ctx.moveTo(size*.32,-size*.32);ctx.lineTo(-size*.32,size*.32);ctx.stroke();}
      else if(s.kind==='debris'){ctx.fillStyle='#4a4740';ctx.beginPath();ctx.moveTo(-size*.45,-size*.05);ctx.lineTo(-size*.12,-size*.28);ctx.lineTo(size*.38,-size*.12);ctx.lineTo(size*.28,size*.22);ctx.lineTo(-size*.35,size*.18);ctx.closePath();ctx.fill();}
      else if(s.kind==='arcade'){ctx.fillStyle='#252c31';ctx.beginPath();ctx.moveTo(-size*.34,-size*.58);ctx.lineTo(size*.34,-size*.58);ctx.lineTo(size*.28,size*.42);ctx.lineTo(-size*.28,size*.42);ctx.closePath();ctx.fill();ctx.fillStyle='#9d7249';ctx.fillRect(-size*.24,-size*.48,size*.48,size*.22);ctx.fillStyle='#cfb878';ctx.fillRect(-size*.12,-size*.42,size*.24,size*.06);ctx.fillStyle='#5d7f78';ctx.beginPath();ctx.arc(-size*.12,-size*.19,size*.055,0,TAU);ctx.arc(size*.12,-size*.19,size*.055,0,TAU);ctx.fill();}
    ctx.restore();}
  }
  function drawFlashlight(horizon){if(!player.flashlight||player.battery<=0)return;const g=ctx.createRadialGradient(W/2,horizon+25,8,W/2,horizon+40,W*.55);g.addColorStop(0,'#e1d3a512');g.addColorStop(.55,'#e1d3a50a');g.addColorStop(1,'#e1d3a500');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}
  function drawGun(){const bob=Math.sin(performance.now()*.008)*(keys.w||keys.s?5:1),kick=shotKick*19;ctx.save();ctx.translate(W*.72,H+20+bob+kick);ctx.rotate(-.08);ctx.fillStyle='#080a0c';ctx.beginPath();ctx.moveTo(-24,-124);ctx.lineTo(45,-138);ctx.lineTo(99,-77);ctx.lineTo(89,25);ctx.lineTo(-75,25);ctx.lineTo(-57,-65);ctx.closePath();ctx.fill();ctx.fillStyle='#292c2c';ctx.beginPath();ctx.moveTo(-17,-123);ctx.lineTo(43,-131);ctx.lineTo(81,-78);ctx.lineTo(71,-10);ctx.lineTo(-51,-10);ctx.lineTo(-48,-62);ctx.closePath();ctx.fill();ctx.fillStyle='#151819';ctx.beginPath();ctx.moveTo(-22,-104);ctx.lineTo(46,-111);ctx.lineTo(59,-80);ctx.lineTo(-28,-73);ctx.closePath();ctx.fill();ctx.fillStyle='#8c8069';ctx.fillRect(4,-107,14,4);ctx.fillRect(57,-90,3,17);ctx.fillStyle='#484239';ctx.beginPath();ctx.moveTo(-44,-16);ctx.lineTo(34,-17);ctx.lineTo(23,42);ctx.lineTo(-18,50);ctx.closePath();ctx.fill();ctx.strokeStyle='#736d5e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-30,-6);ctx.lineTo(-24,29);ctx.moveTo(-13,-8);ctx.lineTo(-10,36);ctx.stroke();if(flash>0){ctx.globalAlpha=clamp(flash*8,0,1);ctx.fillStyle='#ffe2a2';ctx.beginPath();ctx.moveTo(77,-79);ctx.lineTo(128,-100);ctx.lineTo(106,-74);ctx.lineTo(145,-63);ctx.lineTo(87,-58);ctx.closePath();ctx.fill();}ctx.restore();}
  function drawMap(){mctx.clearRect(0,0,112,78);const sx=112/20,sy=78/16;for(let y=0;y<16;y++)for(let x=0;x<20;x++){mctx.fillStyle=world[y][x]?'#30363a':'#777569';mctx.fillRect(x*sx,y*sy,sx-1,sy-1);}for(const e of enemies){mctx.fillStyle='#ec6255';mctx.beginPath();mctx.arc(e.x*sx,e.y*sy,2.4,0,TAU);mctx.fill();}mctx.fillStyle='#80bc81';mctx.beginPath();mctx.arc(player.x*sx,player.y*sy,2.8,0,TAU);mctx.fill();mctx.strokeStyle='#a5d49b';mctx.beginPath();mctx.moveTo(player.x*sx,player.y*sy);mctx.lineTo((player.x+Math.cos(player.angle)*1.3)*sx,(player.y+Math.sin(player.angle)*1.3)*sy);mctx.stroke();}
  function updateHud(now){$('ammo').textContent=player.ammo;$('reserve').textContent=player.reserve;$('healthNum').textContent=`${Math.ceil(player.health)}%`;$('healthBar').style.width=`${player.health}%`;$('batteryNum').textContent=`${Math.ceil(player.battery)}%`;$('batteryBar').style.width=`${player.battery}%`;$('weaponMode').textContent=reloading?'RELOADING · 1.5s':(player.ammo===0?'EMPTY · PRESS R':'SEMI-AUTO · READY');
    const mins=Math.min(360,Math.floor(elapsed/180*360)),hour=12+Math.floor(mins/60),minute=mins%60,display=hour%12||12;$('clock').innerHTML=`${display}:${String(minute).padStart(2,'0')} <em>${hour>=12?'AM':'AM'}</em>`;
    const threat=clamp(Math.round(enemies.length+Math.max(0,2-player.health/45)),0,4);$('threatText').textContent=['LOW','GUARDED','ELEVATED','HIGH','CRITICAL'][threat];$('threatText').style.color=threat>2?'#ee7560':threat>1?'#dfaa57':'#92b27b';document.querySelectorAll('.threat-bars i').forEach((el,i)=>el.classList.toggle('on',i<threat));
    if(toastAt&&now>toastAt){$('notice').classList.remove('show');toastAt=0;}
    const status=isOffice(player.x,player.y)?'OFFICE SECURED · DOORWAY UNLOCKED':(enemies.length?`${enemies.length} MOVEMENT SIGNATURE${enemies.length>1?'S':''} · TRACKING`:'MOTION TRACKING ACTIVE');
    $('footStatus').textContent=status;drawMap();
  }
  function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(gameOn&&!paused){elapsed+=dt;if(elapsed>=180){elapsed=180;finish(true);}movePlayer(dt);moveEnemies(now,dt);if(player.flashlight&&player.battery>0)player.battery=Math.max(0,player.battery-dt*1.45);else player.battery=Math.min(100,player.battery+dt*.42);if(elapsed>spawnAt&&enemies.length<4){spawnEnemy();spawnAt=elapsed+15+Math.random()*11;}if(player.health<=0)finish(false);shotKick=Math.max(0,shotKick-dt*5);flash=Math.max(0,flash-dt);}
    render();updateHud(now);requestAnimationFrame(frame);
  }
  $('startBtn').onclick=()=>{if(paused){paused=false;$('overlay').classList.add('hidden');$('briefing').querySelector('h1').innerHTML='THE NIGHT<br><em>ISN\'T OVER.</em>';$('briefing').querySelector('p').textContent='One shift. One dark building. And something moving in the halls.';$('startBtn').textContent='BEGIN NIGHT SHIFT →';}else startGame();beep(420,.07,'triangle');};$('restartBtn').addEventListener('click',startGame);
  $('soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('soundBtn').innerHTML=soundOn?'♫ <span>SOUND</span>':'× <span>MUTED</span>';if(soundOn&&gameOn)startMusic();else stopMusic();});
  $('game').addEventListener('click',()=>{if(gameOn&&!paused)shoot();});
  document.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();keys[k]=true;if(k==='f'&&gameOn){player.flashlight=!player.flashlight;beep(player.flashlight?540:180,.05,'triangle');notice(player.flashlight?'FLASHLIGHT ON':'FLASHLIGHT OFF','— BATTERY '+Math.ceil(player.battery)+'%');}if(k==='r')reload();if(k==='escape'&&gameOn){paused=!paused;$('overlay').classList.toggle('hidden',!paused);$('briefing').classList.toggle('hidden',!paused);if(paused){$('briefing').querySelector('h1').innerHTML='NIGHT<br><em>ON HOLD.</em>';$('briefing').querySelector('p').textContent='Catch your breath. The halls will wait.';$('startBtn').textContent='RESUME SHIFT →';}else{$('briefing').querySelector('h1').innerHTML='THE NIGHT<br><em>ISN\'T OVER.</em>';$('briefing').querySelector('p').textContent='One shift. One dark building. And something moving in the halls.';$('startBtn').textContent='BEGIN NIGHT SHIFT →';}}});
  document.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});window.addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&gameOn&&!paused)player.angle+=e.movementX*.0022;});
  canvas.addEventListener('dblclick',()=>{if(gameOn&&canvas.requestPointerLock)canvas.requestPointerLock();});
  document.querySelectorAll('[data-key]').forEach(btn=>{const k=btn.dataset.key;btn.addEventListener('pointerdown',e=>{e.preventDefault();if(k==='r'){reload();return;}keys[k]=true;});['pointerup','pointerleave','pointercancel'].forEach(ev=>btn.addEventListener(ev,()=>{if(k!=='r')keys[k]=false;}));});
  $('mobileFlash').addEventListener('pointerdown',e=>{e.preventDefault();player.flashlight=!player.flashlight;});$('mobileCrouch').addEventListener('pointerdown',e=>{e.preventDefault();keys.control=!keys.control;$('mobileCrouch').style.background=keys.control?'#8a6a37':'#111a';});$('mobileFire').addEventListener('pointerdown',e=>{e.preventDefault();shoot();});$('mobileFire').addEventListener('pointerup',()=>{});
  let firing=false;const fireLoop=()=>{if(firing){shoot();requestAnimationFrame(fireLoop);}};$('mobileFire').addEventListener('pointerdown',()=>{firing=true;fireLoop();});['pointerup','pointercancel','pointerleave'].forEach(ev=>$('mobileFire').addEventListener(ev,()=>firing=false));
  requestAnimationFrame(frame);
})();