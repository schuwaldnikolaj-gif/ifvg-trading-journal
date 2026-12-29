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
