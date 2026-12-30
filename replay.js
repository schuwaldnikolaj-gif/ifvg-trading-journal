(function(root){
  const labels={market:'Markt',date:'Datum',high:'OR High',low:'OR Low',target:'Ziel',invalid:'Invalidierung',entry:'Entry',exit:'Exit',bias:'Prognose',mae:'MAE in R',mfe:'MFE in R',r:'Netto-R'};
  function parse(text){
    const values=new Map();
    function add(key,value){
      if(!values.has(key))values.set(key,new Set());
      values.get(key).add(String(value));
    }
    for(const m of text.matchAll(/\b(MNQ|MES|MYM|M2K|NQ|ES|YM|RTY|MGC|GC|MCL|CL|FDAX|FDXM|FESX|EURUSD|GBPUSD|USDJPY|USDCHF|AUDUSD|USDCAD|NZDUSD|GBPJPY|EURJPY|EURGBP|XAUUSD|XAGUSD|US30|US100|US500|NAS100|USTEC|SPX500|GER40|DE40|BTCUSD|ETHUSD)(?:[HMUZ]\d{1,4}|1!)?(?![A-Z0-9])/g))add('market',m[1]);
    text=text.replace(/\b(20\d\d)\.(\d{2})\.(\d{2})\b/g,'$1-$2-$3');
    for(const m of text.matchAll(/\b(?:(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})\.(\d{1,2})\.(20\d\d))\b/g)){
      const date=m[1]?m[0]:m[6]+'-'+m[5].padStart(2,'0')+'-'+m[4].padStart(2,'0');
      if(!isNaN(Date.parse(date))&&new Date(date).toISOString().startsWith(date))add('date',date);
    }
    for(const m of text.matchAll(/\b(?:bias|prognose)\s*[:=]?\s*(long|short)\b/gi))add('bias',/^l/i.test(m[1])?'Long':'Short');
    const names={high:'ORH|(?:OR|Opening Range) High',low:'ORL|(?:OR|Opening Range) Low',target:'TP|Target|Ziel',invalid:'SL|Stop Loss|Invalidierung',entry:'Entry|Einstieg',exit:'Exit|Ausstieg',mae:'MAE',mfe:'MFE',r:'Netto[- ]?R|Net R'};
    for(const [key,pattern] of Object.entries(names)){
      const rex=new RegExp('\\b(?:'+pattern+')\\b[ \\t]*[:=]?[ \\t]*([+-]?\\d+(?:[.,]\\d+)*)(?![\\d.,%])([ \\t]*R\\b)?','gi');
      for(const m of text.matchAll(rex)){
        if(['mae','mfe'].includes(key)&&!m[2])continue;
        if(!['r','mae','mfe'].includes(key)&&m[2])continue;
        if(/^\s*(%|ticks?\b|pips?\b|pts?\b)/i.test(text.slice(m.index+m[0].length)))continue;
        let s=m[1];
        if(/^[+-]?\d{1,3}[.,]\d{3}$/.test(s))continue;
        if(/^[+-]?\d{1,3}(,\d{3})+\.\d+$/.test(s))s=s.replaceAll(',','');
        if(/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s))s=s.replaceAll('.','');
        s=s.replace(',','.');
        if(/^[+-]?\d+(\.\d+)?$/.test(s)&&Number.isFinite(+s))add(key,+s);
      }
    }
    return Object.fromEntries([...values].filter(([,v])=>v.size===1).map(([k,v])=>[k,[...v][0]]));
  }
  function review(rows){
    const done=rows.filter(x=>x.trade==='done'&&Number.isFinite(x.r));
    if(!done.length)return 'Noch keine Ergebnisse in R. Markiere vor dem Replay Ziel und Invalidierung. Prüfe danach, welches Level zuerst erreicht wurde.';
    const avg=a=>a.length?(a.reduce((s,x)=>s+x.r,0)/a.length).toFixed(2)+' R':'–';
    const wins=done.filter(x=>x.r>0),losses=done.filter(x=>x.r<0);
    const missing=done.filter(t=>!t.target||!t.invalid).length;
    return done.length+(done.length===1?' Simulation':' Simulationen')+' · Ø Gewinn '+avg(wins)+' · Ø Verlust '+avg(losses)+'. '+
      (missing?'Bei '+missing+' fehlen Ziel oder Invalidierung. Prüfe diese Sessions im Replay.':'Ziel und Invalidierung sind bei allen ausgewerteten Trades dokumentiert. ')+
      (done.length<30?' Kleine Stichprobe – vergleiche weitere Tage, bevor du Regeln änderst.':' Vergleiche die Strategie mit einem getrennten Testzeitraum.');
  }
  const api={parse,review,labels};
  if(typeof module!=='undefined')module.exports=api;
  root.Replay=api;
})(globalThis);

Replay.mount=function({form,section,criteria,owner,scope,status,rows}){
  const $=id=>document.getElementById(id),fields=form.elements;
  const drop=$('btDrop'),file=fields.images,raw=$('btText'),chips=$('btIdeas'),thumbs=$('btThumbs');
  let batch=[],generation=0,pending=false;
  const button=(label,fn)=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;b.className='btn ghost';b.onclick=fn;return b;
  };
  function guide(){
    const tags=criteria.flatMap((_,i)=>fields['c'+i].checked?[i]:[]);
    const market=fields.market.value.trim().toUpperCase();
    const examples=rows().filter(x=>x.trade==='done'&&Number.isFinite(x.r)&&
      (!market||x.market?.toUpperCase()===market)&&tags.every(i=>x.criteria.includes(i)));
    const info=['Replay-Coach'];
    const levels=['entry','target','invalid'].map(k=>fields[k].value);
    if(levels.every(Boolean)){
      const [entry,take,stop]=levels.map(Number);
      if((take-entry)*(stop-entry)>=0)info.push('Prüfe deine Levels. Entry sollte zwischen Ziel und Stop liegen.');
      else info.push('Geplantes Chance-Risiko-Verhältnis '+Math.abs((take-entry)/(stop-entry)).toFixed(2)+' : 1 vor Kosten.');
    }
    if(tags.length||market){
      info.push(examples.length?'Vergleich mit '+examples.length+' passenden Simulationen · Ø '+(examples.reduce((sum,t)=>sum+t.r,0)/examples.length).toFixed(2)+' R.':'Noch keine vergleichbaren Simulationen für diese Auswahl.');
      if(examples.length>0&&examples.length<30)info.push('Kleine Stichprobe.');
    }else info.push('Wähle Markt oder Merkmale für einen Vergleich mit deinen bisherigen Simulationen.');
    $('btGuide').textContent=info.join(' · ');
  }
  form.addEventListener('input',guide);
  function suggest(){
    chips.replaceChildren();
    const found=Replay.parse(raw.value);
    const apply=(k,v)=>{
      const field=fields[k];
      if(field.value&&field.value!==v&&!confirm(Replay.labels[k]+' ersetzen?'))return;
      field.value=v;guide();
      if(k==='r'){fields.trade.value='done';quick()}
      if(!['date','market'].includes(k))$('btMore').open=true;
    };
    for(const [k,v] of Object.entries(found)){
      const b=button(Replay.labels[k]+' · '+v,()=>{apply(k,v);if(fields[k].value===v)b.remove()});
      b.dataset.field=k;chips.append(b);
    }
    if(Object.keys(found).length>1){
      const all=button('Leere Felder übernehmen',()=>{
        for(const [k,v] of Object.entries(found))if(!fields[k].value&&(k!=='r'||fields.trade.value!=='none'))apply(k,v);
        for(const node of chips.querySelectorAll('[data-field]')){
          if(fields[node.dataset.field].value===found[node.dataset.field])node.remove();
        }
        all.remove();
        $('btHint').textContent='Übernommene Werte vor dem Speichern prüfen. Merkmale einzeln bestätigen.';
      });
      all.className='btn primary';chips.append(all);
    }
    const hints=[/\bDisplacement\b/i,/OR[- ]Retest/i,/\b(VAH|VAL|POC)\b/i,/Zweites Volume Profile/i,/\bGamma\b/i,/Liquidity Sweep/i,/Absorption|Exhaustion/i,/\bIFVG\b/i,/\bCISD\b/i,/Opening Range|\bOR[HL]\b/i,/Volume Profile/i];
    hints.forEach((re,i)=>{
      if(!re.test(raw.value))return;
      const b=button('+ '+criteria[i],()=>{fields['c'+i].checked=true;guide();b.remove()});
      chips.append(b);
    });
    $('btHint').textContent=chips.children.length?'Nur zutreffende Vorschläge anklicken. Ein erwähntes Merkmal ist noch kein Signal.':'Keine eindeutigen Vorschläge. Du kannst den Text korrigieren oder den Chart als Entwurf ablegen.';
  }
  function quick(){
    $('btQuick').hidden=pending||!batch.length||fields.trade.value!=='draft';
  }
  $('btQuick').onclick=()=>form.requestSubmit();
  fields.trade.addEventListener('change',quick);
  function display(){
    quick();
    thumbs.replaceChildren();
    for(const shot of batch){
      const fig=document.createElement('figure'),im=new Image();
      im.src=shot.url;im.alt='Chart';fig.append(im,button('Entfernen',()=>{
        batch=batch.filter(x=>x!==shot);display();collect();
       }));
      if(window.chartTools){
        const run=chartTools.attach(fig,shot.url,text=>{
          if(!batch.includes(shot))return false;
          fields.notes.value=[fields.notes.value,text].filter(Boolean).join('\n');
          $('btHint').textContent='Review in den Notizen. Bitte Session speichern.';
        });
        if(!shot.tried&&$('btAutoVision').checked&&batch.length===1){shot.tried=true;run.click()}
      }
      thumbs.append(fig);
    }
  }
  function collect(){
    raw.value=batch.map(x=>x.text).filter(Boolean).join('\n');
    suggest();
  }
  async function add(files){
    if(pending||!files.length)return;
    if(files.length+batch.length>8||files.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>12000000)){
      $('btHint').textContent='Maximal acht PNG-, JPEG- oder WebP-Bilder bis je 12 MB.';return;
    }
    const run=generation;
    pending=true;
    $('btSave').disabled=true;
    raw.disabled=true;
    let failed=false;
    try{
      for(const f of files){
        $('btHint').textContent='Chart wird lokal komprimiert …';
        const url=await chartImage(f);
        if(run!==generation)return;
        if(batch.some(x=>x.url===url))continue;
        const shot={url,text:''};batch.push(shot);display();
        if(window.ifvgLocal){
          $('btHint').textContent='Texterkennung auf diesem PC läuft …';
          try{
            const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
            const res=await fetch('/ocr',{method:'POST',headers:{'X-IFVG':'local'},body:bytes});
            if(!res.ok)throw Error();
            shot.text=(await res.json()).text;
          }catch{failed=true}
        }
        if(run!==generation)return;
        if(shot.text)raw.value+=(raw.value?'\n':'')+shot.text;
      }
      suggest();
      if(failed)$('btHint').textContent+=' Lokale OCR nicht verfügbar. Text kann manuell eingefügt werden.';
    }catch{if(run===generation)$('btHint').textContent='Bild nicht lesbar. Bitte anderes Bild wählen.'}
    finally{if(run===generation){pending=false;quick();$('btSave').disabled=raw.disabled=false}}
  }
  file.onchange=()=>{add([...file.files]);file.value=''};
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
  drop.ondragleave=()=>drop.classList.remove('over');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');add([...e.dataTransfer.files])};
  document.addEventListener('paste',e=>{
    if(form.closest('[data-pane]').hidden||!section.classList.contains('active')||!e.clipboardData?.files.length||document.querySelector('dialog[open]'))return;
    e.preventDefault();add([...e.clipboardData.files]);
  });
  raw.oninput=suggest;
  $('btFolder').hidden=!window.ifvgLocal;
  $('btFolder').onclick=async()=>{
    const run=generation;
    try{
      const get=path=>fetch(path,{headers:{'X-IFVG':'local'}});
      const items=await (await get('/shots')).json();
      if(run!==generation)return;
      const select=$('btList');select.replaceChildren(new Option('Screenshot wählen',''));
      for(const item of items.sort((a,b)=>b.time-a.time))select.add(new Option(item.name,item.id));
      select.hidden=false;
      select.onchange=async()=>{
        if(!select.value)return;
        try{
          const bytes=await (await get('/shots/'+select.value)).arrayBuffer();
          if(run!==generation)return;
          const name=select.selectedOptions[0].text;
          const type=/png$/i.test(name)?'image/png':/webp$/i.test(name)?'image/webp':'image/jpeg';
          add([new File([bytes],name,{type})]);
        }catch{$('btHint').textContent='Bild nicht verfügbar.'}
      };
      if(!items.length)$('btHint').textContent='Noch keine Bilder im IFVG-Ordner.';
    }catch{$('btHint').textContent='Ordner nicht erreichbar.'}
  };
  if(window.chartTools){
    const opt=document.createElement('label');
    opt.innerHTML='<input type="checkbox" id="btAutoVision"> Erstes neues Bild automatisch lokal analysieren · Ollama / gemma3:4b';
    $('btDrop').after(opt);
  }
  const presets=['OR + Volume Profile','IFVG + CISD','Liquidity Sweep + IFVG','Gamma + Volume Profile'];
  presets.forEach(name=>$('btPresets').append(button(name,()=>{fields.strategy.value=name})));
  function existing(images){
    if(!window.chartTools)return;
    for(const url of images){
      const fig=document.createElement('figure'),im=new Image();
      im.src=url;im.alt='Gespeicherter Replay-Chart';fig.append(im);
      chartTools.attach(fig,url,text=>{
        fields.notes.value=[fields.notes.value,text].filter(Boolean).join('\n');
        $('btHint').textContent='Review übernommen. Session speichern.';
      });
      $('btold').append(fig);
    }
  }
  return {
    existing,guide,
    reset(){
      guide();
      generation++;batch=[];pending=false;raw.disabled=$('btSave').disabled=false;
      raw.value='';chips.replaceChildren();display();$('btHint').textContent='';$('btList').hidden=true;
      $('btMore').open=false;
      try{fields.strategy.value=localStorage.getItem('bt.strategy.'+owner())||''}catch{}
    },
    images(){return batch.map(x=>x.url)},
    saved(x){try{if(x.strategy)localStorage.setItem('bt.strategy.'+scope(),x.strategy)}catch{}},
    pending:()=>pending
  };
};
