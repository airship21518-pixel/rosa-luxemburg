'use strict';
// A common sequence of text landmarks, independent of wrapping, paragraph count and font size.
function alignEditions(left,right,ref,translation) {
  function landmarks(pane) {
    const body=$('[data-block="main"],[data-block="article"].ed-body',pane)||pane;
    const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
    const points=new Map(), sections=[];
    const chapterStarts=ref==='RL-022' ? new Set($$('[data-block="nav"] [data-go^="part"]',pane).map(a=>a.dataset.go)) : new Set();
    let n=0, queue=[],node;
    function put(key,point) {
      points.set(key,points.has(key)?null:point);
    }
    while ((node=walker.nextNode())) {
      if (node.parentElement.closest('summary,details,a[data-go]')) continue;
      const str=node.nodeValue;
      for (const match of str.matchAll(/[\p{L}\d]+/gu)) {
        const word=fold(match[0]);
        const point={node,offset:match.index,n:n++};
        if (match.index===0 || str[match.index-1]==='\n') {
          const line=str.slice(match.index,match.index+160).split('\n')[0].trim();
          if ((ref==='RL-020' && /^(?:Глава [а-яё]+|[\p{L}]+ Kapitel\.)/iu.test(line)) ||
              (ref==='RL-021' && /^(I|II)$/.test(line)) ||
              (ref==='RL-022' && (chapterStarts.size ?
                (node.parentElement.dataset.anchor==='ch1' || (match.index===0 && chapterStarts.has(node.previousSibling?.dataset?.anchor))) :
                /^(?:[1-6][.¹]* \[?[А-ЯЁ]{2,}|[IVX]+ (?:Was ist|Wirtschaftsgeschichtliches|Lohnarbeit|\(Die Warenproduktion|Die Tendenzen))/u.test(line)))) {
            sections.push(point);
          }
        }
        if (/^\d{3,}$/.test(word)) put('n'+word,point);
        if (translation) continue;
        queue.push([word,point]);
        if (queue.length>4) queue.shift();
        if (queue.length===4) {
          // Sample by word, not by index. Insertions do not shift the sampling grid.
          if ((queue[0][0].length>=5 || n<50) && !/^\d+$/.test(queue[0][0]))
            put(queue.map(t=>t[0]).join(' '),queue[0][1]);
        }
      }
    }
    return {points,sections,body,n};
  }
  const a=landmarks(left),b=landmarks(right);
  const hits=[];
  for(const [key,p] of a.points) {
    const q=b.points.get(key);
    if(p && q) hits.push([p,q]);
  }
  a.points.clear();b.points.clear();
  // Constrain the match to corresponding chapters when both editions have the complete set.
  const expected={'RL-020':32,'RL-021':2,'RL-022':6}[ref];
  const boundaries=a.sections.length===expected && b.sections.length===expected ?
    a.sections.map((p,i)=>[p,b.sections[i]]) : [];
  hits.sort((x,y)=>x[0].n-y[0].n);
  let index=0, start=[{n:-1},{n:-1}];
  const selected=[];
  for(const end of [...boundaries,[{n:a.n},{n:b.n}]]) {
    const tails=[];
    while(index<hits.length && hits[index][0].n<end[0].n) {
      const pair=hits[index++],y=pair[1].n;
      if(pair[0].n<=start[0].n || y<=start[1].n || y>=end[1].n) continue;
      let lo=0,hi=tails.length;
      while(lo<hi) {
        const mid=(lo+hi)>>1;
        if(tails[mid].pair[1].n<y) lo=mid+1; else hi=mid;
      }
      tails[lo]={pair,prev:tails[lo-1]};
    }
    let item=tails.at(-1), subset=[];
    while(item) {subset.push(item.pair);item=item.prev}
    let last=-100;
    for(const pair of subset.reverse()) {
      if(pair[0].n-last<(a.n>10000?65:12))continue;
      selected.push(pair);last=pair[0].n;
    }
    if(end[0].node)selected.push(end);
    start=end;
  }
  function offset(pane,pt) {
    const range=document.createRange();
    range.setStart(pt.node,pt.offset);
    range.setEnd(pt.node,Math.min(pt.offset+1,pt.node.length));
    return range.getBoundingClientRect().top-pane.getBoundingClientRect().top+pane.scrollTop;
  }
  let coords;
  function geometry() {
    const pairs=[[0,0]];
    const ends=[a,b].map((x,i)=>{
      const el=i?right:left;
      return Math.max(0,el.scrollHeight-el.clientHeight);
    });
    function add(x,y) {
      const prev=pairs.at(-1);
      if(x>prev[0]+2 && y>prev[1]+2 && x<ends[0] && y<ends[1])pairs.push([x,y]);
    }
    for(const [p,q] of selected) add(offset(left,p),offset(right,q));
    // Appendices and editorial notes may be present on only one side.
    const bottom=(pane,body)=>body.getBoundingClientRect().bottom-pane.getBoundingClientRect().top+pane.scrollTop;
    const stop=[Math.min(ends[0],bottom(left,a.body)),Math.min(ends[1],bottom(right,b.body))];
    if(stop[0]>pairs.at(-1)[0] && stop[1]>pairs.at(-1)[1]) pairs.push(stop);
    coords=pairs;
  }
  return {
    hits:selected.length, chapters:boundaries.length,
    reset(){coords=null},
    map(from,top) {
      if(!coords) geometry();
      const side=from===left?0:1, other=1-side;
      let lo=0,hi=coords.length-1;
      while(lo+1<hi) {
        const mid=(lo+hi)>>1;
        if(coords[mid][side]<=top)lo=mid;else hi=mid;
      }
      const x=coords[lo],y=coords[hi];
      const f=Math.min(1,Math.max(0,(top-x[side])/(y[side]-x[side]||1)));
      return x[other]+f*(y[other]-x[other]);
    }
  };
}
