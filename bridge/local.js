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
    <p class="small">Speicherort für TradingView und NinjaTrader</p>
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
  let list=[],generation=0,busy=false,prepared=null,signature='';
  async function get(path){
    const response=await fetch(path,{headers:{'X-IFVG':'local'}});
    if(!response.ok)throw Error('Datei nicht verfügbar. Bitte aktualisieren.');
    return response;
  }
  function choices(){
    const file=list.find(item=>item.id===files.value);
    const previous=target.dataset.manual||'';
    const available=data.trades.filter(t=>!t.image).map(t=>{
      const end=Date.parse(t.exitAt||t.date+'T'+t.time);
      const start=Date.parse(t.entryAt)||end;
      return {t,end,gap:Math.max(0,start-file.time,file.time-end)};
    }).sort((a,b)=>a.gap-b.gap||b.end-a.end);
    const matches=available.filter(x=>x.gap<=600000);
    target.replaceChildren(new Option(matches.length>1?'Mehrere Treffer · Konto wählen':'Trade auswählen',''));
    for(const {t,gap} of available){
      target.add(new Option((gap<=600000?'★ ':'')+accName(t.accountId)+' · '+t.market+' · '+t.direction+' · '+(t.exitAt||t.date+' '+t.time)+' · '+t.pnl,t.id));
    }
    if(previous&&available.some(x=>x.t.id===previous))target.value=previous;
    else if(matches.length===1)target.value=matches[0].t.id;
    message.textContent=!available.length?'Noch kein Trade ohne Bild. Nach dem Abschluss erneut prüfen.':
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
      const blob=await (await get('/shots/'+id)).blob();
      const url=await chartImage(blob);
      if(current!==generation)return;
      prepared={id,url};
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
      const next=(await (await get('/shots')).json()).filter(x=>!done.has(x.id)).sort((a,b)=>b.time-a.time);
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
      if(panel.open&&prepared&&prepared.id===files.value&&document.activeElement!==target)choices();
      if(panel.open&&list.length&&!prepared&&message.textContent==='Keine neuen Bilder.')await preview();
    }catch{message.textContent='Screenshot-Ordner nicht erreichbar.'}
    finally{busy=false}
  }
  files.onchange=preview;
  target.onchange=()=>{target.dataset.manual=target.value;confirm.disabled=!prepared||!target.value};
  confirm.onclick=()=>{
    if(!prepared||prepared.id!==files.value||localCacheFailed)return;
    const trade=data.trades.find(t=>t.id===target.value);
    if(!trade||trade.image||editingTrade){
      message.textContent='Bitte Bearbeitung beenden und freien Trade auswählen.';
      return;
    }
    const previous=data;
    data={...data,localShots:[...(data.localShots||[]),prepared.id],
      trades:data.trades.map(t=>t===trade?{...t,image:prepared.url,updated_at:new Date().toISOString()}:t)};
    if(!window.ifvgLocal.write()){
      data=previous;
      message.textContent='Nicht gespeichert. Datei prüfen.';
      return;
    }
    confirm.disabled=true;
    prepared=null;
    renderAfterSync();
    toast('Screenshot lokal zugeordnet.');
    refresh(true);
  };
  panel.ontoggle=()=>{if(panel.open)refresh(true)};
  proGet('shotRefresh').onclick=()=>refresh(true);
  refresh(true);
  setInterval(()=>refresh(),10000);
});
