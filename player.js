'use strict';

// The track list includes durations so that opening a text never downloads its audio.
function audioTime(seconds) {
  const whole=Math.floor(seconds);
  return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
}

function attachPlayer(area,ref,seconds) {
  const url='audio/'+encodeURIComponent(ref)+'.mp3';
  const key='audio-'+ref;
  const speeds=[.75,1,1.25,1.5,1.75,2];
  const choices=speeds.map(v=>'<option value="'+v+'">'+String(v).replace('.',',')+'×</option>').join('');
  area.insertAdjacentHTML('afterbegin',
    '<section class="listening" aria-label="Аудиоверсия на русском языке">'+
      '<audio preload="none"></audio>'+
      '<button class="listen" type="button"><span class="play-icon" aria-hidden="true"></span>'+
      '<span><strong>Слушать</strong><small>Синтез речи</small></span></button>'+
      '<div class="timeline"><span class="elapsed"></span>'+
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
  slider.oninput=()=>{
    position=Number(slider.value);
    if (audio.readyState>=1) audio.currentTime=position;
    paint();
  };
  slider.onchange=save;
  button.onclick=()=>{
    if (!audio.paused) {audio.pause();return}
    notice.hidden=true;
    if (!audio.hasAttribute('src') || audio.error) audio.src=url;
    setRate();
    audio.play().catch(e=>{if(e.name!=='AbortError' && player.isConnected) error()});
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
