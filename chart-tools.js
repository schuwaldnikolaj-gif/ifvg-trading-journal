/* Only loaded by the local launcher. Images remain on this PC. */
window.chartTools=(()=>{
  const by=id=>document.getElementById(id);
  async function post(path,body,headers={}){
    const res=await fetch(path,{method:'POST',headers:{'X-IFVG':'local',...headers},body});
    if(!res.ok){
      const err=await res.json().catch(()=>({}));
      throw Error(err.error||(path==='/vision'?'Ollama starten und gemma3:4b lokal installieren.':'Lokalen Server und Handelsverbindung prüfen.'));
    }
    return res.json();
  }
  function button(label,fn){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.className='btn ghost';b.onclick=fn;return b;
  }
  function attach(box,src,accept){
    const wrap=document.createElement('div'),result=document.createElement('div');
    wrap.className='visionBox';
    const run=button('Chart mit lokaler KI prüfen',async()=>{
      if(run.disabled)return;
      run.disabled=true;
      result.textContent='Gemma 3 analysiert den Chart lokal …';
      try{
        const data=src.split(',')[1];
        const blob=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]);
        const jpg=await chartImage(blob);
        const {text}=await post('/vision',Uint8Array.from(atob(jpg.split(',')[1]),c=>c.charCodeAt(0)));
        if(!wrap.isConnected)return;
        const field=document.createElement('textarea');
        field.value=text;field.rows=10;field.style.width='100%';
        field.setAttribute('aria-label','KI-Entwurf prüfen und korrigieren');
        result.textContent='KI-Entwurf · kann fehlerhaft sein. Angaben am Chart prüfen.';
        const save=button('Geprüften Text übernehmen',()=>{
          if(!field.value.trim())return;
          if(accept('Chart-Review · KI, geprüft\n'+field.value.trim())!==false){
            save.remove();field.readOnly=true;
          }
        });
        result.append(field,save);
      }catch(e){result.textContent=e.message}
      finally{run.disabled=false}
    });
    wrap.append(run,result);box.append(wrap);
    return run;
  }
  function reviewTrade(box,t){
    const images=[t.image,...(t.extraCharts||[])].filter(Boolean);
    images.forEach((url,i)=>{
      if(!safeImage(url)||!url.startsWith('data:image/'))return;
      if(i||!t.image){
        const thumb=new Image();thumb.src=url;thumb.alt='Weitere Chartaufnahme';
        thumb.style.cssText='max-width:100%;max-height:240px;cursor:zoom-in';
        thumb.onclick=()=>zoomTradeImage(url);box.append(thumb);
      }
      const run=attach(box,url,text=>{
        const current=data.trades.find(x=>x.id===t.id);
        if(!current||localCacheFailed||editingTrade)return false;
        const prior=data;
        data={...data,trades:data.trades.map(x=>x===current?{...x,note:[x.note,text].filter(Boolean).join('\n'),updated_at:new Date().toISOString()}:x)};
        if(!ifvgLocal.write()){data=prior;return false}
        toast('Review in der Trade-Notiz gespeichert.');return true;
      });
      run.textContent='Bild '+(i+1)+' · lokal analysieren';
    });
  }
  function setup(){
    const panel=document.createElement('details');
    panel.innerHTML=`<summary>Automatische Chartbilder · Entry und Exit</summary>
      <p class="small">Wähle ein separates Chartfenster ohne vertrauliche Inhalte. Die Freigabe läuft bis zum Stopp oder Schließen. Nur einzelne Bilder werden gespeichert. Journal sichtbar lassen.</p>
      <label class="field">Auslöser<select id="frameSource"><option value="nt">NinjaTrader</option><option value="mt">MetaTrader 5</option></select></label>
      <button type="button" class="btn primary" id="frameStart">Chartfenster freigeben</button>
      <button type="button" class="btn ghost" id="frameStop" disabled>Aufnahme stoppen</button>
      <p id="frameStatus" role="status">Aus · keine laufende Freigabe.</p>
      <p class="small">Verwendet die für Auto-Import gewählten Konten. Alle Ausführungen der ausgewählten Plattform betreffen dasselbe Fenster. Vor dem Zuordnen Symbol und Uhrzeit prüfen.</p>`;
    by('tradeFilters').before(panel);
    const badge=button('● Aufnahme stoppen',()=>finish('Freigabe beendet.'));
    badge.hidden=true;badge.style.cssText='position:fixed;right:16px;top:12px;z-index:5000;background:#9c1b42;color:white';
    document.body.append(badge);
    const start=by('frameStart'),stop=by('frameStop'),choice=by('frameSource'),info=by('frameStatus');
    let active=null;
    const say=msg=>info.textContent=msg;
    function sources(){
      const nt=choice.value==='nt'?[...feedConfig(data.ownerId).keys()]:[];
      const mt=choice.value==='mt'?JSON.parse(localStorage.getItem('ifvg.mt5.local.v1')||'null')?.name:'';
      if(!nt.length&&!mt)throw Error('Zuerst den Auto-Import für dieses Konto einrichten.');
      return JSON.stringify({nt,mt,minutes:mt?(JSON.parse(localStorage.getItem('ifvg.mt5.local.v1'))?.minutes||0):0});
    }
    function finish(msg){
      const session=active;active=null;
      if(session){
        clearTimeout(session.timer);
        session.stream.getTracks().forEach(t=>t.stop());
        session.video.srcObject=null;
      }
      badge.hidden=true;badge.style.display='none';start.disabled=choice.disabled=false;stop.disabled=true;
      panel.querySelector('summary').textContent='Automatische Chartbilder · Entry und Exit';
      say(msg);
    }
    async function tick(a){
      if(a!==active)return;
      try{
        if(a.source!==sources())return finish('Kontozuordnung geändert. Bitte neu starten.');
        const {events}=await post('/events',a.source);
        if(a!==active)return;
        const fresh=events.filter(e=>e.time>=a.begin&&!a.seen.has(e.key));
        if(fresh.length){
          const video=a.video;
          if(!video.videoWidth||video.readyState<2||a.track.muted||video.paused)throw Error('Kein aktuelles Bild. Chartfenster sichtbar halten.');
          const canvas=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
          canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
          canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
          const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
          if(!jpeg)throw Error('Bild konnte nicht erstellt werden.');
          for(const event of fresh){
            if(a!==active)return;
            const r=await post('/frame',jpeg,{'X-Frame':event.kind+'-'+event.key});
            if(a!==active)return;
            a.seen.add(event.key);
            if(r.saved)a.count++;
          }
          window.dispatchEvent(new Event('ifvg-frame'));
        }
        say('Freigabe aktiv · '+a.count+' Bilder gespeichert · geprüft um '+new Date().toLocaleTimeString('de-DE'));
      }catch(e){if(a===active)return finish('Aufnahme beendet. '+e.message)}
      if(a===active)a.timer=setTimeout(()=>tick(a),1800);
    }
    start.onclick=async()=>{
      let stream;
      try{
        const source=sources();
        if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Bitte aktuelles Edge oder Chrome verwenden.');
        start.disabled=choice.disabled=true;
        stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window',frameRate:3},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude'});
        const track=stream.getVideoTracks()[0];
        if(track.getSettings().displaySurface!=='window')throw Error('Nur einzelne Fenster zulässig. Bitte „Fenster“ auswählen.');
        const video=document.createElement('video');video.muted=true;video.srcObject=stream;
        const a={source,stream,track,video,seen:new Set(),count:0};
        active=a;stop.disabled=false;badge.hidden=false;badge.style.display='block';
        track.onended=()=>{if(active===a)finish('Freigabe beendet.')};
        panel.querySelector('summary').textContent='● Fensterfreigabe aktiv · hier stoppen';
        say('Prüfe Verbindung …');
        await video.play();
        const baseline=await post('/events',source);
        if(active!==a)return;
        baseline.events.forEach(e=>a.seen.add(e.key));
        a.begin=baseline.now;
        tick(a);
      }catch(e){
        if(stream)stream.getTracks().forEach(t=>t.stop());
        if(!active||active.stream===stream)finish(e.name==='NotAllowedError'?'Keine Freigabe erteilt.':e.message);
      }
    };
    stop.onclick=()=>finish('Freigabe beendet.');
    addEventListener('pagehide',()=>finish('Freigabe beendet.'));
  }
  document.addEventListener('DOMContentLoaded',setup);
  return {attach,reviewTrade};
})();
