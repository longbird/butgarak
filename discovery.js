(() => {
  'use strict';
  const root=document.querySelector('#discover');if(!root)return;
  const $=selector=>root.querySelector(selector),$$=selector=>[...root.querySelectorAll(selector)];
  const instruments=[
    {id:'gayageum',ko:'가야금',en:'Gayageum',ja:'カヤグム',koNote:'줄을 뜯을 때 또르르 울리는 소리. 가야금이에요.',enNote:'Pluck the strings and listen to them ring. That’s a gayageum.',jaNote:'弦をはじくと、ころころと響く音。カヤグムです。'},
    {id:'haegeum',ko:'해금',en:'Haegeum',ja:'ヘグム',koNote:'두 줄 사이로 활을 켜서 소리를 내는 해금이에요.',enNote:'A bow moves between two strings to make this sound. Meet the haegeum.',jaNote:'2本の弦のあいだで弓を動かして音を出す、ヘグムです。'},
    {id:'daegeum',ko:'대금',en:'Daegeum',ja:'テグム',koNote:'대나무 관에 숨을 불어 넣어 연주하는 대금이에요.',enNote:'Breath through a bamboo flute. You’re hearing the daegeum.',jaNote:'竹の管に息を吹き込んで演奏する、テグムです。'},
    {id:'janggu',ko:'장구',en:'Janggu',ja:'チャング',koNote:'양쪽 가죽을 두드리며 장단을 만드는 장구예요.',enNote:'Two drumheads, struck to make a rhythm. That’s the janggu.',jaNote:'両側の革を打ってリズムを刻む、チャングです。'}
  ];
  const copy={
    // [data-discovery-copy] headings are static in each page's markup (en/ja pages: tools/site_i18n/*.json).
    ko:{initialTitle:'어느 쪽이 끌리나요?',initialBody:'세 소리 중 하나를 눌러보세요.<br>듣고 나면 악기 이름이 나타나요.',listen:'들어보기',again:'다시 듣기',stop:'소리 멈추기',loading:'소리 준비 중',errorTitle:'소리를 불러오지 못했어요.',errorBody:'듣고 싶은 소리를 다시 눌러주세요.',optionGroup:'세 가지 소리 들어보기',first:'첫 번째 소리',second:'두 번째 소리',third:'세 번째 소리',mystery:'어떤 소리일까'},
    en:{initialTitle:'Which sound draws you in?',initialBody:'Tap one of these three sounds.<br>The instrument will reveal itself when you listen.',listen:'Listen',again:'Listen again',stop:'Stop sound',loading:'Loading sound',errorTitle:'The sound didn’t load.',errorBody:'Tap the sound you want to try again.',optionGroup:'Explore three sounds',first:'First sound',second:'Second sound',third:'Third sound',mystery:'A sound to discover'},
    ja:{initialTitle:'どの音にひかれますか？',initialBody:'3つの音のどれかを押してみてください。<br>聴くと楽器の名前があらわれます。',listen:'聴いてみる',again:'もう一度聴く',stop:'音を止める',loading:'音を準備中',errorTitle:'音を読み込めませんでした。',errorBody:'聴きたい音をもう一度押してください。',optionGroup:'3つの音を聴いてみる',first:'1つ目の音',second:'2つ目の音',third:'3つ目の音',mystery:'どんな音かな'}
  };
  const LANGS=['ko','en','ja'];
  let lang=LANGS.includes(document.documentElement.lang)?document.documentElement.lang:'ko',round=0,selected=null,playingId=null,pendingId=null,ownsAudio=false,internalAudio=false,request=0,timer,error=false;
  const revealed=new Set(),visited=new Set();
  let options=instruments.slice(0,3);
  const t=key=>copy[lang][key],api=()=>window.butgarakLanding;
  function stopAudio(){internalAudio=true;try{api()?.stop();}finally{internalAudio=false;}}
  function invalidate(){request++;clearTimeout(timer);playingId=null;pendingId=null;ownsAudio=false;root.classList.remove('is-sounding');}
  function stop(){stopAudio();invalidate();renderOptions();}
  function response(){
    const inst=instruments.find(i=>i.id===selected);
    $('#discovery-response-title').textContent=error?t('errorTitle'):inst?inst[lang]:t('initialTitle');
    $('#discovery-response-body').innerHTML=error?t('errorBody'):inst?inst[lang+'Note']:t('initialBody');
    $('#discovery-draw').hidden=!inst||error;
  }
  function renderOptions(){
    const focused=document.activeElement?.dataset.discoverySound;
    $('#discovery-options').innerHTML=options.map((inst,n)=>{
      const open=revealed.has(inst.id),isPlaying=playingId===inst.id,busy=pendingId===inst.id;
      const text=busy?t('loading'):isPlaying?t('stop'):open?t('again'):t('listen');
      const name=open?inst[lang]:t(['first','second','third'][n]);
      const aria=open?name+' '+text:name+' '+t('listen');
      return `<button class="discovery-choice${open?' is-revealed':''}${isPlaying?' is-playing':''}" data-discovery-sound="${inst.id}" aria-pressed="${selected===inst.id}" aria-label="${aria}"${busy?' aria-busy="true"':''}><span class="discovery-choice-number" aria-hidden="true">${String(n+1).padStart(2,'0')}</span><span class="discovery-choice-visual" aria-hidden="true">${open?`<img src="assets/icons/${inst.id}.svg" alt="" width="76" height="72">`:`<span class="discovery-mystery">${String(n+1).padStart(2,'0')}</span>`}</span><span class="discovery-choice-label">${open?inst[lang]:t('mystery')}</span><span class="discovery-choice-play"><i aria-hidden="true">${isPlaying?'Ⅱ':'▷'}</i>${text}</span></button>`;
    }).join('');
    $('#discovery-options').setAttribute('aria-label',t('optionGroup'));
    if(focused)$(`[data-discovery-sound="${focused}"]`)?.focus({preventScroll:true});
  }
  function render(){
    renderOptions();response();
  }
  async function listen(id){
    if(playingId===id||pendingId===id){stop();return;}
    stopAudio();invalidate();
    const current=++request;
    pendingId=id;error=false;renderOptions();response();
    try{
      if(!api()?.audition)throw Error('Audio unavailable');
      ownsAudio=true;
      const duration=await api().audition(id,$(`[data-discovery-sound="${id}"]`),{source:'discovery'});
      if(current!==request)return;
      if(!(typeof duration==='number'&&Number.isFinite(duration)&&duration>0))throw Error('Playback did not start');
      pendingId=null;playingId=id;selected=id;revealed.add(id);visited.add(id);
      root.classList.add('is-sounding');renderOptions();response();
      timer=setTimeout(()=>{if(current!==request)return;playingId=null;ownsAudio=false;root.classList.remove('is-sounding');renderOptions();},duration*1000);
    }catch(e){
      if(current!==request)return;
      invalidate();error=true;renderOptions();response();
    }
  }
  $('#discovery-options').addEventListener('click',event=>{const button=event.target.closest('[data-discovery-sound]');if(button)listen(button.dataset.discoverySound);});
  $('#discovery-next').addEventListener('click',()=>{
    stopAudio();invalidate();round++;selected=null;error=false;revealed.clear();
    options=Array.from({length:3},(_,n)=>instruments[(round+n)%instruments.length]);
    render();$('[data-discovery-sound]').focus({preventScroll:true});
  });
  $('#discovery-draw').addEventListener('click',event=>{if(!selected){event.preventDefault();return;}stop();api()?.choose(selected);});
  window.addEventListener('butgarak:language',event=>{if(LANGS.includes(event.detail?.lang))lang=event.detail.lang;render();});
  window.addEventListener('butgarak:audio',event=>{
    if(internalAudio||event.detail?.source==='discovery')return;
    if(playingId||pendingId){invalidate();renderOptions();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&(playingId||pendingId))stop();});
  new IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&ownsAudio)stop();},{threshold:0}).observe(root);
  render();
  window.butgarakDiscovery={getState:()=>({round,selected,playingId,pendingId,revealed:[...revealed],visited:[...visited],options:options.map(i=>i.id),lang,error})};
})();
