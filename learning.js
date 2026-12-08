(() => {
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], api=window.butgarakLanding;
  const lessons=window.BUTGARAK_LESSONS, score=$('#lesson-score'), panel=$('.lesson-panel');
  if(!api||!lessons||!score)return;
  // Static [data-edu] copy is in each page's markup (en/ja pages are generated: tools/site_lang_pages.py).
  let lang=api.getState().lang,page=0,slow=false,guide=true,playing=false,loading=false,ctx,analyser,signal,raf=0,generation=0,runStart=0,runDuration=0,current=-1,touched=new Set(),voices=new Set(),buffers=[],audience='preschool';
  const tr=(ko,en,ja)=>lang==='ko'?ko:lang==='ja'&&ja!==undefined?ja:en, lesson=()=>lessons[page];
  // Lyrics shown on en/ja pages (Korean syllables stay on the Korean page).
  const LYRICS={en:[['A','ri','rang','A','ri','rang'],['A','ra','ri','yo']],ja:[['ア','リ','ラン','ア','リ','ラン'],['ア','ラ','リ','ヨ']]};
  function lyrics(data){let k=0;return data.notes.map(n=>!n.y?'':lang==='ko'?n.y:(LYRICS[lang]?.[page]?.[k++]||n.y))}
  const roots=[416.5,470.25,553.75,629.25,702], degrees=[0,2,5,7,9];
  function hz(d){const n=d-5;return 311.13*Math.pow(2,(Math.floor(n/5)*12+degrees[((n%5)+5)%5])/12)}
  function status(ko,en,ja){$('#lesson-status').textContent=tr(ko,en,ja)}
  function step(n){$$('.lesson-steps span').forEach((e,i)=>e.classList.toggle('is-current',i===n))}
  function stopLocal(message=false){generation++;playing=false;loading=false;cancelAnimationFrame(raf);for(const v of voices){try{v.stop()}catch{}}voices.clear();score.classList.remove('is-playing');$$('.lesson-note,.lesson-lyrics span').forEach(e=>e.classList.remove('current'));$('#lesson-listen').disabled=false;$('#lesson-listen').innerHTML='<span aria-hidden="true">▷</span><span data-edu="hearPhrase">'+tr('한 소절 듣기','Hear the phrase','フレーズを聴く')+'</span>';$('#lesson-listen').setAttribute('aria-pressed','false');panel.dataset.audioState='stopped';if(message)status('잠시 멈췄어요. 다시 들을 수 있어요.','Stopped. You can listen again.','一時停止しました。もう一度聴けます。');}
  async function prepare(){
    if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)();analyser=ctx.createAnalyser();analyser.fftSize=256;signal=new Float32Array(256);analyser.connect(ctx.destination);}
    if(ctx.state!=='running')await ctx.resume();
    if(!buffers.length){buffers=await Promise.all(roots.map(async(_,i)=>{let bytes;if(location.protocol==='file:'&&window.BUTGARAK_LESSON_AUDIO){const bin=atob(window.BUTGARAK_LESSON_AUDIO[i]);bytes=Uint8Array.from(bin,c=>c.charCodeAt(0)).buffer}else{const r=await fetch('assets/lesson/ds'+(i+1)+'.wav');if(!r.ok)throw Error('lesson audio');bytes=await r.arrayBuffer()}return ctx.decodeAudioData(bytes)}))}
    panel.dataset.audioState=ctx.state;
  }
  function noteSound(note,duration,when){
    const f=hz(note.d),idx=roots.reduce((best,r,i)=>Math.abs(Math.log2(f/r))<Math.abs(Math.log2(f/roots[best]))?i:best,0),source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffers[idx];source.playbackRate.value=f/roots[idx];
    // A short website preview uses the APK's single notes, with a gentle envelope.
    const start=when??ctx.currentTime+.01,end=start+Math.min(duration,source.buffer.duration/source.playbackRate.value-.03);
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.42,start+.02);gain.gain.setValueAtTime(.42,Math.max(start+.025,end-.07));gain.gain.linearRampToValueAtTime(0,end);
    source.connect(gain).connect(analyser);voices.add(source);source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect()};source.start(start);source.stop(end+.01);
  }
  function setCurrent(i){current=i;$$('.lesson-note').forEach((e,j)=>e.classList.toggle('current',i===j));$$('.lesson-lyrics span').forEach(e=>e.classList.toggle('current',+e.dataset.note===i));}
  function render(){
    const data=lesson(),ly=lyrics(data);$('#lesson-page').textContent=String(page+1).padStart(2,'0')+' / 02';$('#lesson-name').textContent=data.title[lang]||data.title.en;
    $('#lesson-notes').innerHTML=data.notes.map((n,i)=>{const x=7+n.s/18*91,y=32+(9-n.d)*35;return `<button class="lesson-note${touched.has(i)?' heard':''}" style="left:${x}%;top:${y}px;width:${n.l/18*91}%" data-note="${i}" aria-label="${tr('아리랑 '+(i+1)+'번째 음','Arirang note '+(i+1),'アリラン '+(i+1)+'番目の音')}${ly[i]?' · '+ly[i]:''}"><span class="note-lyric">${ly[i]}</span></button>`}).join('');
    $('#lesson-lyrics').innerHTML=data.notes.map((n,i)=>ly[i]?`<span data-note="${i}" class="${i===4&&page===0?'lyric-gap':''}">${ly[i]}</span>`:'').join('');
    score.classList.toggle('hide-guide',!guide);$('#lesson-speed').setAttribute('aria-pressed',String(slow));$('#lesson-guide').setAttribute('aria-pressed',String(guide));$('#lesson-guide').textContent=tr(guide?'안내 숨기기':'안내 보기',guide?'Hide the guide':'Show the guide',guide?'ガイドを隠す':'ガイドを表示');
    $('#lesson-next').textContent=tr(page===0?'다음 소절 →':'← 첫 소절로',page===0?'Next phrase →':'← First phrase',page===0?'次のフレーズ →':'← 最初のフレーズへ');
    step(!guide?2:touched.size?1:0);score.dataset.completed=String(touched.size);current=-1;
  }
  async function play(){
    if(playing||loading){stopLocal(true);return}
    api.claim('lesson');const token=++generation;loading=true;$('#lesson-listen').disabled=true;status('단소 소리를 준비하고 있어요.','Getting the danso ready.','タンソの音を準備しています。');
    try{await prepare();if(token!==generation)return;loading=false;playing=true;$('#lesson-listen').disabled=false;$('#lesson-listen').innerHTML='<span aria-hidden="true">Ⅱ</span><span>'+tr('멈추기','Stop','止める')+'</span>';$('#lesson-listen').setAttribute('aria-pressed','true');
      const data=lesson(),cell=(60/data.tempo)/6/(slow?.75:1);runStart=ctx.currentTime+.05;runDuration=18*cell;panel.dataset.audioState='playing';
      data.notes.forEach(n=>noteSound(n,n.l*cell*.98,runStart+n.s*cell));score.classList.add('is-playing');step(0);status(slow?'천천히, 가사를 따라 들어보세요.':'가사를 따라 단소 소리를 들어보세요.',slow?'Now at a slower speed. Follow along with the words.':'Follow the words as the danso plays.',slow?'ゆっくり、歌詞を追いながら聴いてみましょう。':'歌詞を追いながらタンソの音を聴いてみましょう。');
      panel.dataset.audioPeak='0';function frame(){if(!playing||token!==generation)return;const t=ctx.currentTime-runStart,u=Math.max(0,Math.min(1,t/runDuration));$('#lesson-cursor').style.left=(7+u*91)+'%';panel.dataset.progress=u.toFixed(3);analyser.getFloatTimeDomainData(signal);const peak=Math.max(...signal.map(Math.abs));panel.dataset.audioPeak=String(Math.max(peak,+panel.dataset.audioPeak));let i=data.notes.findIndex(n=>t>=n.s*cell&&t<(n.s+n.l)*cell);if(i!==current)setCurrent(i);if(u>=1){stopLocal();status('이제 점선을 따라 연주해볼까요?','Now follow the dotted notes yourself.','今度は点線をなぞって演奏してみましょう。');step(1);panel.dataset.progress='1';panel.dataset.audioState='complete';return}raf=requestAnimationFrame(frame)}frame();
    }catch{stopLocal();panel.dataset.audioState='error';status('소리를 불러오지 못했어요. 한 소절 듣기를 다시 눌러주세요.','Couldn’t load the sound. Tap “Hear the phrase” to try again.','音を読み込めませんでした。「フレーズを聴く」をもう一度押してください。')}
  }
  async function touch(i){
    if(playing)stopLocal();api.claim('lesson');const token=++generation;
    try{await prepare();if(token!==generation)return;const note=lesson().notes[i];noteSound(note,Math.min(.8,Math.max(.22,note.l*.17)));touched.add(i);$$('.lesson-note').forEach((e,j)=>e.classList.toggle('heard',touched.has(j)));setCurrent(i);score.classList.add('traced');score.dataset.completed=String(touched.size);step(guide?1:2);
      if(touched.size===lesson().notes.length)status('한 소절을 연주했어요. 다음 소절도 해볼까요?','You played the whole phrase. Try the next one?','フレーズを最後まで演奏しました。次のフレーズもやってみますか？');else status(touched.size+' / '+lesson().notes.length+'개 음을 연주했어요.',touched.size+' / '+lesson().notes.length+' notes played.',touched.size+' / '+lesson().notes.length+' 音を演奏しました。');
    }catch{status('소리를 켜려면 한 소절 듣기를 눌러주세요.','Tap “Hear the phrase” to turn on sound.','音を出すには「フレーズを聴く」を押してください。')}
  }
  $('#lesson-notes').addEventListener('click',e=>{const b=e.target.closest('[data-note]');if(b&&e.detail===0)touch(+b.dataset.note)});
  let pointer=null,lastNote=-1;
  $('#lesson-notes').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-note]');if(!b)return;pointer=e.pointerId;lastNote=+b.dataset.note;b.setPointerCapture(e.pointerId);touch(lastNote)});
  $('#lesson-notes').addEventListener('pointermove',e=>{if(pointer!==e.pointerId)return;const r=score.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*100,y=e.clientY-r.top;let found=-1;lesson().notes.forEach((n,i)=>{const a=7+n.s/18*91,b=a+n.l/18*91;if(x>=a&&x<b&&Math.abs(y-(32+(9-n.d)*35))<32)found=i});if(found>=0&&found!==lastNote){lastNote=found;touch(found)}});
  ['pointerup','pointercancel'].forEach(type=>$('#lesson-notes').addEventListener(type,()=>{pointer=null;lastNote=-1}));
  $('#lesson-listen').addEventListener('click',play);
  $('#lesson-speed').addEventListener('click',()=>{stopLocal();slow=!slow;render();status(slow?'75% 속도로 천천히 들어보세요.':'원래 빠르기로 들어보세요.',slow?'Listen at 75% speed.':'Listen at the original speed.',slow?'75%の速さでゆっくり聴いてみましょう。':'元の速さで聴いてみましょう。')});
  $('#lesson-guide').addEventListener('click',()=>{stopLocal();guide=!guide;touched.clear();render();status(guide?'점선을 보고 한 음씩 따라가 보세요.':'안내를 숨겼어요. 기억나는 가락을 눌러보세요.',guide?'Follow each dotted note.':'Guide hidden. Try the tune from memory.',guide?'点線を見ながら一音ずつなぞってみましょう。':'ガイドを隠しました。覚えている旋律を押してみましょう。')});
  $('#lesson-next').addEventListener('click',()=>{stopLocal();page=1-page;touched.clear();score.classList.remove('traced');render();status('새 소절이에요. 먼저 들어보세요.','A new phrase. Listen first.','新しいフレーズです。まず聴いてみましょう。')});
  $('#lesson-reset').addEventListener('click',()=>{stopLocal();touched.clear();score.classList.remove('traced');render();status('다시 해볼까요? 먼저 소리를 들어보세요.','Ready to try again? Listen first.','もう一度やってみましょう。まず音を聴いてください。')});
  // All audio experiences share one owner. A click elsewhere silences this lesson.
  addEventListener('butgarak:audio',e=>{if(e.detail.source!=='lesson')stopLocal()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLocal()});
  new IntersectionObserver(es=>{if(!es[0].isIntersecting&&(playing||voices.size))stopLocal()},{threshold:0}).observe($('#learn'));
  const USE={
    preschool:{ko:['소리의 길이 느끼기','어떤 소리가 길까?','아이와 단소 소리를 듣고 길고 짧은 선을 번갈아 그려보세요. 어른이 먼저 해보고 아이에게 차례를 건네도 좋아요.','함께 그려보기 →'],en:['Feel how long a sound lasts','Which sound lasts longer?','Listen to the danso and take turns drawing long and short lines. One person goes first, then hands it over.','Draw together →'],ja:['音の長さを感じる','どの音が長いかな？','タンソの音を聴きながら、長い線と短い線を交代で描いてみましょう。ひとりが先に描いて、次の人に渡すのもおすすめです。','いっしょに描く →'],href:'#play'},
    primary:{ko:['아는 노래를 연주하는 즐거움','아리랑 다음엔 도라지.','아리랑과 도라지타령을 한 소절씩 따라 그려요. 느린 재생으로 들어 보고, 익숙해지면 안내를 숨겨보세요.','아리랑 따라 그리기 →'],en:['The fun of playing a song you know','Arirang first. Doraji next.','Trace Arirang and Doraji Taryeong one phrase at a time. Listen at a slower speed, then hide the guide when you’re ready.','Trace Arirang →'],ja:['知っている歌を演奏する楽しさ','アリランの次はトラジ。','アリランとトラジ打令をフレーズごとになぞります。ゆっくり再生で聴いて、慣れたらガイドを隠してみましょう。','アリランをなぞる →'],href:'#learn'},
    teacher:{ko:['선생님이 만드는 레슨','우리 반이 부르는 노래로.','음이름과 가사를 입력해 레슨을 만들 수 있어요. 준비한 가락을 정간보로 보고, 한 소절씩 나눠 연습해요.','앱 살펴보기 →'],en:['Lessons made by teachers','A song your class already sings.','Type note names and lyrics to make a lesson. See it in jeongganbo notation and practice one phrase at a time.','See the app →'],ja:['先生がつくるレッスン','クラスで歌う曲で。','音名と歌詞を入力してレッスンを作れます。用意した旋律を井間譜で確認し、フレーズごとに練習できます。','アプリを見る →'],href:'#download'}
  };
  function usecase(){const d=USE[audience][lang];['kicker','title','body','link'].forEach((k,i)=>$('#usecase-'+k).textContent=d[i]);$('#usecase-link').href=USE[audience].href;$('#usecase-panel').setAttribute('aria-labelledby','use-'+audience);
    $$('[data-audience]').forEach(b=>{const selected=b.dataset.audience===audience;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1});
    $('#usecase-visual').innerHTML=audience==='preschool'?`<div class="length-line"><span>${tr('길게','Long','長く')}</span><i></i></div><div class="length-line short"><span>${tr('짧게','Short','短く')}</span><i></i></div><span class="usecase-caption">${tr('선의 길이만큼, 소리도 이어져요.','Draw a longer line. Hear a longer sound.','線が長いほど、音も長く続きます。')}</span>`:audience==='primary'?`<div class="practice-flow"><span><b>75%</b>${tr('천천히 듣고','Slower playback','ゆっくり聴く')}</span><i>→</i><span><b>${tr('아리랑','Arirang','アリラン')}</b>${tr('한 소절씩','One phrase at a time','フレーズごとに')}</span><i>→</i><span><b>✓</b>${tr('혼자 연주','On your own','ひとりで演奏')}</span></div><span class="usecase-caption">${tr('앱에서 빠르기와 안내를 바꿔 연습해요.','Adjust the speed and guides in the app.','アプリでは速さやガイドを変えて練習できます。')}</span>`:`<div class="teacher-score"><small>${tr('앱의 레슨 입력 예시','Example lesson input in the app','アプリでのレッスン入力例')}</small>${tr('솔5(아) 라(리) 솔2(랑) 라','sol5(a) la(ri) sol2(rang) la','ソ5(a) ラ(ri) ソ2(rang) ラ')}</div><div class="teacher-result" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="usecase-caption">${tr('음이름 + 길이 + 가사 → 따라 그릴 가락','Note + length + lyric → a melody to follow','音名＋長さ＋歌詞 → なぞる旋律')}</span>`;
    $('#usecase-visual').setAttribute('aria-label',d[1]);}
  $$('[data-audience]').forEach(b=>b.addEventListener('click',()=>{audience=b.dataset.audience;usecase()}));
  $('.usecase-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const list=$$('[data-audience]'),i=list.indexOf(document.activeElement),n=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3;list[n].click();list[n].focus()});
  function translate(){lang=api.getState().lang;score.setAttribute('aria-label',tr('아리랑 음을 눌러 따라 연주하기','Tap the notes to play Arirang','音を押してアリランを演奏する'));$('.usecase-tabs').setAttribute('aria-label',tr('아이와 함께 쓰는 방법','Ways to play together','いっしょに使う方法'));render();usecase();status('먼저 단소 소리를 들어보세요.','Listen to the danso first.','まずタンソの音を聴いてみましょう。')}
  addEventListener('butgarak:language',()=>{stopLocal();translate()});translate();
})();
