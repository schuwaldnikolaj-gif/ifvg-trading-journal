// Loaded instead of the Supabase SDK by the loopback launcher only.
window.ifvgLocal=(()=>{
  let revision;
  function request(raw){
    // The existing save contract returns success synchronously.
    const xhr=new XMLHttpRequest();
    xhr.open(raw?'POST':'GET','/journal',false);
    xhr.setRequestHeader('X-IFVG','local');
    if(raw)xhr.setRequestHeader('If-Match',revision);
    xhr.send(raw||null);
    if(xhr.status!==200)throw Error(xhr.status===409?'Andere Version geöffnet.':'Datei nicht verfügbar.');
    revision=xhr.getResponseHeader('X-Journal-Revision');
    return xhr.responseText;
  }
  function read(){
    try{
      const cached=decodeCache(request());
      if(cached===null)return J.empty();
      return J.normalize(cached.document,'guest');
    }catch(error){
      document.body.textContent='Lokale Datei nicht lesbar. Bitte Journal-Lokal.cmd prüfen und Sicherung behalten.';
      throw error;
    }
  }
  function write(){
    try{
      request(encodeCache({document:data}));
      localCacheFailed=false;
      cloudStatus('Lokal auf diesem PC gespeichert.');
      return true;
    }catch(error){
      localCacheFailed=true;
      cloudStatus('Lokale Sicherung fehlgeschlagen.');
      toast(error.message+' Änderungen ungesichert. Backup exportieren und neu laden.','error');
      return false;
    }
  }
  function init(){
    document.title='IFVG · Lokal';
    document.querySelector('.cloud-card h2').textContent='Lokales Journal';
    document.querySelectorAll('#authBox,#loggedBox,#scanChart,[onclick="loadInbox()"],.recovery').forEach(el=>el.style.display='none');
    proGet('syncIndicator').title='Lokales Journal · Einstellungen';
    cloudStatus('Daten auf diesem PC · Cloud ausgeschaltet. Backtesting separat sichern.');
  }
  async function sync(manual){
    const owner=data.ownerId,version=feedRevision;
    const targets=feedConfig(owner);
    if(!manual&&!targets.size)return;
    feedBusy=true;
    try{
      const response=await fetch('/feed',{headers:{'X-IFVG':'local'}});
      if(!response.ok)throw Error();
      const {names,rows}=await response.json();
      if(version!==feedRevision||owner!==data.ownerId)return;
      if(manual)configureFeed(names,targets,owner);
      const info='Lokal · '+names.length+' NT-Konten · '+rows.length+' Abschlüsse · ';
      feedStatus(info+(targets.size?'Auto-Import aktiv':'Auto-Import aus'));
      if(!targets.size||proGet('csvDialog').open||localCacheFailed)return;
      const mt=JSON.parse(localStorage.getItem('ifvg.mt5.local.v1')||'null');
      if(mt&&[...targets.values()].includes(mt.id))return feedStatus('NT8 und MT5 brauchen getrennte Zielkonten.');
      const done=new Set(data.localReceipts||[]);
      const key=r=>JSON.stringify([r[0],r[1],r[10]]);
      const pending=rows.filter(r=>targets.has(r[0])&&!done.has(key(r)));
      if(!pending.length)return;
      if(pending.some(r=>!data.accounts.some(a=>a.id===targets.get(r[0]))))
        return feedStatus('Zielkonto fehlt. Zuordnung prüfen.');
      const result=F.ninjaRows({headers:feedHeaders,rows:pending},F.ninjaMap(feedHeaders),targets,data.trades,false);
      if(result.errors.length)return feedStatus('Import angehalten. Ausführungen prüfen.');
      const now=new Date().toISOString();
      const trades=result.trades.map(t=>({...t,id:crypto.randomUUID(),ownerId:owner,
        session:session(t.time),created_at:now,updated_at:now,liquidity:[],structure:[],ifvg:[],confirmation:[]}));
      const old=data;
      data={...data,trades:data.trades.concat(trades),localReceipts:[...done,...pending.map(key)]};
      if(!write()){
        data=old;
        return feedStatus('Import nicht gespeichert. Bitte lokale Datei prüfen.');
      }
      renderAfterSync();
      feedStatus(info+trades.length+' neu · '+result.duplicates.length+' bereits vorhanden');
    }catch{
      feedStatus('Lokaler Abruf fehlgeschlagen. Startfenster und fills.csv prüfen.');
    }finally{feedBusy=false}
  }
  return {read,write,init,sync};
})();

// No screen capture or clipboard polling. Only files in the dedicated folder.
document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.createElement('details');
  panel.innerHTML=`<summary>Screenshot-Eingang <span id="shotCount"></span></summary>
    <p class="small">Strg + V zum Einfügen. Erst nach Bestätigung gespeichert. Ordner für MT5, TradingView und NinjaTrader</p>
    <code style="overflow-wrap:anywhere">%LOCALAPPDATA%\\IFVG\\Screenshots</code>
    <p class="small">PNG, JPEG oder WebP bis 12 MB. Vorschlag nach Dateiänderung in PC-Zeit, bis 10 Minuten vor oder nach dem Trade. Konto und Uhrzeit prüfen.</p>
    <button class="btn ghost" id="shotRefresh">Aktualisieren</button>
    <p role="status" id="shotStatus"></p>
    <div id="shotControls" hidden>
      <label class="field">Screenshot<select id="shotFile"></select></label>
      <img id="shotPreview" alt="Vorschau" style="max-width:100%;max-height:340px;display:block;margin:10px auto">
      <label class="field">Zieltrade<select id="shotTarget"></select></label>
      <button class="btn primary" id="shotConfirm">Zuordnung bestätigen</button>
    </div>`;
  proGet('tradeFilters').before(panel);
  const files=proGet('shotFile'),target=proGet('shotTarget'),image=proGet('shotPreview');
  const message=proGet('shotStatus'),confirm=proGet('shotConfirm');
  const pasted=new Map();
  let list=[],generation=0,busy=false,prepared=null,signature='';
  async function get(path){
    const response=await fetch(path,{headers:{'X-IFVG':'local'}});
    if(!response.ok)throw Error('Datei nicht verfügbar. Bitte aktualisieren.');
    return response;
  }
  async function linkedTrade(file){
    const tag=file?.name.match(/^Auto-(Entry|Exit)-([0-9a-f]{24})\.jpg$/);
    if(!tag)return null;
    const matches=[];
    for(const t of data.trades){
      if(!t.sourceAccount||!t.sourceTradeId)continue;
      const parts=t.sourceTradeId.split(':');
      if(parts.length!==3)continue;
      const uid=parts[tag[1]==='Entry'?1:2];
      const bytes=new TextEncoder().encode([t.sourceAccount,uid,tag[1]].join('|'));
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      if([...new Uint8Array(hash).slice(0,12)].map(v=>v.toString(16).padStart(2,'0')).join('')===tag[2])matches.push(t.id);
    }
    return matches;
  }
  function choices(){
    const file=list.find(item=>item.id===files.value);
    const previous=target.dataset.manual||'';
    const available=data.trades.filter(t=>!t.image||(t.extraCharts||[]).length<1).map(t=>{
      const end=Date.parse(t.exitAt||t.date+'T'+t.time);
      const start=Date.parse(t.entryAt)||end;
      return {t,end,gap:Math.max(0,start-file.time,file.time-end)};
    }).sort((a,b)=>a.gap-b.gap||b.end-a.end);
    const matches=available.filter(x=>prepared?.links?prepared.links.includes(x.t.id):x.gap<=600000);
    target.replaceChildren(new Option(matches.length>1?'Mehrere Treffer · Konto wählen':'Trade auswählen',''));
    for(const {t,gap} of available){
      target.add(new Option((matches.some(m=>m.t.id===t.id)?'★ ':'')+(t.image?'[2. Bild] ':'')+accName(t.accountId)+' · '+t.market+' · '+t.direction+' · '+(t.exitAt||t.date+' '+t.time)+' · '+t.pnl,t.id));
    }
    if(previous&&available.some(x=>x.t.id===previous))target.value=previous;
    else if(matches.length===1)target.value=matches[0].t.id;
    message.textContent=prepared?.links?(matches.length===1?'Ausführungs-ID passt. Symbol und Bild prüfen.':matches.length?'Mehrere Teilabschlüsse. Bitte wählen.':'Warte auf den passenden Abschluss oder wähle manuell.') : !available.length?'Noch kein Trade ohne Bild. Nach dem Abschluss erneut prüfen.':
      matches.length===1?'Ein zeitlicher Treffer. Bitte prüfen.':matches.length?'Mehrere zeitliche Treffer. Bitte selbst auswählen.':'Kein zeitlicher Treffer. Manuelle Auswahl möglich.';
    confirm.disabled=!prepared||!target.value;
  }
  async function preview(){
    const current=++generation,id=files.value;
    prepared=null;
    confirm.disabled=true;
    target.dataset.manual='';
    target.replaceChildren();
    image.removeAttribute('src');
    message.textContent='Vorschau wird erstellt …';
    try{
      const blob=pasted.get(id)?.file||await (await get('/shots/'+id)).blob();
      const url=await chartImage(blob);
      if(current!==generation)return;
      const links=await linkedTrade(list.find(item=>item.id===id));
      if(current!==generation)return;
      prepared={id,url,links,total:data.trades.length};
      image.src=url;
      choices();
    }catch{
      if(current===generation)message.textContent='Bild nicht lesbar. Bitte Datei prüfen und aktualisieren.';
    }
  }
  async function refresh(force=false){
    if(busy||document.hidden)return;
    busy=true;
    try{
      const done=new Set(data.localShots||[]);
      const next=[...pasted.values(),...await (await get('/shots')).json()].filter(x=>!done.has(x.id)).sort((a,b)=>b.time-a.time);
      const key=next.map(x=>x.id).join();
      proGet('shotCount').textContent='· '+next.length+' offen';
      if(force||signature!==key){
        const previous=files.value;
        signature=key;
        list=next;
        files.replaceChildren(...list.map(x=>new Option(new Date(x.time).toLocaleString('de-DE')+' · '+x.name,x.id)));
        if(list.some(x=>x.id===previous))files.value=previous;
        proGet('shotControls').hidden=!list.length;
        if(!list.length){
          generation++;
          prepared=null;
          image.removeAttribute('src');
          message.textContent='Keine neuen Bilder.';
        }else if(panel.open&&(force||files.value!==prepared?.id))await preview();
      }
      if(panel.open&&prepared&&prepared.id===files.value&&document.activeElement!==target){
        if(prepared.links&&prepared.total!==data.trades.length)await preview();
        else choices();
      }
      if(panel.open&&list.length&&!prepared&&message.textContent==='Keine neuen Bilder.')await preview();
    }catch{message.textContent='Screenshot-Ordner nicht erreichbar.'}
    finally{busy=false}
  }
  document.addEventListener('paste',async e=>{
    if(!proGet('trades').classList.contains('active')||document.querySelector('dialog[open]'))return;
    const file=e.clipboardData?.files[0];
    if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))return;
    e.preventDefault();
    panel.open=true;
    if(file.size>12000000||pasted.size>=8){
      message.textContent='Maximal 8 eingefügte Bilder bis je 12 MB.';return;
    }
    const id=crypto.randomUUID();
    pasted.set(id,{id,file,name:'Zwischenablage · ungesichert',time:Date.now()});
    while(busy)await new Promise(resolve=>setTimeout(resolve,80));
    await refresh(true);
    if(pasted.has(id)){files.value=id;await preview()}
    panel.scrollIntoView({block:'start'});
  });
  window.addEventListener('ifvg-frame',()=>refresh());
  files.onchange=preview;
  target.onchange=()=>{target.dataset.manual=target.value;confirm.disabled=!prepared||!target.value};
  confirm.onclick=()=>{
    if(!prepared||prepared.id!==files.value||localCacheFailed)return;
    const trade=data.trades.find(t=>t.id===target.value);
    if(!trade||(trade.image&&trade.extraCharts?.length)||editingTrade){
      message.textContent='Bitte Bearbeitung beenden und freien Trade auswählen.';
      return;
    }
    const previous=data;
    data={...data,localShots:[...(data.localShots||[]),prepared.id],
      trades:data.trades.map(t=>t===trade?{...t,...(t.image?{extraCharts:[prepared.url]}:{image:prepared.url}),updated_at:new Date().toISOString()}:t)};
    if(!window.ifvgLocal.write()){
      data=previous;
      message.textContent='Nicht gespeichert. Datei prüfen.';
      return;
    }
    confirm.disabled=true;
    prepared=null;
    renderAfterSync();
    pasted.delete(files.value);
    toast('Screenshot lokal zugeordnet.');
    refresh(true);
  };
  panel.ontoggle=()=>{if(panel.open)refresh(true)};
  proGet('shotRefresh').onclick=()=>refresh(true);
  refresh(true);
  setInterval(()=>refresh(),10000);
});

// MT5 keeps a separate, pinned account and never changes the NT8 mapping.
document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.createElement('details');
  panel.innerHTML=`<summary>MetaTrader 5 · IQ Capital</summary>
    <p class="small">Öffne das gewünschte MT5-Konto. Die Vorschau liest dessen verfügbare Historie in PC-Zeit. Das Journal rechnet in USD.</p>
    <div class="btrow"><button id="mtCheck" class="btn secondary">MT5 prüfen</button>
    <button id="mtStop" class="btn ghost">MT5-Import stoppen</button></div>
    <label class="field">MT5-Zeitkorrektur (Minuten vom Rohwert abziehen, Standard 0)
    <input id="mtMinutes" type="number" min="-720" max="840" step="1" value="0"></label>
    <p class="small">Wenn der Exit in der Vorschau 2 Stunden zu spät erscheint, 120 eingeben und MT5 prüfen. Erst nach Bestätigung gültig. Danach Chartfenster neu freigeben.</p>
    <p id="mtInfo"  role="status" class="small"></p>
    <div id="mtOptions" hidden><label class="field">Eigenes Journal-Konto<select id="mtTarget"></select></label>
    <label class="field">Ab Exit-Datum (leer = gesamte verfügbare Historie)<input type="date" id="mtDate"></label>
    <p id="mtSummary"></p><div id="mtRows" class="table-scroll"></div>
    <button id="mtEnable" class="btn primary" disabled>Geprüfte Trades übernehmen und Auto-Import aktivieren</button></div>`;
  proGet('tradeFilters').before(panel);
  const key='ifvg.mt5.local.v1', target=proGet('mtTarget'), since=proGet('mtDate');
  const info=proGet('mtInfo'),enable=proGet('mtEnable'),options=proGet('mtOptions');
  let sample=null,busy=false,epoch=0;
  const config=()=>JSON.parse(localStorage.getItem(key)||'null');
  const tell=text=>info.textContent=text;
  const clock=proGet('mtMinutes');
  clock.value=config()?.minutes||0;
  clock.oninput=()=>{sample=null;enable.disabled=true;tell('Bitte MT5 prüfen und Exit-Zeit vergleichen.');};
  function eligible(id){
    return data.accounts.some(a=>a.id===id)&&![...feedConfig(data.ownerId).values()].includes(id);
  }
  function batch(snapshot,id,date){
    if(snapshot.currency!=='USD')throw Error('Abweichende Kontowährung. Keine Umrechnung oder Übernahme.');
    if(!eligible(id))throw Error('Bitte ein separates Journal-Konto für MT5 wählen.');
    const seen=new Set(data.mt5Receipts||[]);
    const rows=snapshot.rows.filter(r=>r[7].slice(0,10)>=date&&!seen.has(JSON.stringify([snapshot.name,r[10]])));
    if(rows.some(r=>r[0]!==snapshot.name||!r[10].startsWith('MT5:')))throw Error('MT5-Kontodaten prüfen.');
    const result=F.ninjaRows({headers:feedHeaders,rows},F.ninjaMap(feedHeaders),new Map([[snapshot.name,id]]),data.trades,false);
    if(result.errors.length)throw Error('Unvollständige MT5-Zeilen. Import pausiert.');
    return result;
  }
  function preview(){
    enable.disabled=true;
    const table=document.createElement('table');
    proGet('mtRows').replaceChildren(table);
    const summary=proGet('mtSummary');
    try{
      const {trades}=batch(sample,target.value,since.value);
      if(sample.rows.length&&new Date(sample.rows[0][7].replace(' ','T')).getTime()>Date.now()+60000)throw Error('Letzter Exit liegt in der Zukunft. Zeitkorrektur einstellen und erneut prüfen.');
      summary.textContent=trades.length+' neue Abschlüsse · '+money(trades.reduce((s,t)=>s+t.pnl,0))+' netto · Vorschau der letzten 10';
      for(const row of [['Exit','Markt','Richtung','Lots','Gebühren','Netto'],...trades.slice(0,10).map(t=>[t.exitAt,t.market,t.direction,t.quantity,money(t.fees),money(t.pnl)])]){
        const tr=table.insertRow();row.forEach(v=>tr.insertCell().textContent=v);
      }
      enable.disabled=localCacheFailed;
    }catch(e){summary.textContent=e.message}
  }
  function saveBatch(snapshot,cfg){
    const {trades}=batch(snapshot,cfg.id,cfg.date);
    if(!trades.length)return 0;
    if(localCacheFailed||proGet('csvDialog').open)throw Error('Speicherung oder CSV-Vorschau prüfen.');
    const old=data,now=new Date().toISOString();
    const added=trades.map(t=>({...t,id:crypto.randomUUID(),ownerId:data.ownerId,session:session(t.time),
      created_at:now,updated_at:now,liquidity:[],structure:[],ifvg:[],confirmation:[]}));
    data={...data,trades:data.trades.concat(added),mt5Receipts:[...(data.mt5Receipts||[]),
      ...added.map(t=>JSON.stringify([snapshot.name,t.sourceTradeId]))]};
    if(!window.ifvgLocal.write()){data=old;throw Error('Lokale Sicherung fehlgeschlagen.')}
    renderAfterSync();
    return added.length;
  }
  function label(s){
    return s.name+' · '+s.currency+' · '+s.rows.length+' Abschlüsse · '+s.skipped+' Positionen übersprungen';
  }
  async function check(manual){
    const cfg=config(),version=epoch;
    if(busy||document.hidden||(!manual&&(!cfg||!options.hidden)))return;
    if(!manual&&cfg.minutes===undefined)return tell('Nach Update bitte MT5 prüfen und Exit-Zeit bestätigen. Auto-Import pausiert.');
    const minutes=manual?clock.valueAsNumber:(cfg.minutes||0);
    if(manual&&!Number.isInteger(minutes))return tell('Bitte ganze Minuten eingeben.');
    busy=true;
    clock.disabled=true;
    tell('MT5 wird lokal geprüft …');
    try{
      const response=await fetch('/mt5',{method:'POST',headers:{'X-IFVG':'local'},body:JSON.stringify({account:manual?'':cfg.name,minutes})});
      const s=await response.json();
      if(epoch!==version)return;
      if(!response.ok)throw Error(s.error||'MT5 nicht erreichbar.');
      if(manual){
        sample={...s,minutes};
        target.replaceChildren(new Option('Zielkonto wählen',''));
        for(const a of data.accounts.filter(a=>eligible(a.id)))target.add(new Option(a.name,a.id));
        target.value=cfg?.name===s.name?cfg.id:'';
        since.value=cfg?.name===s.name?cfg.date:'';
        options.hidden=false;
        tell(label(s)+(s.rows.length?' · Letzter Exit '+s.rows[0][7]:'')+' · Vorschau, Auto-Import pausiert bis zur Bestätigung');
        preview();
      }else{
        if(cfg.name!==s.name||JSON.stringify(config())!==JSON.stringify(cfg))return;
        if(s.rows.length&&new Date(s.rows[0][7].replace(' ','T')).getTime()>Date.now()+60000)throw Error('Exit liegt in der Zukunft. MT5 prüfen und Zeitkorrektur einstellen.');
        const count=saveBatch(s,cfg);
        tell(label(s)+' · Auto-Import aktiv · '+count+' neu');
      }
    }catch(e){if(version===epoch)tell(e.message)}
    finally{busy=false;clock.disabled=false}
  }
  target.onchange=since.onchange=preview;
  enable.onclick=()=>{
    if(!sample||busy||enable.disabled)return;
    const cfg={name:sample.name,minutes:sample.minutes,id:target.value,date:since.value};
    if(!confirm(cfg.name+' → '+accName(cfg.id)+' · ab '+(cfg.date||'Historienbeginn')+' übernehmen? Bereits manuell erfasste Trades vorher prüfen.'))return;
    try{
      const count=saveBatch(sample,cfg);
      localStorage.setItem(key,JSON.stringify(cfg));
      options.hidden=true;
      tell(label(sample)+' · Auto-Import aktiv · '+count+' neu');
      sample=null;
    }catch(e){tell(e.message)}
  };
  proGet('mtCheck').onclick=()=>check(true);
  proGet('mtStop').onclick=()=>{
    epoch++;localStorage.removeItem(key);sample=null;options.hidden=true;tell('MT5-Import aus.');
  };
  tell(config()?'MT5-Import eingerichtet.':'MT5-Import aus.');
  check(false);
  setInterval(()=>check(false),60000);
});

// A pasted chart in the trade editor stays in the unsaved form until confirmation.
document.addEventListener('DOMContentLoaded',()=>{
  const input=proGet('image'),form=proGet('tradeForm');
  const box=document.createElement('div');
  input.after(box);
  const clear=()=>box.replaceChildren();
  form.addEventListener('reset',clear);
  document.addEventListener('paste',e=>{
    if(!proGet('trade').classList.contains('active')||document.querySelector('dialog[open]'))return;
    const file=e.clipboardData?.files[0];
    if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))return;
    e.preventDefault();
    if(file.size>12000000)return toast('Bild bis 12 MB auswählen.','error');
    if((input.files.length||editingTrade?.base?.image)&&!confirm('Vorhandenen Screenshot beim Speichern ersetzen?'))return;
    const transfer=new DataTransfer();
    transfer.items.add(file);
    input.files=transfer.files;
    input.dispatchEvent(new Event('change'));
    toast('Bild im Formular. Vor dem Speichern prüfen.');
  });
  input.addEventListener('change',async()=>{
    clear();
    const file=input.files[0];
    if(!file)return;
    const current=()=>input.files[0]===file;
    try{
      const url=await chartImage(file);
      if(!current())return;
      const preview=new Image();
      preview.src=url;preview.alt='Screenshot-Vorschau';preview.style.maxWidth='100%';
      box.append(preview);
      window.chartTools?.attach(box,url,text=>{
        if(!current())return false;
        proGet('note').value+='\n'+text;
      });
      const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
      const response=await fetch('/ocr',{method:'POST',headers:{'X-IFVG':'local'},body:bytes});
      if(!response.ok)throw Error();
      const {text}=await response.json();
      if(!current())return;
      const found=Replay.parse(text);
      const add=(title,fn)=>{
        const btn=document.createElement('button');
        btn.type='button';btn.className='btn ghost';btn.textContent=title;
        btn.onclick=()=>{fn();btn.remove()};box.append(btn);
      };
      if(found.market&&!editingTrade)add('Markt übernehmen · '+found.market,()=>{
        const market=proGet('market');
        if(!Array.from(market.options).some(o=>o.value===found.market))market.add(new Option(found.market,found.market));
        market.value=found.market;
      });
      if(text.trim())add('OCR-Text prüfen',()=>{
        const value=prompt('Text für die Notiz prüfen',text.trim());
        if(value?.trim())proGet('note').value+='\n'+value.trim();
      });
    }catch{if(current())box.append(' Lokale Texterkennung nicht verfügbar.')}
  });
});
