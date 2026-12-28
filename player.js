'use strict';

// The track list includes durations so that opening a text never downloads its audio.
function audioTime(seconds) {
  const whole=Math.floor(seconds);
  const mins=Math.floor(whole/60);
  const pad=n=>String(n).padStart(2,'0');
  return (mins>=60?Math.floor(mins/60)+':'+pad(mins%60):mins)+':'+pad(whole%60);
}

const cycleRefs=['EN-091','EN-092','EN-093','EN-094','EN-095'];
const cycleTitle='Национальный вопрос и автономия';

function audioContents(ref) {
  const sections=window.recordingSections?.[ref];
  if (!cycleRefs.includes(ref) || !sections) return '';
  const entries=cycleRefs.map(id=>{
    const text='<span>'+esc(refs.get(id).title)+'</span><span>'+audioTime(tracks[id])+'</span>';
    if (id!==ref) return '<a href="#read/'+id+'">'+text+'</a>';
    const jumps=sections.map((s,i)=>'<button type="button" data-start="'+s+'" '+
      'aria-label="Слушать раздел '+(i+1)+' с '+audioTime(s)+'">'+['I','II','III','IV','V'][i]+
      ' <span>'+audioTime(s)+'</span></button>').join('');
    return '<div aria-current="page">'+text+'</div><div class="section-jumps">'+jumps+'</div>';
  }).join('');
  return '<details class="cycle"><summary><span>'+cycleTitle+'</span><span>Статья '+
    (cycleRefs.indexOf(ref)+1)+' из '+cycleRefs.length+'</span></summary>'+
    '<nav aria-label="Статьи цикла и разделы записи">'+entries+'</nav></details>';
}

function attachPlayer(area,ref,seconds) {
  const url='audio/'+encodeURIComponent(ref)+'.mp3';
  const key='audio-'+ref;
  const speeds=[.75,1,1.25,1.5,1.75,2];
  const choices=speeds.map(v=>'<option value="'+v+'">'+String(v).replace('.',',')+'×</option>').join('');
  area.insertAdjacentHTML('afterbegin',
    audioContents(ref)+'<section class="listening" aria-label="Аудиоверсия на русском языке">'+
      '<audio preload="none"></audio>'+
      '<button class="listen" type="button"><span class="play-icon" aria-hidden="true"></span>'+
      '<span><strong>Слушать</strong><small>Синтез речи</small></span></button>'+
      '<div class="timeline'+(seconds>=3600?' long':'')+'"><span class="elapsed"></span>'+
      '<input type="range" min="0" max="'+seconds+'" step="1" value="0" aria-label="Перемотка записи">'+
      '<span>'+audioTime(seconds)+'</span></div>'+
      '<select aria-label="Скорость воспроизведения" title="Скорость воспроизведения">'+choices+'</select>'+
      '<a class="get-audio" download href="'+url+'" aria-label="Скачать MP3" title="Скачать MP3">'+icon('down')+'</a>'+
      '<p role="status" hidden></p>'+
    '</section>');
  const player=$('.listening',area), audio=$('audio',player), button=$('.listen',player);
  const caption=$('strong',button), elapsed=$('.elapsed',player), slider=$('input',player);
  const speed=$('select',player), notice=$('[role=status]',player);
  let position=Number(storage.get(key,0));
  if (!Number.isFinite(position) || position<0 || position>=seconds-1) position=0;
  let lastSaved=position;
  function paint() {
    slider.value=position;
    const time=audioTime(position);
    elapsed.textContent=time;
    slider.setAttribute('aria-valuetext',time+' из '+audioTime(seconds));
    button.classList.toggle('playing',!audio.paused);
    caption.textContent=!audio.paused?'Пауза':position>0?'Продолжить':'Слушать';
  }
  function save() {
    if (lastSaved===position) return;
    storage.set(key,position);
    lastSaved=position;
  }
  function error() {
    notice.hidden=false;
    notice.textContent='Не удалось включить запись. Попробуйте ещё раз или скачайте MP3.';
    paint();
  }
  function setRate() {
    audio.defaultPlaybackRate=audio.playbackRate=Number(speed.value);
  }
  const rate=storage.get('speed',1);
  speed.value=speeds.includes(rate)?rate:1;
  speed.onchange=()=>{setRate();storage.set('speed',Number(speed.value))};
  function seek(value) {
    position=value;
    if (audio.readyState>=1) audio.currentTime=position;
    paint();
  }
  slider.oninput=()=>seek(Number(slider.value));
  slider.onchange=save;
  function play() {
    notice.hidden=true;
    if (!audio.hasAttribute('src') || audio.error) audio.src=url;
    setRate();
    audio.play().catch(e=>{if(e.name!=='AbortError' && player.isConnected) error()});
  }
  button.onclick=()=>audio.paused?play():audio.pause();
  for (const jump of $$('.section-jumps button',area)) jump.onclick=()=>{
    seek(Number(jump.dataset.start));
    save();
    jump.closest('details').open=false;
    button.focus({preventScroll:true});
    player.scrollIntoView({block:'nearest'});
    if (audio.paused) play();
  };
  audio.onloadedmetadata=()=>{
    if (position) audio.currentTime=Math.min(position,audio.duration);
    setRate();
  };
  audio.ontimeupdate=()=>{
    if (audio.readyState<1 || audio.seeking || audio.ended) return;
    position=Math.min(audio.currentTime,seconds);
    if (Math.abs(position-lastSaved)>=5) save();
    paint();
  };
  audio.onplay=paint;
  audio.onpause=()=>{paint();save()};
  audio.onended=()=>{position=0;paint();save()};
  audio.onerror=error;
  window.addEventListener('pagehide',save);
  paint();
  return ()=>{
    save();
    window.removeEventListener('pagehide',save);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  };
}
