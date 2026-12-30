'use strict';
window.editionTexts=Object.create(null);
const {groups:editionGroups,versions:editions}=window.editionIndex;
const editionRequests=new Map();
const workOf=id=>editionGroups[id]||id;
const deliveredFor=id=>editions.filter(v=>v.ref===id);
function editionFile(id) {
  if(window.editionTexts[id])return Promise.resolve(window.editionTexts[id]);
  if(!editionRequests.has(id))editionRequests.set(id,new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='editions/'+id+'.js';
    script.onerror=()=>{editionRequests.delete(id);reject(Error('Не удалось открыть выбранную редакцию.'))};
    script.onload=()=>window.editionTexts[id]?resolve(window.editionTexts[id]):script.onerror();
    document.head.append(script);
  }));
  return editionRequests.get(id);
}
async function editionHit(r,q) {
  for(const entry of deliveredFor(r.ref)) {
    if(!textKeys.has(entry.id)) {
      const t=document.createElement('template');
      t.innerHTML=await editionFile(entry.id);
      textKeys.set(entry.id,fold(t.content.textContent));
    }
    const s=textKeys.get(entry.id);
    if(s.includes(q))return {id:entry.id,text:s};
  }
}
function oldEdition(row,d) {
  const id=row.ref;
  let label='Русский текст',source='',url='',kind='version';
  if(['RL-020','RL-021'].includes(id)) {
    label='Исторический перевод · 1934';
    source='Под редакцией Ш. Дволайцкого. Переводчик не указан. 5-е издание, Москва — Ленинград, 1934. Том '+(id==='RL-020'?'I':'II')+'.';
    url='https://trst.narod.ru/rl/00.htm';
  } else if(id==='RL-022'||id==='RL-022.ru.01') {
    label=id==='RL-022'?'Перевод 1960 года · с вычиткой':'Перевод 1960 года · распознавание';
    source=(id==='RL-022'?'Выборочно вычитано. ':'Исходное распознавание того же издания. Возможны ошибки. ')+
      'Соцэкгиз, 1960. Переводчик не указан. С немецким изданием сверила Л. Р. Миськевич. Редакторы В. Чехутова и С. Нижняя. Примечания И. Д. Лаптева.';
    url='https://nlr.ru/domplekhanova/dep/artupload/dp/article/70/NA58897.pdf';
  } else {
    const note=d.notes.find(v=>v.startsWith('Русская версия — '))?.slice(17)||'';
    const alt=editionGroups[id];
    source=alt?d.imprint:note;
    if(/tasks\/|\.(?:json|md)\b/.test(source))source='';
    if(alt && /^https:\/\//.test(d.url))url=d.url;
    const year=source.match(/\b(?:18|19|20)\d{2}\b/g)?.at(-1);
    const author=d.notes.map(n=>n.match(/(?:^|\. )(Перевод (?:[А-ЯЁ]\. ?){1,2}[А-ЯЁ][а-яё-]+(?: и (?:[А-ЯЁ]\. ?){1,2}[А-ЯЁ][а-яё-]+)?\.)/u)?.[1]).find(Boolean);
    if(author && !source.includes(author))source=author+' '+source;
    label=id.startsWith('PR-')?'Издание 1920 года':id.includes('-journal')?'«Новый мир» · 1979':
      id.includes('-archive')?'Архивная редакция':id.startsWith('RS-')?'Историческая публикация':
      alt?'Вариант для сравнения':year?'Издание '+year+' года':'Текст собрания';
    if(alt && year && !label.includes(year))label+=' · '+year;
    if(alt && label.startsWith('Вариант') && year)label='Издание '+year+' года';
    if(alt && !year && label.startsWith('Вариант'))label='Другая редакция';
    if(/(?:отрывок|фрагмент|купюры|начало раздела)/i.test(d.notes[0]||''))label+=' · фрагмент';
  }
  return {id,label,source,url,d,row,kind};
}
function editionName(v) {
  if(!v.meta)return v.label;
  const m=v.meta;
  return (m.preview?'Предварительная · ':'')+m.label+(m.date?' · '+m.date:'');
}
function editionInfo(v) {
  const m=v.meta;
  const kind={translation:'Самостоятельный перевод',revision:'Исправленная редакция',version:''};
  const source=m?[m.preview?'Без редакционной приёмки.':'',m.kind==='revision'&&m.source.startsWith('Исправленная редакция')?'':kind[m.kind],
    m.translator?'Переводчик — '+m.translator:'',m.editor?'Редактор — '+m.editor:'',m.year,m.source,m.limits].filter(Boolean).join(' '):v.source;
  return esc(source)+(v.url?' <a href="'+esc(v.url)+'" target="_blank" rel="noopener noreferrer">Источник ↗</a>':'');
}
function markEdition(node,q) {
  if(!q)return;
  const pattern=q.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&').replaceAll('е','[её]').replaceAll(' ','\\s+');
  const match=new RegExp(pattern,'iu').exec(node.textContent);
  if(!match)return;
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),chunks=[];
  let start=match.index,end=start+match[0].length,n;
  while((n=walker.nextNode()) && end>0) {
    if(n.length>start && n.length)chunks.push([n,Math.max(0,start),Math.min(n.length,end)]);
    start-=n.length;end-=n.length;
  }
  for(const [t,i,j] of chunks) {
    const range=document.createRange();
    range.setStart(t,i);range.setEnd(t,j);
    range.surroundContents(document.createElement('mark'));
  }
}
async function mountEditions(r,d,token) {
  const playVersion=audioIntent===r.ref;
  audioIntent='';
  const root=workOf(r.ref),area=$('#reading'),query=fold((params.get('hit')||'').slice(0,160));
  const rows=records.filter(x=>workOf(x.ref)===root);
  const versions=deliveredFor(root).map(meta=>({id:meta.id,meta}));
  await Promise.all(rows.map(x=>loadPart(x.part)));
  if(token!==revision)return;
  const baseRow=refs.get(root)||r;
  const original=r.hasSource?r:baseRow.hasSource?baseRow:null;
  const originalData=original && window.parts[original.part][original.ref];
  const sourceIsTranslation=/перевод с|перевод по/i.test(originalData?.imprint||'');
  const langsLabel=original?(sourceIsTranslation?'Текст источника':'Оригинал')+' · '+(langs[original.lang]||original.lang):'';
  const src=original && {id:'src-'+original.ref,label:langsLabel,row:original,d:originalData};
  for(const x of [baseRow,...rows.filter(y=>y!==baseRow)]) {
    if(x.hasRu)versions.push(oldEdition(x,window.parts[x.part][x.ref]));
  }
  const labels=versions.map(editionName);
  versions.forEach((v,i)=>{
    if(!v.meta && labels.indexOf(labels[i])!==labels.lastIndexOf(labels[i]))v.label+=' · '+v.id;
  });
  const byId=id=>versions.find(v=>v.id===id);
  const primary=versions.find(v=>v.meta&&!v.meta.preview)||byId(root)||versions[0];
  const key='edition-'+root,place=params.has('resume') && positions.get(r.ref);
  const direct=r.ref!==root||query||params.has('audio')||playVersion||(place&&!place.edition);
  let chosen=byId(params.get('edition'))||byId(place?.edition)||byId(direct?r.ref:storage.get(key,''))||primary;
  if(params.get('preview')==='1')chosen=versions.find(v=>v.meta?.preview)||chosen;
  let other=byId(place?.second)||byId(storage.get('pair-'+root,''));
  if(!other || other===chosen)other=versions.find(v=>v!==chosen);
  const modes=[['ru','Русский',chosen],['src',sourceIsTranslation?'Источник':'Оригинал',src],['both','Оба текста',src&&chosen],['compare','Сравнить',other]].filter(x=>x[2]);
  const defaultMode=(!chosen || (!r.hasRu && src && !chosen.meta && !params.has('edition')))?'src':'ru';
  let mode=modes.some(([m])=>m===place?.mode)?place.mode:defaultMode;
  if(params.get('mode')==='compare' && other)mode='compare';
  let size=Number(storage.get('size',21))||21, sync=storage.get('sync',true);
  let stopAudio,alignment,delayed,frame,epoch=0,live=false,active=0;
  let panes=[],shown=[],leader=null;
  if(!modes.length){
    area.innerHTML='<div class="notice">В этой сборке есть только сведения о тексте.</div>'+apparatus(r,d);
    area.removeAttribute('aria-busy');return;
  }
  const multi=versions.length>1;
  area.innerHTML='<div class="edition-picker"></div><div class="edition-meta"></div><div class="sound-slot"></div>'+
    '<div class="tools"><div class="modes">'+modes.map(([m,t])=>'<button data-mode="'+m+'"'+
      (m==='compare'?' title="Сравнить две русские версии"':'')+'>'+t+'</button>').join('')+
    '</div><div class="scale"><button aria-label="Уменьшить шрифт" data-size="-1">А−</button>'+
    '<button aria-label="Увеличить шрифт" data-size="1">А+</button></div>'+bookmark(r.ref)+
    '<label class="lock" hidden><input type="checkbox" role="switch"> Вместе</label></div>'+
    '<div class="align-info" hidden></div><div class="columns"></div><div class="apparatus"></div>';
  const columns=$('.columns'),tools=$('.tools'),picker=$('.edition-picker'),details=$('.edition-meta'),
    sound=$('.sound-slot'),lock=$('.lock'),info=$('.align-info');
  const positionKey=v=>'place-'+root+'-'+v.id;
  const savedRatio=v=>Number(storage.get(positionKey(v),0))||0;
  const limit=n=>Math.min(1,Math.max(0,n||0));
  const singlePos=()=>limit((tools.offsetHeight+18-columns.getBoundingClientRect().top)/columns.offsetHeight);
  const ratio=i=>panes.length>1?limit(panes[i].scrollTop/Math.max(1,panes[i].scrollHeight-panes[i].clientHeight)):singlePos();
  function jump(pos){
    const box=columns.getBoundingClientRect();
    window.scrollBy(0,box.top+limit(pos)*box.height-tools.offsetHeight-18);
  }
  function remember(){
    if(!live||!columns.isConnected)return;
    const i=panes.length===1?0:active;
    const n=ratio(i);
    shown.forEach((v,j)=>{
      const pos=ratio(j);
      if(pos>0 || panes.length>1 || columns.getBoundingClientRect().top<tools.offsetHeight+25)
        storage.set(positionKey(v),pos);
    });
    if(!saved.has(r.ref) || !n || n*(panes[i].scrollHeight||0)<80)return;
    positions.set(r.ref,{ratio:n,mode,edition:chosen?.id,second:other?.id,active:i,ratios:shown.map((_,j)=>ratio(j))});
    storage.set('positions',Object.fromEntries(positions));
  }
  function progress() {
    if(!live)return;
    tools.style.setProperty('--read',ratio(active));
    clearTimeout(delayed);delayed=setTimeout(remember,200);
  }
  function follow(i){
    if(!alignment||!sync)return;
    const pane=panes[1-i];
    const y=alignment.map(panes[i],panes[i].scrollTop);
    if(Math.abs(pane.scrollTop-y)>1){
      pane.scrollTop=y;
      pane.written=pane.scrollTop;
    }
  }
  function scroll(i) {
    if(!live || !panes[i])return;
    const p=panes[i];
    if(p.written!=null && Math.abs(p.scrollTop-p.written)<1){p.written=null;return}
    p.written=null;active=i;leader=i;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(live && leader===i)follow(i)});
    progress();
  }
  function scale(n) {
    size=Math.max(16,Math.min(32,n));
    columns.style.setProperty('--size',size+'px');
    $('[data-size="-1"]').disabled=size<=16;
    $('[data-size="1"]').disabled=size>=32;
    storage.set('size',size);
    alignment?.reset();
  }
  function go(pane,target) {
    for(let n=target.parentElement;n&&n!==pane;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
    alignment?.reset();
    if(panes.length===2){
      pane.scrollTop+=target.getBoundingClientRect().top-pane.getBoundingClientRect().top-18;
      if(pane.getBoundingClientRect().top<0 || pane.getBoundingClientRect().top>innerHeight*.63)tools.scrollIntoView();
    }else window.scrollBy(0,target.getBoundingClientRect().top-tools.offsetHeight-28);
    pane.querySelector('.located')?.classList.remove('located');
    target.classList.add('located');
  }
  function paneContent(v,pane) {
    if(v.meta){
      pane.innerHTML=window.editionTexts[v.id];
      const links=window.editionIndex.attachments?.[v.id];
      if(links)$$('a:not([href])',pane).forEach((a,i)=>{
        if(!links[i])return;
        a.href=links[i];a.target='_blank';a.rel='noopener noreferrer';
        a.title='Открыть источник из локального архива';
      });
      const targets=new Map($$('[data-anchor]',pane).map(el=>[el.dataset.anchor,el]));
      pane.onclick=e=>{
        const link=e.target.closest('a[data-go]');
        if(!link)return;
        e.preventDefault();
        const target=targets.get(link.dataset.go);
        if(target)go(pane,target);
      };
      markEdition(pane,query);
    }else if(v===src) {
      pane.lang=v.row.lang;
      pane.innerHTML=passage([v.d.source],query);
    }else{
      const parts=[v.d.ru].flat();
      if(parts[0]?.startsWith(v.row.title+'\n'))parts[0]=parts[0].slice(v.row.title.length+1).trimStart();
      pane.innerHTML=passage(parts,query);
    }
  }
  function selectVersion(v,slot) {
    return '<label>'+(slot?'Вторая версия':mode==='compare'?'Первая версия':'Русская версия')+
      '<select data-version="'+slot+'">'+versions.map(x=>'<option value="'+esc(x.id)+'"'+(v===x?' selected':'')+'>'+
      esc(editionName(x))+'</option>').join('')+'</select></label>';
  }
  function controls(){
    const pair=mode==='compare', two=pair||mode==='both';
    $$('[data-mode]',tools).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    picker.hidden=!multi||mode==='src';
    picker.innerHTML=picker.hidden?'':selectVersion(chosen,0)+(pair?selectVersion(other,1):'');
    details.innerHTML=shown.filter(v=>v!==src && (multi||v.meta||v.url)).map(v=>'<div>'+
      (pair?'<b>'+esc(editionName(v))+'</b> ':'')+editionInfo(v)+'</div>').join('');
    details.hidden=!details.textContent.trim();
    lock.hidden=!two;
    $('input',lock).checked=!!sync;
    $('input',lock).setAttribute('aria-label','Синхронная прокрутка');
    info.hidden=!two;
    const track=shown.find(v=>v!==src && !v.meta && tracks[v.id])?.id;
    if(sound.dataset.track!==(track||'')){
      stopAudio?.();stopAudio=null;sound.innerHTML='';
      sound.dataset.track=track||'';
      if(track) {
        stopAudio=attachPlayer(sound,track,tracks[track]);
        if(multi)$('.listen small',sound).textContent='Синтез речи · '+editionName(byId(track));
      }
    }
    const notes=[...new Set([r,...shown.map(v=>v.row||baseRow)])];
    $('.apparatus').innerHTML=notes.map(x=>apparatus(x,window.parts[x.part][x.ref])).join('');
    $$('.apparatus summary').forEach((el,i)=>{if(notes.length>1)el.textContent+=' · '+notes[i].ref});
  }
  function syncLabel(){
    if(!alignment)return;
    info.textContent=sync?(alignment.hits?'Прокрутка по совпадающим фрагментам. Между ними соответствие приблизительное.':
      'Общие фрагменты не найдены. Прокрутка приблизительная, по доле текста.'):'Каждый текст прокручивается отдельно.';
    info.dataset.anchors=alignment.hits;
    info.dataset.chapters=alignment.chapters;
  }
  async function render(first=false) {
    const run=++epoch;
    const prev=new Map(shown.map((v,i)=>[v.id,ratio(i)]));
    const top=columns.getBoundingClientRect().top,inside=top<=tools.offsetHeight+55 && !first;
    const previous=live?ratio(active):0;
    live=false;leader=null;clearTimeout(delayed);cancelAnimationFrame(frame);
    const list=mode==='compare'?[chosen,other]:mode==='both'?[chosen,src]:[mode==='src'?src:chosen];
    const pair=list.length===2;
    area.setAttribute('aria-busy','true');
    try{
      await Promise.all(list.filter(v=>v.meta).map(v=>editionFile(v.id)));
    }catch(error){
      if(run!==epoch||token!==revision)return;
      area.removeAttribute('aria-busy');
      const failed=list.find(v=>v.meta&&!window.editionTexts[v.id]);
      if(!failed)throw error;
      const fallback=versions.find(v=>!v.meta);
      if(!fallback && !src)throw error;
      chosen=fallback;other=versions.find(v=>v!==chosen);mode=chosen?'ru':'src';
      await render();
      if(token===revision)area.insertAdjacentHTML('afterbegin','<p role="alert">'+esc(error.message)+' Открыта доступная версия.</p>');
      return;
    }
    if(run!==epoch||token!==revision)return;
    shown=list;
    active=pair && (first?place?.active===1:prev.has(list[1].id)&&!prev.has(list[0].id))?1:0;
    columns.className='columns '+(pair?'both':mode)+(mode==='compare'?' compare':'');
    columns.innerHTML='';
    panes=list.map((v,i)=>{
      const label=v===src?langsLabel:multi||v.meta?editionName(v):'Русский текст';
      const cls=v===src?'src':i?'second':'ru';
      const title=document.createElement('h2'),pane=document.createElement('section');
      title.className='column-label '+cls;title.textContent=label;
      pane.className='prose '+cls;
      pane.setAttribute('aria-label',label);
      pane.dataset.edition=v.id;
      pane.tabIndex=pair?0:-1;
      paneContent(v,pane);
      if(pair)pane.onscroll=()=>scroll(i);
      columns.append(title,pane);
      return pane;
    });
    controls();scale(size);
    alignment=pair?alignEditions(panes[0],panes[1],root,mode==='both'):null;
    syncLabel();
    area.removeAttribute('aria-busy');
    if(first)await document.fonts.ready;
    if(run!==epoch||token!==revision)return;
    const point=(v,i)=>limit(first&&place?(place.ratios?.[i]??place.ratio):
      prev.get(v.id)??(savedRatio(v)||(inside?previous:0)));
    if(pair) {
      panes.forEach((p,i)=>{
        p.scrollTop=point(list[i],i)*(p.scrollHeight-p.clientHeight);
        p.written=p.scrollTop;
      });
      if(!place || !first)follow(active);
      if(inside||first&&place)tools.scrollIntoView();
    }else if(first&&query) {
      const match=$('mark',panes[0]);
      if(match)go(panes[0],match);
      else if(mode==='ru' && src && fold(src.d.source).includes(query)){
        mode='src';await render(true);return;
      }
    }else {
      const pos=point(list[0],0);
      if(pos>0 || inside)jump(pos);
    }
    live=true;
    tools.style.setProperty('--read',ratio(active));
  }
  function launch(){render().catch(e=>{if(token===revision)reportError(e)})}
  picker.onchange=e=>{
    const v=byId(e.target.value);
    if(!v)return;
    remember();
    if(e.target.dataset.version==='1'){
      if(v===chosen)chosen=other;
      other=v;
    }else{
      if(v===other)other=chosen;
      chosen=v;
    }
    storage.set(key,chosen.id);
    if(other)storage.set('pair-'+root,other.id);
    if(params.has('preview')||params.has('edition')||params.has('resume')||r.ref!==root){
      params.delete('preview');params.delete('resume');params.set('edition',chosen.id);
      history.replaceState(null,'',pageURL('read/'+r.ref,params));
    }
    launch();
  };
  $('input',lock).onchange=e=>{
    sync=e.target.checked;storage.set('sync',sync);syncLabel();follow(active);
  };
  $$('[data-mode]',tools).forEach(b=>b.onclick=()=>{
    if(b.dataset.mode===mode)return;
    remember();mode=b.dataset.mode;launch();
  });
  $$('[data-size]',tools).forEach(b=>b.onclick=()=>{
    const marks=panes.map((_,i)=>ratio(i));
    scale(size+Number(b.dataset.size));
    if(panes.length===1){if(marks[0]>0)jump(marks[0])}
    else{
      panes.forEach((p,i)=>{p.scrollTop=marks[i]*(p.scrollHeight-p.clientHeight);p.written=p.scrollTop});
      follow(active);
    }
  });
  const resize=()=>{
    alignment?.reset();
    if(alignment&&live&&sync)follow(active);
  };
  columns.addEventListener('toggle',resize,true);
  window.addEventListener('resize',resize);
  window.addEventListener('scroll',progress,{passive:true});
  window.addEventListener('pagehide',remember);
  readerSession={remember,close(){
    remember();live=false;++epoch;stopAudio?.();
    clearTimeout(delayed);cancelAnimationFrame(frame);
    window.removeEventListener('resize',resize);
    window.removeEventListener('scroll',progress);
    window.removeEventListener('pagehide',remember);
  }};
  await render(true);
}
