'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => Array.from(root.querySelectorAll(selector));
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const fold = s => s.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
const langs = {de:'Немецкий',pl:'Польский',en:'Английский',ru:'Русский',sv:'Шведский',fr:'Французский'};
const base = '';
const {records,books,volumes} = window.edition;
const tracks=window.recordings || {};
const hasAudio=Object.keys(tracks).length>0;
$('.selection-links [href="#collection?audio=1"]').hidden=!hasAudio;
const refs = new Map(records.map(row=>[row.ref,row]));
const home = $('#home'), view = $('#view');
const siteTitle = document.title;
const storage = {
  get(key,fallback) {
    try {return JSON.parse(localStorage.getItem('pss-'+key)) ?? fallback}
    catch {return fallback}
  },
  set(key,value) {
    try {localStorage.setItem('pss-'+key, JSON.stringify(value))}
    catch { $('.saved-link').title = 'Закладки действуют до закрытия страницы' }
  }
};
const saved = new Set([storage.get('saved',[])].flat().filter(id=>refs.has(id)));
const positions = new Map(Object.entries(storage.get('positions',{})).filter(([id])=>saved.has(id)));
let readerSession;
const isText = r => r.hasRu || r.hasSource;
const byDate = (a,b) => a.sort.localeCompare(b.sort);
const day = new Intl.DateTimeFormat('ru',{day:'numeric', month:'long',year:'numeric',timeZone:'UTC'});
const month = new Intl.DateTimeFormat('ru',{month:'long',year:'numeric',timeZone:'UTC'});
function dateLabel(date) {
  if (!date) return 'Без точной даты';
  if (/^\d{4}-\d\d(-\d\d)?$/.test(date) && Number.isFinite(Date.parse(date))) {
    return (date.length===7 ? month : day).format(new Date(date)).replace(/ г\.$/,'');
  }
  return date;
}
function yearLabel(r) {
  return r.date.replace(/^(\d{4})-\d\d.*$/,'$1') || 'Без точной даты';
}
function bookmark(ref) {
  const has = saved.has(ref);
  const title = has ? 'Убрать из закладок' : 'Добавить в закладки';
  return '<button class="bookmark" data-save="'+esc(ref)+'" aria-label="'+title+'" title="'+title+
    '" aria-pressed="'+has+'">'+icon('save')+'</button>';
}
function updateSaved() {
  $('.saved-link').classList.toggle('has',!!saved.size);
  $('.saved-link').setAttribute('aria-label','Закладки'+(saved.size?', '+saved.size:''));
  $$('[data-save]').forEach(button=>{
    const has = saved.has(button.dataset.save);
    button.setAttribute('aria-pressed',String(has));
    button.title = has ? 'Убрать из закладок' : 'Добавить в закладки';
    button.setAttribute('aria-label', button.title);
  });
}

// Reuse a single small texture, including when opening the file without a server.
function paper() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 156;
  const ctx = tile.getContext('2d');
  if (!ctx) return;
  const pixels = ctx.createImageData(156,156);
  for (let i=0;i<pixels.data.length;i+=4) {
    pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = Math.random()*255;
    pixels.data[i+3] = 255;
  }
  ctx.putImageData(pixels,0,0);
  document.documentElement.style.setProperty('--grain','url('+tile.toDataURL()+')');
}
let offset = 0;
function showBooks(step=0) {
  const choices = window.selection;
  offset = (offset+step+choices.length)%choices.length;
  $('#shelf').innerHTML = Array.from({length:5},(_,i)=>{
    const {ref, art, title, stamp} = choices[(offset+i)%choices.length], r = refs.get(ref);
    const url = '#read/'+ref;
    return '<div class="feature" data-entry="'+esc(ref)+'"><a class="book" href="'+url+'" tabindex="-1" aria-hidden="true">'+art+
      '</a><div class="caption"><a href="'+url+'">'+esc(title ?? r.title)+'</a>'+bookmark(ref)+'</div>'+
      '<div class="stamp">'+esc(stamp ?? dateLabel(r.date))+'</div>'+
      (tracks[ref]?'<a class="audio-mark" href="'+url+'">'+icon('listen')+'Слушать · '+
        (ref===cycleRefs[0] && window.recordingSections?'5 статей':audioTime(tracks[ref]))+'</a>':'')+'</div>';
  }).join('');
}
$$('[data-step]').forEach(b=>b.onclick=()=>showBooks(Number(b.dataset.step)));
let touch;
$('#shelf').addEventListener('touchstart',e=>{touch=e.touches.length===1 ? e.touches[0] : null},{passive:true});
$('#shelf').addEventListener('touchend',e=>{
  if (!touch) return;
  const dx = touch.clientX-e.changedTouches[0].clientX;
  if (Math.abs(dx)>50 && Math.abs(dx)>Math.abs(touch.clientY-e.changedTouches[0].clientY)*1.5) showBooks(Math.sign(dx));
  touch = null;
},{passive:true});
$('.random').onclick = () => {
  const choices = records.filter(r=>r.part<mainParts && r.hasRu);
  location.hash = 'read/'+choices[Math.floor(Math.random()*choices.length)].ref;
};
$('.top').onclick=()=>{window.scrollTo(0,0);$('.brand').focus()};
function menu(open) {
  $('.menu').setAttribute('aria-expanded',String(open));
  $('.menu use').setAttribute('href',open?'#i-close':'#i-menu');
  $('#nav').classList.toggle('open',open);
}
$('.menu').onclick = event=>{
  const opening=!$('#nav').classList.contains('open');
  menu(opening);
  if (opening && !event.detail) $('#nav a').focus();
};
document.addEventListener('click',event=>{
  if (!event.target.closest('.menu')) menu(false);
  const save = event.target.closest('[data-save]');
  if (save) {
    const id = save.dataset.save;
    if (saved.has(id)) {
      saved.delete(id);
      if (positions.delete(id)) storage.set('positions',Object.fromEntries(positions));
    } else {
      saved.add(id);
      readerSession?.remember();
    }
    storage.set('saved',[...saved]);
    updateSaved();
    if (location.hash.startsWith('#saved')) drawList();
  }
});
document.addEventListener('keydown',e=>{
  if (e.key==='Escape') {
    if ($('#nav').classList.contains('open')) {menu(false); $('.menu').focus()}
    else if (e.target.matches('input')) e.target.blur();
  }
  if (e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input,select,textarea')) {
    e.preventDefault();
    if ($('#query') && !$('#filters').hidden) $('#query').focus(); else location.hash='search';
  }
});
paper();
showBooks();
updateSaved();

// The same file can be opened locally or served from the project directory.
window.parts = Object.create(null);
const pending = new Map();
function loadPart(number) {
  if (window.parts[number]) return Promise.resolve(window.parts[number]);
  if (pending.has(number)) return pending.get(number);
  const promise = new Promise((resolve,reject)=>{
    const script = document.createElement('script');
    script.src = 'data/part-'+number+'.js';
    script.onload = ()=>window.parts[number] ? resolve(window.parts[number]) : script.onerror();
    script.onerror = ()=>{pending.delete(number); reject(new Error('Не удалось открыть раздел '+volumes[number]))};
    document.head.append(script);
  });
  pending.set(number,promise);
  return promise;
}
function reportError(error) {
  view.innerHTML = '<section class="notice"><h2>'+esc(error.message)+'</h2><p>Проверьте соединение и обновите страницу.</p>'+
    '<a class="under" href="#collection">Все тексты '+icon('right')+'</a></section>';
}
const pages = {collection:'Все тексты',letters:'Письма',volumes:'Тома',about:'Об издании',saved:'Закладки'};
const heading = (title,small='') => '<div class="page-head"><h1>'+esc(title)+'</h1>'+small+'</div>';
const line = (s,link,dir='left') => '<a class="back" href="'+esc(link)+'">'+icon(dir)+esc(s)+'</a>';
const pageURL = (path,params) => '#'+path+(params.size?'?'+params:'');
const mainParts = 11;
const {categories,themes} = window.edition;
const isLetter = r => r.category==='letters';
const recipient = r => r.person || r.addressee || '';
const periods = [
  ['early','До 1900 года',0,1899], ['1900','1900–1904',1900,1904], ['1905','1905–1909',1905,1909],
  ['1910','1910–1913',1910,1913], ['1914','1914–1916',1914,1916], ['1917','1917–1919',1917,1919],
  ['unknown','Без точной датировки']
];
function periodKeys(date) {
  // A work dated 1899/1908 can be found under either year. Never infer a date from the tome.
  const years=(date.match(/\b(?:18|19)\d{2}\b/g)||[]).map(Number);
  if (!years.length) return ['unknown'];
  return periods.filter(([, ,lo,hi])=>years.some(year=>year>=lo && year<=hi)).map(([key])=>key);
}
const periodIndex = new Map(records.map(r=>[r.ref,periodKeys(r.date)]));
const catalogKeys = new Map(records.map(r=>[r.ref,fold([r.title,r.original_title,recipient(r),r.ref,r.id,
  r.country,r.kind,categories[r.category],r.date,dateLabel(r.date),...r.themes.map(t=>themes[t]),...r.topics,
  cycleRefs.includes(r.ref)?cycleTitle:''].join(' '))]));
const extraToggle = (name,checked=false) =>
  '<label class="extras"><input type="checkbox" role="switch" name="'+name+'" value="1"'+(checked?' checked':'')+
  ' aria-label="Включить дополнительные материалы">Включить дополнительные материалы</label>';
const textKeys = new Map();
function matchesText(r,q) {
  if (!textKeys.has(r.ref)) {
    const d = window.parts[r.part][r.ref];
    textKeys.set(r.ref, [fold([d.ru].flat().join('')),fold(d.source)]);
  }
  return textKeys.get(r.ref).find(s=>s.includes(q));
}
function snippet(text,q) {
  const pos = text.indexOf(q);
  const end = pos+q.length;
  const left = Math.max(0,pos-60);
  return (left?'…':'')+esc(text.slice(left,pos))+'<mark>'+esc(text.slice(pos,end))+'</mark>'+
    esc(text.slice(end,end+90))+(text.length>end+90?'…':'');
}
function select(key,label,choices,params) {
  return '<label class="filter"><span>'+label+'</span><select name="'+key+'" aria-label="'+label+'">'+
    choices.map(([k,t])=>'<option value="'+esc(k)+'"'+(String(k)===params.get(key)?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
}
const options = (data,get) => [...new Set(data.map(get).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru')).map(k=>[k,k]);
let page='home', params=new URLSearchParams(), revision=0, timer, results=[], fromList='', listScroll=0;
function listPage() {
  const letters = page==='letters', marks=page==='saved';
  const baseRows = letters ? records.filter(isLetter) : records;
  // Old shared links can identify a former kind that now maps to a single category.
  if (!letters && params.has('kind') && !params.has('category')) {
    const mapped=new Set(baseRows.filter(r=>r.kind===params.get('kind')).map(r=>r.category));
    if (mapped.size===1) params.set('category',[...mapped][0]);
  }
  const tomeRows = baseRows.filter(r=>r.part<mainParts);
  const oldPart = Number(params.get('part'));
  const direct = Number.isInteger(oldPart) && oldPart>=mainParts && oldPart<volumes.length;
  const extras = marks || direct || params.get('extra')==='1';
  const section = direct ? String(oldPart) : params.get('supplement');
  const parts = volumes.slice(0,mainParts).map((_,i)=>[i,'Том '+(i+1)])
    .filter(([i])=>tomeRows.some(r=>r.part===i));
  const supplements = volumes.slice(mainParts).map((name,i)=>[i+mainParts,name.split(' · ')[1]])
    .filter(([i])=>baseRows.some(r=>r.part===i));
  const placeholder = letters?'Адресат, место, название или год':'Название, тема, год или фраза';
  const deep = params.get('full')==='1';
  const filters = [
    letters ? select('person','Адресат',[['','Все адресаты']],params) :
      select('category','Категория',[['','Все категории'],...Object.entries(categories)],params),
    select('theme','Тема',[['','Все темы'],...Object.entries(themes).sort((a,b)=>a[1].localeCompare(b[1],'ru'))],params),
    select('period','Период',[['','Все периоды'],...periods],params),
    select('part','Том',[['','Все тома'],...parts],params),
    select('lang','Язык оригинала',[['','Все языки'],...options(baseRows,r=>r.lang).map(([v])=>[v,langs[v]])],params)
  ];
  view.innerHTML = heading(pages[page])+'<div class="part-info" hidden></div>'+
    '<form id="filters" role="search"><div class="query">'+icon('search')+
    '<input name="q" id="query" type="search" autocomplete="off" maxlength="160" placeholder="'+placeholder+
    '" aria-label="Поисковый запрос" value="'+esc(params.get('q'))+'">'+
    '<label class="full"><input type="checkbox" name="full" value="1"'+(deep?' checked':'')+'>Искать также в переводах и оригиналах</label></div>'+
    '<div class="filter-row">'+filters.join('')+'<button type="button" class="reset">Сбросить</button></div>'+
    (marks ? '' : '<div class="scope">'+extraToggle('extra',extras)+
      select('supplement','Область поиска',[['','Все материалы'],['only','Только дополнительные'],...supplements],
        new URLSearchParams({supplement:section||''}))+
      (hasAudio?'<label class="extras"><input type="checkbox" role="switch" name="audio" value="1"'+
        (params.get('audio')==='1'?' checked':'')+'>С аудиоверсией</label>':'')+'</div>')+'</form>'+
    '<div class="result-bar"><output aria-live="polite"></output>'+
    select('order','Порядок',[['',marks?'Сначала добавленные недавно':'По дате'],['new','Сначала поздние'],['title','По алфавиту']],params)+
    '</div><div id="results"></div><div id="more"></div>';
  const filtersForm = $('#filters');
  const fields = filtersForm.elements;
  // Keep the native picker and let the visible selection wrap on narrow screens.
  const pickers=$$('select', filtersForm);
  for (const picker of pickers) {
    picker.insertAdjacentHTML('afterend','<span aria-hidden="true" class="chosen"></span>');
  }
  function showChoices() {
    for (const picker of pickers) picker.nextElementSibling.textContent=picker.selectedOptions[0].textContent;
  }
  function setScope(enabled,person) {
    if (marks) return;
    fields.extra.checked=enabled;
    fields.supplement.closest('label').hidden=fields.supplement.disabled=!enabled;
    if (enabled) fields.part.value='';
    else fields.supplement.value='';
    if (letters) {
      const current=person ?? fields.person.value;
      const people=options(enabled?baseRows:tomeRows,recipient);
      fields.person.replaceChildren(new Option('Все адресаты',''),...people.map(([v])=>new Option(v,v,false,v===current)));
    }
  }
  setScope(extras,params.get('person'));
  showChoices();
  function change(wait) {
    const data = new FormData(filtersForm);
    params = new URLSearchParams();
    for (const [k,v] of data) if (v.trim()) params.set(k,v.trim());
    if ($('[name=order]').value) params.set('order',$('[name=order]').value);
    history.replaceState(null,'',pageURL(page,params));
    clearTimeout(timer);
    ++revision;
    if (wait) timer=setTimeout(drawList,140); else drawList();
  }
  $('#query').oninput=()=>change(true);
  filtersForm.onsubmit=e=>{e.preventDefault(); change(false)};
  filtersForm.onchange=e=>{
    if (e.target.id==='query') return;
    if (e.target===fields.extra) setScope(fields.extra.checked);
    if (e.target===fields.part && fields.part.value) setScope(false);
    showChoices();
    change(false);
  };
  $('[name=order]').onchange=()=>change(false);
  $('.reset').onclick=()=>{
    params = new URLSearchParams(fields.full.checked ? 'full=1' : '');
    history.replaceState(null,'',pageURL(page,params));
    listPage();
    $('#query').focus();
  };
  drawList();
}
async function drawList() {
  clearTimeout(timer);
  const token=++revision, q=fold($('#query').value), deep=q && $('[name=full]').checked;
  const status=$('.result-bar output');
  const field = key => $('#filters [name='+key+']')?.value || '';
  const part=field('part'), person=field('person'), category=field('category'), lang=field('lang');
  const period=field('period'), theme=field('theme'), order=$('[name=order]').value;
  const marks = page==='saved', letters=page==='letters';
  const extra = marks || $('#filters [name=extra]').checked;
  const supplement=extra ? field('supplement') : '';
  const target=supplement && supplement!=='only' ? supplement : part;
  showPartInfo(target);
  $('#filters').hidden=marks && !saved.size;
  $('.result-bar').hidden=marks && !saved.size;
  const candidates = marks ? [...saved].reverse().map(ref=>refs.get(ref)) : records;
  const audioOnly=$('#filters [name=audio]')?.checked;
  let found = candidates.filter(r=>(!letters || isLetter(r)) &&
    (!audioOnly || tracks[r.ref]) &&
    (extra || r.part<mainParts) && (supplement!=='only' || r.part>=mainParts) &&
    (target==='' || String(r.part)===target) && (!category || r.category===category) &&
    (!theme || r.themes.includes(theme)) && (!period || periodIndex.get(r.ref).includes(period)) &&
    (!lang || r.lang===lang) && (!person || recipient(r)===person));
  const excerpts = new Map();
  if (deep) {
    status.textContent='Поиск в текстах…';
    try {
      await Promise.all([...new Set(found.map(r=>r.part))].map(loadPart));
      if (token!==revision) return;
      const keep=[];
      for (let i=0;i<found.length;i++) {
        const r=found[i];
        if (catalogKeys.get(r.ref).includes(q)) keep.push(r);
        else {
          const hit = matchesText(r,q);
          if (hit) {keep.push(r); excerpts.set(r.ref,snippet(hit,q))}
        }
        if (i%80===79) {
          await new Promise(resolve=>setTimeout(resolve,0));
          if (token!==revision) return;
        }
      }
      found = keep;
    } catch (e) {if (token===revision) reportError(e);return}
  } else if (q) found=found.filter(r=>catalogKeys.get(r.ref).includes(q));
  if (order==='title') found.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
  else if (order==='new') found.sort((a,b)=>byDate(b,a));
  else if (!marks) found.sort(byDate);
  if (q) found.sort((a,b)=>Number(excerpts.has(a.ref))-Number(excerpts.has(b.ref)));
  results=found;
  status.textContent='Найдено '+found.length.toLocaleString('ru');
  const area=$('#results'), more=$('#more');
  more.innerHTML='';
  if (!found.length) {
    const empty = marks && !saved.size;
    area.innerHTML='<div class="notice"><h2>'+(empty?'Здесь будут ваши закладки':'Ничего не найдено')+
      '</h2><p>'+(empty?'Нажмите на значок закладки рядом с названием текста. Закладки сохраняются в этом браузере.':
        deep?'Измените запрос или сбросьте фильтры.':'Измените запрос или включите поиск в переводах и оригиналах.')+'</p>'+
      (empty?'<a class="under" href="#collection">В собрание '+icon('right')+'</a>':'')+'</div>';
    return;
  }
  let shown=0;
  area.innerHTML='';
  function moreRows(n) {
    const subset=found.slice(shown,shown+n);
    area.insertAdjacentHTML('beforeend',subset.map(r=>{
      const hit=excerpts.get(r.ref);
      const place=marks && !hit && positions.get(r.ref);
      const path='#read/'+r.ref+(hit?'?hit='+encodeURIComponent(q):place?'?resume=1':'');
      const locationLabel=r.part<mainParts ? 'Том '+(r.part+1) : r.volume.split(' · ')[1];
      const detail=[place?'Продолжить с '+Math.round(place.ratio*100)+'%':'',
        cycleRefs.includes(r.ref) && !r.title.includes(cycleTitle)?cycleTitle:categories[r.category],locationLabel,
        langs[r.lang],!isText(r)?'Без текста':!r.hasRu?'Только источник':'',
        tracks[r.ref]?'Аудио '+audioTime(tracks[r.ref]):''].filter(Boolean).join(' · ');
      return '<div class="result" data-entry="'+esc(r.ref)+'"><a href="'+esc(path)+'"><span class="time">'+esc(dateLabel(r.date))+'</span>'+
        '<span class="result-name">'+esc(r.title)+'<small>'+esc(detail)+'</small>'+(hit?'<span class="excerpt">'+hit+'</span>':'')+'</span>'+
        '</a>'+bookmark(r.ref)+'</div>';
    }).join(''));
    shown+=subset.length;
    more.innerHTML=shown<found.length?'<button class="under">Показать ещё '+icon('right')+'</button>':'';
    if (more.firstElementChild) more.firstElementChild.onclick=()=>{
      const first=shown;
      moreRows(30);
      area.children[first].querySelector('a').focus({preventScroll:true});
      params.set('limit',String(shown));
      history.replaceState(null,'',pageURL(page,params));
    };
  }
  moreRows(Math.max(30,Number(params.get('limit'))||0));
  if (location.hash===fromList && listScroll) {
    window.scrollTo(0,listScroll);
    listScroll=0;
  }
}

function fileLinks(book) {
  if (!book) return '';
  return '<a href="'+base+'books/'+esc(book.pdf)+'" target="_blank" rel="noopener" title="Открыть PDF в новой вкладке">PDF '+icon('ext')+'</a>'+
    '<a href="'+base+'books/'+esc(book.epub)+'" download title="Скачать EPUB">EPUB '+icon('down')+'</a>';
}
function showPartInfo(part) {
  const info=$('.part-info');
  if (info.dataset.part===part) return;
  info.dataset.part=part;
  info.hidden=part==='' || page!=='collection';
  const volume=volumes[part];
  const name=info.hidden ? pages[page] : volume;
  $('.page-head h1',view).textContent=name;
  $('.page-head',view).classList.toggle('part-name',!info.hidden);
  document.title=name+' — Роза Люксембург';
  const book=books.find(b=>b.volume===volume);
  info.innerHTML=info.hidden ? '' : line('К томам','#volumes')+
    (book ? '<div class="files"><small>В подборке '+book.count+'</small>'+fileLinks(book)+'</div>':'');
}
function setupVolumes() {
  const rack=$('#rack'), list=$('.volume-list');
  const spans=['до 1900','1900–1904','1905–1909','1910–1913','1914–1916','1917–1919','до 1905','1905–1914','1915–1919','без даты','без даты'];
  const types=['Сочинения','Письма','Сочинения'];
  rack.innerHTML=volumes.slice(0,mainParts).map((v,i)=>{
    const type=i<6?0:i<10?1:2;
    return '<a class="spine binding-'+type+'" href="#collection?part='+i+'" aria-label="'+esc(v)+'" data-tome="'+(i+1)+'">'+
      '<span class="gilt"><span class="imprint">Роза<br>Люксембург</span>'+
      '<span class="serial"><span>Том</span> <b>'+(i+1)+'</b></span>'+
      '<span class="period"><span>'+types[type]+'</span><span>'+spans[i]+'</span></span>'+
      '</span></a>';
  }).join('');
  const links = volumes.map((volume,i)=>{
    const [label,years] = volume.split(' · ');
    const book = books.find(b=>b.volume===volume);
    const total = records.filter(r=>r.part===i).length;
    const url = '#collection?part='+i;
    const files = fileLinks(book);
    return '<div class="volume" data-part="'+i+'"><a href="'+url+'"><span>'+esc(label)+'</span>'+esc(years)+icon('ext')+'</a>'+
      '<span>Записей в каталоге — '+total+(book?'<small>В книге — '+book.count+'</small>':'')+
      '</span><div class="files">'+files+'</div></div>';
  });
  list.innerHTML=links.slice(0,mainParts).join('')+extraToggle('volumeExtras')+
    '<div class="extra-volumes" hidden>'+links.slice(mainParts).join('')+'</div>';
  $('[name=volumeExtras]',list).onchange=e=>$('.extra-volumes',list).hidden=!e.target.checked;
  const switchLayout=mode=>{
    rack.hidden=mode==='list';
    list.hidden=!rack.hidden;
    $$('[data-layout]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.layout===mode)));
  };
  $$('[data-layout]').forEach(button=>button.onclick=()=>{
    storage.set('layout',button.dataset.layout);
    switchLayout(button.dataset.layout);
  });
  switchLayout(storage.get('layout','shelf'));
}
function about() {
  view.innerHTML = heading('Об издании')+
    '<div class="about"><div><p class="lead">Мы, редакция «Левых», решили заняться составлением и переводом на русский язык полного собрания сочинений Розы Люксембург.</p>'+
    '<p class="description">Это рабочая редакция собрания. Сверка переводов продолжается. Здесь можно читать переводы и сравнивать их с источниками.</p>'+
    (hasAudio?'<p><a href="#collection?audio=1">Аудиоверсии избранных текстов</a> можно слушать на сайте или скачать в MP3. '+
      'Для озвучки русских переводов мы использовали синтез речи <a href="https://github.com/snakers4/silero-models" target="_blank" rel="noopener noreferrer">Silero</a>.</p>':'')+
    '<p class="contact">С предложениями пишите <a href="https://t.me/left_list" target="_blank" rel="noopener noreferrer">в сообщения канала «Левые»</a>.</p></div>'+
    '<aside><figure><img src="assets/pinkau.jpg" alt="Роза Люксембург"><figcaption>Роза Люксембург. Портрет работы Карла Пинкау</figcaption></figure>'+
    '<nav aria-label="Материалы издания"><a href="#volumes">Тома'+icon('right')+'</a>'+
    '<a href="#collection">Все тексты'+icon('right')+'</a></nav></aside></div>';
}
function apparatus(r,d) {
  const hasLink=/^https?:\/\/[^\s]+$/i.test(d.url);
  const source=hasLink ? '<a href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer">'+
    esc(d.location || 'Открыть источник')+' ↗</a>' : esc([d.location,d.url].filter(Boolean).join(' · '));
  const fields = [['Том или раздел',esc(r.volume)],['Язык источника',esc(langs[r.lang]||r.lang)],
    ['Адресат',esc(recipient(r))],['Место',esc(r.country)],['Публикация',esc(d.imprint)],['Источник',source],
    ['Примечания',d.notes.map(esc).join('<br>')]];
  return '<details class="notes"><summary>Об этом тексте и его источниках</summary><dl>'+
    fields.filter(([,v])=>v).map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl></details>';
}
// Preserve emphasis in the edition and mark the first match even across line breaks.
function passage(parts,query) {
  let start=-1,end=-1;
  if (query) {
    const pattern=query.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replaceAll('е','[её]').replaceAll(' ','\\s+');
    const hit=new RegExp(pattern,'iu').exec(parts.join(''));
    if (hit) {start=hit.index;end=start+hit[0].length}
  }
  let offset=0;
  return parts.map((p,i)=>{
    const a=Math.max(0,start-offset),b=Math.min(p.length,end-offset);
    let s = a<b ? esc(p.slice(0,a))+'<mark>'+esc(p.slice(a,b))+'</mark>'+esc(p.slice(b)):esc(p);
    offset+=p.length;
    return i%2?'<em>'+s+'</em>':s;
  }).join('');
}
async function read(r) {
  const token=revision;
  const back=fromList || '#collection?part='+r.part;
  const backTitle=pages[back.slice(1).split('?')[0]] || 'На главную';
  const neighbors=results.includes(r)?results:records.filter(other=>other.part===r.part);
  const index=neighbors.indexOf(r);
  const prev = neighbors[index-1], next=neighbors[index+1];
  const includeExtra=r.part>=mainParts ? '&extra=1' : '';
  const topics=r.themes.map(t=>[themes[t],'theme='+t]);
  const broad=new Set(topics.map(([title])=>fold(title)));
  for (const tag of new Set(r.topics.filter(Boolean))) {
    if (!broad.has(fold(tag))) topics.push([tag,'q='+encodeURIComponent(tag)]);
  }
  const limit=matchMedia('(max-width:760px)').matches ? 3 : 6;
  const tags=topics.map(([topic,query],i)=>
    '<a href="'+esc('#collection?'+query+includeExtra)+'"'+(i>=limit?' hidden':'')+'>'+esc(topic)+'</a>').join('')+
    (topics.length>limit?'<button aria-expanded="false">Все темы ('+topics.length+')</button>':'');
  const turn='<nav class="turn" aria-label="Навигация по текстам">'+line(backTitle,back)+
    (prev?line('Назад','#read/'+prev.ref):'')+(next?line('Далее','#read/'+next.ref,'right'):'')+'</nav>';
  view.innerHTML='<article class="reader"><div class="reader-head">'+turn+
    '<div class="subline"><a href="#collection?part='+r.part+'">'+esc(r.volume)+'</a></div>'+
    '<h1>'+esc(r.title)+'</h1>'+(r.original_title && r.original_title!==r.title ? '<p class="original">'+esc(r.original_title)+'</p>':'')+
    '<p class="byline">'+esc(dateLabel(r.date))+' · <a href="'+esc('#collection?category='+r.category+includeExtra)+'">'+
    esc(categories[r.category])+'</a>'+[recipient(r),r.country].filter(Boolean).map(s=>' · '+esc(s)).join('')+'</p>'+
    (tags?'<div class="tags">'+tags+'</div>':'')+'</div><div id="reading" aria-busy="true">Открываем текст…</div>'+
    '<nav class="neighbors" aria-label="Соседние записи">'+(prev?line(prev.title,'#read/'+prev.ref):'<span></span>')+
    (next?line(next.title,'#read/'+next.ref,'right'):'')+'</nav></article>';
  const showTopics=$('.tags button');
  if (showTopics) showTopics.onclick=()=>{
    const expand=showTopics.getAttribute('aria-expanded')!=='true';
    const firstHidden=$('.tags a[hidden]');
    $$('.tags a').forEach((a,i)=>a.hidden=!expand && i>=limit);
    showTopics.setAttribute('aria-expanded',String(expand));
    showTopics.textContent=expand?'Свернуть темы':'Все темы ('+topics.length+')';
    if (expand) firstHidden?.focus({preventScroll:true});
    else showTopics.scrollIntoView({block:'nearest'});
  };
  const d=(await loadPart(r.part))[r.ref];
  if (token!==revision) return;
  const area=$('#reading');
  const dual=r.hasRu && r.hasSource;
  const modes=[['ru','Русский'],['src','Источник'],['both','Оба текста']].filter(([key])=>dual || key===(r.hasRu?'ru':'src'));
  const query=fold((params.get('hit')||'').slice(0,160));
  let size=Number(storage.get('size',21)) || 21;
  const readerModes=modes.map(([key,title])=>'<button data-mode="'+key+'">'+title+'</button>').join('');
  area.innerHTML = (isText(r)?
    '<div class="tools"><div class="modes">'+readerModes+'</div><div class="scale">'+
    '<button aria-label="Уменьшить шрифт" data-size="-1">А−</button><button aria-label="Увеличить шрифт" data-size="1">А+</button></div>'+
    bookmark(r.ref)+'</div><div class="columns"></div>':
    '<div class="notice">В этой сборке есть только сведения о тексте.</div>')+apparatus(r,d);
  area.removeAttribute('aria-busy');
  if (!isText(r)) return;
  const stopAudio=tracks[r.ref] && attachPlayer(area,r.ref,tracks[r.ref]);
  const columns=$('.columns');
  if (r.hasRu) {
    const parts=[d.ru].flat();
    if (parts[0]?.startsWith(r.title+'\n')) parts[0]=parts[0].slice(r.title.length+1).trimStart();
    columns.innerHTML='<h2 class="column-label ru">Русский текст</h2><section class="prose ru" aria-label="Русский текст">'+passage(parts,query)+'</section>';
  }
  if (r.hasSource) columns.insertAdjacentHTML('beforeend','<h2 class="column-label src">Текст источника · '+esc(langs[r.lang]||r.lang)+'</h2>'+
    '<section class="prose src" lang="'+esc(r.lang)+'" aria-label="Источник">'+passage([d.source],query)+'</section>');
  function changeSize(n) {
    size=Math.max(16,Math.min(32,n));
    columns.style.setProperty('--size',size+'px');
    $('[data-size="-1"]').disabled=size<=16;
    $('[data-size="1"]').disabled=size>=32;
    storage.set('size',size);
  }
  function show(mode) {
    columns.className='columns '+mode;
    $$('.prose',columns).forEach(col=>col.tabIndex=mode==='both'?0:-1);
    $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
  }
  // Store the relative position only for bookmarked, single-column readings.
  const tools=$('.tools');
  function position() {
    const box=columns.getBoundingClientRect();
    if (columns.classList.contains('both') || !box.height) return 0;
    return Math.max(0,Math.min(1,(tools.offsetHeight+18-box.top)/box.height));
  }
  function jump(ratio) {
    const box=columns.getBoundingClientRect();
    window.scrollBy(0,box.top+ratio*box.height-tools.offsetHeight-18);
  }
  function remember() {
    if (!saved.has(r.ref) || !columns.isConnected) return;
    const ratio=position();
    if (ratio*columns.offsetHeight<80) return;
    positions.set(r.ref,{ratio,mode:columns.classList.contains('src')?'src':'ru'});
    storage.set('positions',Object.fromEntries(positions));
  }
  let delayed;
  function onScroll() {
    tools.style.setProperty('--read',position());
    if (!saved.has(r.ref)) return;
    clearTimeout(delayed);
    delayed=setTimeout(remember,260);
  }
  readerSession={remember,close() {
    stopAudio?.();
    remember();
    clearTimeout(delayed);
    window.removeEventListener('scroll',onScroll);
    window.removeEventListener('pagehide',remember);
  }};
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('pagehide',remember);
  $$('[data-size]').forEach(b=>b.onclick=()=>{
    const ratio=position();
    changeSize(size+Number(b.dataset.size));
    if (ratio>0) jump(ratio);
  });
  $$('[data-mode]').forEach(b=>b.onclick=()=>{
    const ratio=position();
    const mode=b.dataset.mode;
    if (mode==='both') remember();
    show(mode);
    if (ratio>0 && mode!=='both') jump(ratio);
    if (mode==='both') {
      for (const col of $$('.prose')) col.scrollTop=ratio*col.scrollHeight;
      if (ratio>0) tools.scrollIntoView();
    }
    onScroll();
  });
  changeSize(size);
  show(!r.hasRu || ($('.src mark')&&!$('.ru mark')) ? 'src':'ru');
  const place=params.has('resume') && positions.get(r.ref);
  if (place && modes.some(([mode])=>mode===place.mode)) {
    show(place.mode);
    await document.fonts.ready;
    if (token===revision) jump(place.ratio);
  } else if (query) $('.columns mark')?.scrollIntoView({block:'center'});
}
const lists = ['collection','letters','saved'];
function route(event) {
  const last=page, path=location.hash.slice(1);
  if (path==='content') {$('#content').focus(); return}
  readerSession?.close();
  readerSession=undefined;
  clearTimeout(timer);
  ++revision;
  const [routePath,args]=path.split('?');
  let [key,id]=routePath.split('/');
  params=new URLSearchParams(args);
  const searching=key==='search';
  if (searching) {
    key='collection';
    if (!params.has('full')) params.set('full','1');
    history.replaceState(null,'',pageURL(key,params));
  }
  page=key==='read' && refs.has(id)?key:Object.hasOwn(pages,key)?key:'home';
  if (page==='read' && last!=='read') {
    fromList = lists.includes(last) && event?.oldURL ? new URL(event.oldURL).hash : last==='home' && event ? '#home' : '';
    listScroll = window.scrollY;
  }
  if (page!=='read' && !lists.includes(page)) results=[];
  menu(false);
  $$('.bar a').forEach(a=>{
    if (a.hash==='#'+page && page!=='home') a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  home.hidden=page!=='home';
  $('#volumes').hidden=page!=='volumes';
  view.hidden=!home.hidden || page==='volumes';
  const title=page==='read'?refs.get(id).title:pages[page];
  document.title=title?title+' — Роза Люксембург':siteTitle;
  view.innerHTML='';
  if (event) $('#content').focus({preventScroll:true});
  window.scrollTo(0,0);
  if (lists.includes(page)) {
    listPage();
    if (searching) $('#query').focus({preventScroll:true});
  }
  else if (page==='read') {
    const token=revision;
    read(refs.get(id)).catch(e=>{if(token===revision)reportError(e)});
  }
  else if (page==='volumes') {
    $('#library-title').focus({preventScroll:true});
  }
  else if (page==='about') about();
  else if (last==='read' && fromList==='#home') window.scrollTo(0,listScroll);
}
history.scrollRestoration='manual';
window.addEventListener('hashchange',route);
$('.skip').onclick=e=>{e.preventDefault();$('#content').focus()};
setupVolumes();
route();
