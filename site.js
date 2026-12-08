(() => {
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const INST=[['gayageum','가야금','Gayageum','strings','カヤグム'],['haegeum','해금','Haegeum','strings','ヘグム'],['daegeum','대금','Daegeum','winds','テグム'],['janggu','장구','Janggu','percussion','チャング'],['geomungo','거문고','Geomungo','strings','コムンゴ'],['ajaeng','아쟁','Ajaeng','strings','アジェン'],['piri','피리','Piri','winds','ピリ'],['yanggeum','양금','Yanggeum','strings','ヤングム'],['buk','북','Buk','percussion','プク'],['danso','단소','Danso','winds','タンソ'],['sogeum','소금','Sogeum','winds','ソグム'],['taepyeongso','태평소','Taepyeongso','winds','テピョンソ'],['kkwaenggwari','꽹과리','Kkwaenggwari','percussion','ケンガリ'],['jing','징','Jing','percussion','チン'],['pyeonjong','편종','Pyeonjong','percussion','ピョンジョン'],['pyeongyeong','편경','Pyeongyeong','percussion','ピョンギョン'],['gayageum25','25현 가야금','25-string Gayageum','strings','25絃カヤグム']];
// Each page ships one language: index.html (ko), en.html, ja.html. en/ja are generated from index.html by
// tools/site_lang_pages.py with their static copy already in the markup, so COPY holds this page's own strings.
// Messages written at runtime use tr(ko,en,ja).
const COPY={}; $$('[data-i18n]').forEach(e=>COPY[e.dataset.i18n]=e.innerHTML);
const lang=['ko','en','ja'].includes(document.documentElement.lang)?document.documentElement.lang:'ko';
let active='gayageum',family='all',context,buffers=new Map(),loading=new Map(),voices=new Set(),session=0,owner='',toastTimer;
let paths=[],drawing=null,playback=null,raf=0,scheduler=0,completed=false,hits=[],lastAudition=0;
const emit=(name,detail)=>window.dispatchEvent(new CustomEvent('butgarak:'+name,{detail}));
const tr=(ko,en,ja)=>lang==='ko'?ko:lang==='ja'&&ja!==undefined?ja:en;
const label=id=>INST.find(i=>i[0]===id)?.[{ko:1,en:2,ja:4}[lang]]||id;
const listenLabel=id=>tr(label(id)+' 소리 듣기','Listen to '+label(id),label(id)+'を聴く');
const colors={danso:'#657d89',gayageum:'#9e6653',haegeum:'#687b97',daegeum:'#5a8077',janggu:'#383f42'};
const canvas=$('#draw-canvas'),g=canvas.getContext('2d'); let W=1,H=1;
const film=$('#brand-film');
function toast(ko,en,ja){clearTimeout(toastTimer);$('#audio-toast').textContent=tr(ko,en,ja);$('#audio-toast').hidden=false;toastTimer=setTimeout(()=>$('#audio-toast').hidden=true,3000)}
const instrumentFacts={
  danso:{ko:['단소 · 부는 소리','대나무 관에 숨을 불어 소리를 내요. 아리랑을 배운 단소로 새 가락도 그려보세요.'],en:['Danso · bamboo flute','Blow across the mouthpiece to make a sound. Try a new tune with the flute from your lesson.'],ja:['タンソ · 吹く音','竹の管に息を吹き込んで音を出します。アリランを練習したタンソで、新しい旋律も描いてみましょう。']},
  gayageum:{ko:['가야금 · 뜯는 소리','손가락으로 줄을 뜯는 악기예요. 여기서는 선을 그어 연주해보세요.'],en:['Gayageum · plucked strings','Usually played by plucking the strings. Here, try drawing a line.'],ja:['カヤグム · 弾く音','指で弦をはじいて弾く楽器です。ここでは線を描いて演奏してみましょう。']},
  haegeum:{ko:['해금 · 켜는 소리','두 줄 사이로 활을 켜서 소리를 내요. 선을 길게 이어 그려볼까요?'],en:['Haegeum · bowed strings','A bow moves between two strings. Try drawing a long line.'],ja:['ヘグム · 擦る音','2本の弦のあいだで弓を動かして音を出します。線を長くつなげて描いてみましょう。']},
  daegeum:{ko:['대금 · 부는 소리','대나무 관에 숨을 불어 넣어 연주해요. 선을 높였다 낮췄다 해보세요.'],en:['Daegeum · bamboo flute','Played by blowing across a bamboo flute. Try a line that rises and falls.'],ja:['テグム · 吹く音','竹の管に息を吹き込んで演奏します。線を上げたり下げたりしてみましょう。']},
  janggu:{ko:['장구 · 두드리는 소리','양쪽 가죽을 두드려 장단을 만들어요. 톡톡, 점을 찍어 연주해보세요.'],en:['Janggu · drum beats','Two drumheads make the rhythm. Try tapping dots on the canvas.'],ja:['チャング · 打つ音','両側の革を打ってリズムを刻みます。トントンと点を打って演奏してみましょう。']}
};
function explainInstrument(){const f=instrumentFacts[active][lang];$('#learning-instrument-name').textContent=f[0];$('#learning-instrument-fact').textContent=f[1]}
function instruments(){
  $('#demo-instruments').innerHTML=['gayageum','haegeum','daegeum','danso','janggu'].map(id=>INST.find(i=>i[0]===id)).map(t=>`<button data-demo-inst="${t[0]}" aria-pressed="${active===t[0]}"><img src="assets/icons/${t[0]}.svg" alt=""><span>${label(t[0])}</span></button>`).join('');
  $('#instrument-deck').innerHTML=INST.filter(t=>family==='all'||t[3]===family).map(t=>`<button class="instrument-tile" data-sound="${t[0]}" aria-label="${listenLabel(t[0])}"><span class="tile-num">${String(INST.indexOf(t)+1).padStart(2,'0')}</span><img src="assets/icons/${t[0]}.svg" alt="" loading="lazy"><strong>${label(t[0])}</strong><span class="tile-wave" aria-hidden="true">〰</span></button>`).join('');
}
function translate(){
  // The Korean page keeps the tab title it has always set at load; en.html and ja.html keep their own <title>.
  if(lang==='ko')document.title='붓가락 — 아리랑 한 소절, 내 손으로';
  instruments(); $$('[data-hero-inst]').forEach(b=>{b.querySelector('span').textContent=label(b.dataset.heroInst);b.setAttribute('aria-label',listenLabel(b.dataset.heroInst))});
  updateExperience(); explainInstrument(); updateFilmButtons();
  emit('language',{lang});
}
async function unlock(){if(!context)context=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});if(context.state==='suspended')await context.resume();return context}
async function load(id){
  if(buffers.has(id))return buffers.get(id); if(loading.has(id))return loading.get(id);
  const p=(async()=>{
    let bytes;
    const embedded=window.butgarakLocalMedia?.sounds?.[id];
    if(embedded){
      const binary=atob(embedded),data=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);
      bytes=data.buffer;
    }else{
      const r=await fetch('assets/sounds/'+id+'.m4a');
      if(!r.ok)throw Error('audio');
      bytes=await r.arrayBuffer();
    }
    const b=await context.decodeAudioData(bytes);buffers.set(id,b);return b;
  })();
  loading.set(id,p);try{return await p}finally{loading.delete(id)}
}
function stopVoices(){for(const v of voices){try{v.gain.gain.cancelScheduledValues(context.currentTime);v.gain.gain.setTargetAtTime(.0001,context.currentTime,.01);v.source.stop(context.currentTime+.04)}catch{}} voices.clear();$$('.playing').forEach(e=>e.classList.remove('playing'))}
function stop(silent=false){
  session++; owner=''; clearInterval(scheduler);cancelAnimationFrame(raf);stopVoices();
  if(film){film.pause();film.muted=true;updateFilmButtons()}
  const had=playback; playback=null; hits=[]; paint();updateExperience();
  if(had)emit('playback',{playing:false,source:had.source});
  if(!silent)emit('audio',{source:'stop'});
}
function claim(source){stop(true);owner=source;emit('audio',{source});return session}
function sound(id,ratio,duration,volume,when){
  if(!context||!buffers.has(id))return 0;
  const b=buffers.get(id),source=context.createBufferSource(),gain=context.createGain();source.buffer=b;source.playbackRate.value=Math.max(.45,Math.min(2.2,ratio));
  const start=when??context.currentTime+.008,end=start+Math.min(duration,b.duration/source.playbackRate.value);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume,start+.008);gain.gain.setTargetAtTime(.0001,Math.max(start+.01,end-.06),.02);
  source.connect(gain).connect(context.destination);const v={source,gain};voices.add(v);source.onended=()=>{voices.delete(v);source.disconnect();gain.disconnect()};source.start(start);source.stop(end+.04);return end-start;
}
async function audition(id,el,options={}){
  const token=claim(options.source||'discovery');await unlock();await load(id);if(token!==session)return 0;
  el?.classList.add('playing');const length=sound(id,1,2.3,.55);setTimeout(()=>el?.classList.remove('playing'),length*1000);return length;
}
async function preview(id,el){try{return await audition(id,el,{source:'preview'})}catch{toast('소리를 불러오지 못했어요. 한 번 더 눌러주세요.','Couldn’t load the sound. Please try again.','音を読み込めませんでした。もう一度押してください。');return 0}}
function choose(id){if(!['gayageum','haegeum','daegeum','danso','janggu'].map(id=>INST.find(i=>i[0]===id)).some(i=>i[0]===id))return;active=id;instruments();explainInstrument();updateExperience();emit('instrument',{id})}
$$('[data-hero-inst]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.heroInst;$('#sample-status').textContent=tr(label(id)+' 소리 듣는 중','Playing: '+label(id),label(id)+'を再生中');await preview(id,b);setTimeout(()=>$('#sample-status').textContent='',2600)}));
$('#instrument-deck').addEventListener('click',e=>{const b=e.target.closest('[data-sound]');if(b)preview(b.dataset.sound,b)});
$$('[data-family]').forEach(b=>b.addEventListener('click',()=>{family=b.dataset.family;$$('[data-family]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));instruments()}));
$('#demo-instruments').addEventListener('click',e=>{const b=e.target.closest('[data-demo-inst]');if(!b)return;choose(b.dataset.demoInst);preview(active,$('#demo-instruments [data-demo-inst='+active+']'))});
function updateExperience(){
  const has=paths.length>0,step=completed?3:has?2:1;
  $$('[data-step]').forEach(e=>{e.classList.toggle('current',+e.dataset.step===step);e.classList.toggle('done',+e.dataset.step<step)});
  $('#try-example').hidden=has;$('#experience-next').hidden=!(completed&&!playback);
  $('#draw-count').textContent=has?(n=>tr(paths.length+'개의 선 · '+n+'개 악기',paths.length+(paths.length===1?' line · ':' lines · ')+n+(n===1?' instrument':' instruments'),paths.length+'本の線 · '+n+'つの楽器'))(new Set(paths.map(p=>p.id)).size):'';
  $('#demo-play').classList.toggle('ready',has&&!playback);$('#demo-play').setAttribute('aria-pressed',String(!!playback));
  $('#demo-play').firstElementChild.textContent=playback?'Ⅱ':'▷';$('#demo-play').lastElementChild.textContent=playback?tr('잠깐 멈추기','Pause','一時停止'):COPY.listenDrawing;
  if(!playback)$('#demo-status').textContent=completed?tr('악기를 바꾸고 한 줄 더 그려볼까요?','Try another instrument and add a line.','楽器を変えて、もう一本描いてみましょう。'):has?tr('이제 그린 선을 들어보세요.','Now play your lines.','描いた線を聴いてみましょう。'):COPY.demoReady;
  $('#draw-hint').hidden=has||!!playback;
}
function pitch(y){return [.5,.5625,.6667,.75,.84375,1,1.125,1.3333,1.5,1.6875,2][Math.round((1-y)*10)]}
function paint(){
  g.clearRect(0,0,W,H);
  for(const p of (playback?.lines||paths)){if(!p.points.length)continue;g.strokeStyle=colors[p.id];g.fillStyle=colors[p.id];g.lineWidth=4;g.lineCap='round';g.lineJoin='round';g.globalAlpha=.88;g.beginPath();p.points.forEach((n,i)=>i?g.lineTo(n.x*W,n.y*H):g.moveTo(n.x*W,n.y*H));g.stroke();if(p.points.length===1){const n=p.points[0];g.beginPath();g.arc(n.x*W,n.y*H,3,0,Math.PI*2);g.fill()}}
  g.globalAlpha=1;
  if(playback){const u=Math.max(0,Math.min(1,(context.currentTime-playback.start)/playback.duration));
    g.fillStyle='#4760b514';g.fillRect(Math.max(0,u*W-35),0,35,H);g.strokeStyle='#5269aa';g.lineWidth=1.5;g.beginPath();g.moveTo(u*W,0);g.lineTo(u*W,H);g.stroke();
    for(const hit of hits){const age=(context.currentTime-hit.at)/.52;if(age<0||age>1)continue;g.fillStyle=colors[hit.id];g.globalAlpha=(1-age)*.3;g.beginPath();g.ellipse(hit.x*W,hit.y*H,reduce?7:7+age*23,reduce?7:5+age*13,age,0,Math.PI*2);g.fill();g.globalAlpha=1;g.beginPath();g.arc(hit.x*W,hit.y*H,5,0,Math.PI*2);g.fill()}
  }g.globalAlpha=1;
}
function resize(){W=canvas.clientWidth;H=canvas.clientHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0);paint()}
new ResizeObserver(resize).observe(canvas);
function point(e){const r=canvas.getBoundingClientRect();return{x:Math.max(.025,Math.min(.975,(e.clientX-r.left)/r.width)),y:Math.max(.03,Math.min(.97,(e.clientY-r.top)/r.height))}}
async function drawStart(q,source='drawing'){
  if(paths.length>=35){toast('지우고 새 가락을 그려보세요.','Clear the canvas to start another tune.','消してから新しい旋律を描いてみましょう。');return false}
  const token=claim(source);drawing={id:active,points:[q],source};paths.push(drawing);completed=false;paint();updateExperience();emit('drawchange',{count:paths.length});emit('gesture',{...q,source,phase:'start',id:active});
  try{await unlock();await load(active);if(token!==session)return false;sound(active,active==='janggu'?(q.y<.5?1.2:.8):pitch(q.y),.22,.3);lastAudition=performance.now();emit('note',{...q,id:active,source})}catch{toast('악기를 눌러 소리를 켜보세요.','Tap an instrument to turn on sound.','楽器を押して音をオンにしてください。')}
  return true;
}
function drawMove(q){
  if(!drawing)return;const last=drawing.points.at(-1);if(Math.hypot(q.x-last.x,q.y-last.y)<.003)return;
  if(drawing.points.length<1500)drawing.points.push(q);paint();emit('gesture',{...q,dx:q.x-last.x,dy:q.y-last.y,id:drawing.id,source:drawing.source,phase:'move'});
  if(performance.now()-lastAudition>130){lastAudition=performance.now();sound(drawing.id,drawing.id==='janggu'?(q.y<.5?1.2:.8):pitch(q.y),.2,.24);emit('note',{...q,id:drawing.id,source:drawing.source})}
}
function drawEnd(){const source=drawing?.source;drawing=null;updateExperience();emit('gesture',{phase:'end',source});emit('drawchange',{count:paths.length})}
let canvasPointer=null;
canvas.addEventListener('pointerdown',e=>{if(canvasPointer!==null)return;canvasPointer=e.pointerId;canvas.setPointerCapture(e.pointerId);drawStart(point(e))});
canvas.addEventListener('pointermove',e=>{if(canvasPointer===e.pointerId)drawMove(point(e))});
const end=e=>{if(canvasPointer!==e.pointerId)return;canvasPointer=null;drawEnd()};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
$('#clear-drawing').addEventListener('click',()=>{stop();paths=[];drawing=null;completed=false;hits=[];updateExperience();$('#demo-clock').textContent='0:00 / 0:06';$('.demo-progress i').style.width='0';paint();emit('drawchange',{count:0})});
function example(){return [{id:'gayageum',points:Array.from({length:120},(_,i)=>({x:.07+i/119*.84,y:.53-Math.sin(i/119*Math.PI*2)*.23}))},{id:'janggu',points:[.12,.32,.52,.72,.9].map(x=>({x,y:.84}))}]}
function makeNotes(lines,duration){
  const notes=[];
  for(let step=0;step<48;step++)for(const p of lines){const matches=p.points.filter(n=>Math.floor(n.x*48)===step);if(!matches.length)continue;const y=matches.reduce((sum,n)=>sum+n.y,0)/matches.length;notes.push({id:p.id,x:step/48,y,offset:step/48*duration})}
  return notes;
}
async function playDrawing({source='drawing',speed=1,sample=false}={}){
  if(playback){stop();return false}
  if(!paths.length&&!sample){toast('빈 곳에 한 줄 그려보세요.','Draw a line to begin.','空いている所に線を一本描いてみましょう。');canvas.focus();return false}
  const lines=paths.length?paths:example(),token=claim(source);await unlock();await Promise.all([...new Set(lines.map(p=>p.id))].map(load));if(token!==session)return false;
  const duration=6.4/speed;playback={source,start:context.currentTime+.06,duration,notes:makeNotes(lines,duration),scheduled:0,shown:0,lines,sample:paths.length===0};hits=[];
  const run=playback;
  const schedule=()=>{if(playback!==run)return;while(run.scheduled<run.notes.length&&run.start+run.notes[run.scheduled].offset<context.currentTime+.14){const n=run.notes[run.scheduled++];sound(n.id,n.id==='janggu'?(n.y<.5?1.2:.8):pitch(n.y),n.id==='janggu'?.18:.26,.24,Math.max(context.currentTime+.004,run.start+n.offset))}};
  schedule();scheduler=setInterval(schedule,25);updateExperience();emit('playback',{playing:true,source,duration,paths:lines,sample:run.sample});
  function frame(){
    if(playback!==run)return;const elapsed=context.currentTime-run.start,u=Math.max(0,Math.min(1,elapsed/duration));
    while(run.shown<run.notes.length&&run.notes[run.shown].offset<=elapsed){const n=run.notes[run.shown++];hits.push({...n,at:context.currentTime});emit('note',{...n,source})}
    hits=hits.filter(h=>context.currentTime-h.at<.6);paint();$('.demo-progress i').style.width=u*100+'%';$('#demo-clock').textContent='0:'+String(Math.floor(u*6)).padStart(2,'0')+' / 0:06';$('#demo-status').textContent=tr('그린 선을 따라 연주하고 있어요.','Playing along your lines.','描いた線に沿って演奏しています。');emit('progress',{source,u});
    if(u>=1){const userTune=paths.length>0;stop();completed=userTune;updateExperience();$('.demo-progress i').style.width='100%';$('#demo-clock').textContent='0:06 / 0:06';emit('complete',{source});return}raf=requestAnimationFrame(frame);
  }raf=requestAnimationFrame(frame);return true;
}
$('#demo-play').addEventListener('click',()=>playDrawing().catch(()=>toast('소리를 준비하지 못했어요. 다시 눌러주세요.','Couldn’t prepare the sound. Try again.','音を準備できませんでした。もう一度押してください。')));
$('#try-example').addEventListener('click',()=>playDrawing({sample:true}).catch(()=>toast('다시 눌러주세요.','Please try again.','もう一度押してください。')));
$$('.mute-all').forEach(b=>b.addEventListener('click',()=>{stop();toast('모든 소리를 멈췄어요.','All sounds stopped.','すべての音を止めました。')}));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
const sectionAudio=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting&&((e.target.id==='play'&&['drawing','film'].includes(owner))||(e.target.id==='sounds'&&owner==='discovery')))stop()}});sectionAudio.observe($('#play'));sectionAudio.observe($('#sounds'));
function updateFilmButtons(){if(!film)return;$('#film-sound').lastElementChild.textContent=film.muted?tr('소리 켜고 보기','Watch with sound','音ありで見る'):tr('소리 끄기','Mute','ミュート');$('#film-sound').setAttribute('aria-pressed',String(!film.muted));$('#film-pause').textContent=film.paused?tr('재생','Play','再生'):tr('일시정지','Pause','一時停止')}
$('#film-sound').addEventListener('click',()=>{if(film.muted){claim('film');film.muted=false;film.play().catch(()=>toast('재생을 다시 눌러주세요.','Press play again.','もう一度再生を押してください。'))}else film.muted=true;updateFilmButtons()});
$('#film-pause').addEventListener('click',()=>{if(film.paused){const muted=film.muted;claim('film');film.muted=muted;film.play().catch(()=>{})}else film.pause();updateFilmButtons()});
for(const ev of ['play','pause','volumechange'])film.addEventListener(ev,updateFilmButtons);
film.addEventListener('timeupdate',()=>$('.film-duration').textContent='0:'+String(Math.floor(film.currentTime)).padStart(2,'0')+' / 0:12');
$$('[data-preview]').forEach(b=>b.addEventListener('click',()=>{$$('[data-preview]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));const image=$('#hero-app-image');image.src='assets/implemented/'+b.dataset.preview+'.jpg';image.closest('[data-open]').dataset.open='implemented/'+b.dataset.preview+'.jpg';image.alt=(d=>tr('붓가락 실제 '+(d?'그리기':'합주')+' 화면',d?'The Butgarak app: drawing screen':'The Butgarak app: ensemble screen',d?'Butgarakのアプリ画面（描く）':'Butgarakのアプリ画面（合奏）'))(b.dataset.preview==='draw')}));
const features={refine:['implemented/refine.jpg','AI 다듬기','AI Polish','AIで整える'],gallery:['implemented/gallery.jpg','내 가락','My Tunes','マイ旋律'],export:['implemented/export.jpg','내보내기','Export','書き出し']};
$$('[data-feature]').forEach(b=>b.addEventListener('click',()=>{$$('[data-feature]').forEach(e=>{e.setAttribute('aria-selected',String(e===b));e.tabIndex=e===b?0:-1});const[src,ko,en,ja]=features[b.dataset.feature],holder=$('.actual-screen');holder.dataset.open=src;holder.querySelector('img').src='assets/'+src;holder.querySelector('img').alt=tr('붓가락 '+ko+' 화면','Butgarak '+en+' screen','Butgarakの「'+ja+'」画面')}));
$('.feature-tabs').addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const btns=$$('[data-feature]'),i=btns.indexOf(document.activeElement);const next=btns[(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:2))%3];next.focus();next.click()});
$('#screen-dialog').addEventListener('click',e=>{if(e.target===$('#screen-dialog'))$('#screen-dialog').close()});$('.dialog-close').addEventListener('click',()=>$('#screen-dialog').close());
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(!b)return;$('#screen-dialog img').src='assets/'+b.dataset.open;$('#screen-dialog img').alt=tr('붓가락 실제 앱 화면','Butgarak app screen','Butgarakのアプリ画面');$('#screen-dialog').showModal()});
const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');observer.unobserve(e.target)}}),{threshold:.06});$$('.reveal').forEach(e=>observer.observe(e));
let scrollBusy=false;addEventListener('scroll',()=>{if(scrollBusy)return;scrollBusy=true;requestAnimationFrame(()=>{const max=document.documentElement.scrollHeight-innerHeight;$('.scroll-progress').style.width=(max>0?scrollY/max*100:0)+'%';scrollBusy=false})},{passive:true});
canvas.tabIndex=0;
window.butgarakLanding={claim,audition,stop,choose,playDrawing,drawStart,drawMove,drawEnd,clear:()=>$('#clear-drawing').click(),getPaths:()=>paths.map(p=>({id:p.id,points:p.points.map(n=>({...n}))})),getState:()=>({lang,active,family,paths:paths.length,replay:!!playback,owner,voices:voices.size,buffers:buffers.size}),getPlayback:()=>playback?{source:playback.source,progress:Math.max(0,(context.currentTime-playback.start)/playback.duration),duration:playback.duration}:null};
translate();resize();
})();
