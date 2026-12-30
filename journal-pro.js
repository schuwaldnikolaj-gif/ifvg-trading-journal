/* Journal workflows. DOM handlers initialize after the original app has loaded. */
const F=JournalFeatures;
let editingTrade=null,detailTrade=null,csvDraft=null,tradePage=0,coachEpoch=0,coachLists={outgoing:[],incoming:[]};
const proGet=id=>document.getElementById(id);
const proValue=id=>proGet(id)?.value||'';
const proIcon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const proNumber=(n,d=2)=>n===null||n===undefined?'—':n===Infinity?'∞':Number(n).toLocaleString('de-DE',{maximumFractionDigits:d,minimumFractionDigits:d});
const proMetric=(label,value,sub='')=>`<div class="card metric"><span class="kpi-label">${label}</span><div class="kpi">${value}</div>${sub?`<p class="small">${sub}</p>`:''}</div>`;
function captureTradeExtras(){const risk=proValue('riskT');return {analysis:[...document.querySelectorAll('[data-analysis]:checked')].map(e=>e.value),risk:risk?Number(risk):null,fees:Number(proValue('feesT'))||0,setup:proValue('setupT').trim()||'IFVG',preflight:Object.fromEntries(F.checklist.map(([key])=>[key,!!proGet('preflight-'+key)?.checked])),setupNotes:proValue('setupNotes').trim()};}
function updatePreflight(){const n=F.checklist.filter(([key])=>proGet('preflight-'+key)?.checked).length;proGet('preflightCount').textContent=n+' / '+F.checklist.length+' dokumentiert';proGet('preflightProgress').value=n;}
function beginTradeEdit(id){const t=data.trades.find(t=>t.id===id);if(!t)return;proGet('tradeDetailDialog').close();editingTrade={id,owner:data.ownerId,base:J.clone(t)};show('trade');const form=proGet('tradeForm');form.reset();fillAccounts();
  document.querySelectorAll('[data-analysis]').forEach(e=>e.checked=t.analysis?.includes(e.value)||false);const fields={dateT:t.date,accT:t.accountId,sessionT:t.session==='Late Night Session'?'Late Night Rush Hour':t.session||session(t.time||''),market:t.market,dir:t.direction,pnl:t.pnl,bias:t.bias,htf:t.htf,sweep:t.sweep,before:t.before,after:t.after,plan:t.plan,violation:t.violation,note:t.note,riskT:t.risk??'',feesT:t.fees||0,setupT:t.setup||'IFVG',setupNotes:t.setupNotes||''};
  for(const [id,value] of Object.entries(fields)){const el=proGet(id);if(el.tagName==='SELECT'&&value&&!Array.from(el.options).some(x=>x.value===String(value)))el.add(new Option(value,value));el.value=value??'';}
  choosePnlSign(Number(t.pnl)<0?-1:1);
  document.querySelectorAll('#tradeForm [data-k]').forEach(c=>c.checked=(t[c.dataset.k]||[]).includes(c.value));for(const [key] of F.checklist)proGet('preflight-'+key).checked=!!t.preflight?.[key];
  proGet('tradeHeading').textContent='Trade bearbeiten';proGet('cancelTradeEdit').hidden=false;proGet('removeTradeImage').hidden=!t.image;proGet('clearTradeImage').checked=false;updatePreflight();updateSession();
}
function finishTradeEdit(){editingTrade=null;proGet('tradeHeading').textContent='Trade erfassen';proGet('cancelTradeEdit').hidden=true;proGet('removeTradeImage').hidden=true;proGet('tradeForm').reset();proGet('dateT').value=iso();updateSession();updatePreflight();}
function cancelTradeEditing(){finishTradeEdit();show('trades');}
function safeImage(value){return typeof value==='string'&&(/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(value)||/^https:\/\//i.test(value))?value:'';}
function tradeDetailsHTML(t,{coach=false}={}){
  const r=F.multiple(t),checked=F.checklist.filter(([key])=>t.preflight?.[key]),img=safeImage(t.image);
  return `<div class="grid three detail-kpis">${proMetric('P&L netto',money(t.pnl))}${proMetric('Geplantes Risiko',t.risk?money(t.risk):'Nicht hinterlegt')}${proMetric('Ergebnis in R',r===null?'—':proNumber(r)+' R')}</div><dl class="detail-list"><div><dt>Datum / Uhrzeit</dt><dd>${esc(t.date)} · ${esc(t.time||'—')}</dd></div>${coach?'':`<div><dt>Konto</dt><dd>${esc(accName(t.accountId))}</dd></div>`}<div><dt>Markt / Richtung</dt><dd>${esc(t.market)} · ${esc(t.direction||'—')}</dd></div><div><dt>Session / Setup</dt><dd>${esc(t.session||'—')} · ${esc(t.setup||'IFVG')}</dd></div><div><dt>Bias / HTF</dt><dd>${esc(t.bias||'—')} · ${esc(t.htf||'—')}</dd></div><div><dt>Gebühren</dt><dd>${money(t.fees||0)}</dd></div></dl><details class="review-fold" open><summary>Setup-Dokumentation</summary><div class="checklist-read">${F.checklist.map(([key,label])=>`<div>${proIcon(t.preflight?.[key]?'check':'info')}<span>${label}</span><span class="small">${t.preflight?.[key]?'Dokumentiert':'Offen'}</span></div>`).join('')}</div><p class="small">${checked.length} / ${F.checklist.length} Kriterien dokumentiert</p><dl class="detail-list">${['liquidity','structure','ifvg','confirmation'].map(k=>`<div><dt>${({liquidity:'Liquidität',structure:'Struktur',ifvg:'IFVG',confirmation:'Confirmation'})[k]}</dt><dd>${esc((t[k]||[]).join(', ')||'—')}</dd></div>`).join('')}</dl></details>${'before' in t?`<div class="card inner-card"><h3>Psychologie & Plan</h3><p>${esc(t.before||'—')} → ${esc(t.after||'—')}</p><p class="small">Plan: ${esc(t.plan||'—')} · Regelverletzung: ${esc(t.violation||'Keine')}</p></div>`:''}${t.setupNotes?`<div class="card inner-card"><h3>Setup-Notizen</h3><p class="preserve-text">${esc(t.setupNotes)}</p></div>`:''}${t.note?`<div class="card inner-card"><h3>Reflexion</h3><p class="preserve-text">${esc(t.note)}</p></div>`:''}${img?`<button type="button" class="chart-preview btn ghost" onclick="zoomTradeImage(this.querySelector('img').src)"><img src="${esc(img)}" alt="Chart-Screenshot zum Trade" loading="lazy" referrerpolicy="no-referrer"><span class="small">Screenshot vergrößern</span></button>`:''}${coach?'':tradeAdvisorHTML(t)+aiHTML(t)}`;
}
function zoomTradeImage(src){const safe=safeImage(src);if(!safe)return;proGet('zoomImage').src=safe;proGet('imageZoomDialog').showModal();}
function executionInfo(t){
  return t.entryAt?esc(t.quantity+' × '+t.entryAt+' @ '+t.entry+' → '+t.exitAt+' @ '+t.exit+' · Gebühren '+t.fees+' · MAE/MFE/ETD '+[t.mae,t.mfe,t.etd].map(v=>v??'–').join('/')):'';
}
function openTradeDetail(id){const t=data.trades.find(t=>t.id===id);if(!t)return;detailTrade={id,owner:data.ownerId};proGet('tradeDetailTitle').textContent=t.market+' · '+t.date;proGet('tradeDetailBody').innerHTML=executionInfo(t)+tradeDetailsHTML(t);globalThis.chartTools?.reviewTrade(proGet('tradeDetailBody'),t);proGet('tradeDetailDialog').showModal();}
function currentFilters(){return {search:proValue('tradeSearch'),account:proValue('filterAccount'),from:proValue('filterFrom'),to:proValue('filterTo'),market:proValue('filterMarket'),session:proValue('filterSession'),setup:proValue('filterSetup')};}
function fillFilter(id,values,label){const el=proGet(id),selected=el.value;el.innerHTML=`<option value="">${label}</option>`+values.map(x=>`<option value="${esc(x.value??x)}">${esc(x.label??x)}</option>`).join('');el.value=selected;}
function renderProTrades(){
  if(feedOwner!==data.ownerId){
    feedOwner=data.ownerId;
    resetFeed();
  }
  fillFilter('filterAccount',data.accounts.map(a=>({value:a.id,label:a.name})),'Alle Konten');fillFilter('filterMarket',[...new Set(data.trades.map(t=>t.market))].sort(),'Alle Märkte');fillFilter('filterSession',[...new Set(data.trades.map(t=>t.session).filter(Boolean))].sort(),'Alle Sessions');fillFilter('filterSetup',[...new Set(data.trades.map(t=>t.setup||'IFVG'))].sort(),'Alle Setups');
  const rows=F.filter(data.trades,currentFilters()),pages=Math.max(1,Math.ceil(rows.length/50));tradePage=Math.min(tradePage,pages-1);const page=rows.slice(tradePage*50,(tradePage+1)*50),m=F.metrics(rows);
  proGet('tradeInfo').textContent=rows.length+' / '+data.trades.length+' Trades';proGet('filterSummary').textContent=money(m.pnl)+' · '+Math.round(m.winrate)+'% Winrate';
  const mean=k=>{
    const values=rows.map(t=>t[k]).filter(Number.isFinite);
    return values.length?(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2):'–';
  };
  proGet('liveExtra').textContent='Live · PF '+(m.profitFactor?.toFixed(2)??'–')+' · Expectancy '+(m.count?money(m.expectancy):'–')+' · Max. Drawdown '+money(m.drawdown)+' · Ø MAE '+mean('mae')+' · Ø MFE '+mean('mfe');

  proGet('tradeTable').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>Datum</th><th>Konto</th><th>Markt</th><th>Setup</th><th>P&L</th><th>R</th><th>Aktionen</th></tr></thead><tbody>${page.map(t=>`<tr><td data-label="Datum">${esc(t.date)}<br><span class="small">${esc(t.time)}</span></td><td data-label="Konto">${esc(accName(t.accountId))}</td><td data-label="Markt">${esc(t.market)}<br><span class="small">${esc(t.direction)}</span></td><td data-label="Setup">${esc(t.setup||'IFVG')}</td><td data-label="P&L netto" class="${cls(t.pnl)}"><b>${money(t.pnl)}</b></td><td data-label="Ergebnis in R">${F.multiple(t)===null?'—':proNumber(F.multiple(t))+' R'}</td><td class="row-actions"><button class="btn secondary" onclick="openTradeDetail('${t.id}')">Details</button><button class="btn danger" onclick="delTrade('${t.id}')">Löschen</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Keine Trades für diese Auswahl.</div>';
  proGet('tradePagination').innerHTML=rows.length>50?`<button class="btn ghost" ${tradePage===0?'disabled':''} onclick="tradePage--;renderProTrades()">Zurück</button><span class="small">Seite ${tradePage+1} / ${pages}</span><button class="btn ghost" ${tradePage===pages-1?'disabled':''} onclick="tradePage++;renderProTrades()">Weiter</button>`:'';
}
function resetTradeFilters(){document.querySelectorAll('#tradeFilters input,#tradeFilters select').forEach(e=>e.value='');tradePage=0;renderProTrades();}
function renderRiskStats(){const m=F.metrics(statsTrades());proGet('riskMetrics').innerHTML=proMetric('Profit-Faktor',proNumber(m.profitFactor))+proMetric('Ø Ergebnis / Trade',m.expectancy===null?'—':money(m.expectancy))+proMetric('Max. Drawdown',money(-m.drawdown),'Realisierte Trade-Ergebnisse')+proMetric('Ø Ergebnis in R',m.averageR===null?'—':proNumber(m.averageR)+' R',m.rCount+' / '+m.count+' Trades mit Risiko')+proMetric('Längste Verlustserie',String(m.maxLossStreak))+proMetric('Plan eingehalten',m.planRate===null?'—':Math.round(m.planRate)+'%',m.planCount+' Trades mit Plan-Angabe');}
function renderWeekly(){
  const date=F.validDate(proValue('weekDate'))?proValue('weekDate'):iso();if(!proValue('weekDate'))proGet('weekDate').value=date;const w=F.week(date),rows=F.weekTrades(data.trades,date),m=F.metrics(rows),violations=rows.filter(t=>t.violation),sessions=F.groups(rows,'session'),emotions=F.groups(rows,'before');
  proGet('weekPeriod').textContent=w.start+' bis '+w.end;proGet('weekMetrics').innerHTML=proMetric('Wochen-P&L',money(m.pnl))+proMetric('Trades',String(m.count))+proMetric('Regelverletzungen',String(violations.length))+proMetric('Ø R',m.averageR===null?'—':proNumber(m.averageR)+' R',m.rCount+' Trades mit Risiko');
  const groupHTML=groups=>groups.map(g=>`<div class="session"><span>${esc(g.name)}<br><span class="small">${g.count} Trades · ${Math.round(g.winrate)}% Winrate</span></span><b class="${cls(g.pnl)}">${money(g.pnl)}</b></div>`).join('')||'<div class="empty">Keine Trades in dieser Woche.</div>';
  proGet('weekSessions').innerHTML=groupHTML(sessions);proGet('weekEmotions').innerHTML=groupHTML(emotions);proGet('weekViolations').innerHTML=violations.map(t=>`<button class="review-trade" onclick="openTradeDetail('${t.id}')"><span>${esc(t.date)} · ${esc(t.market)} · ${esc(t.violation)}</span><b class="${cls(t.pnl)}">${money(t.pnl)}</b></button>`).join('')||'<p class="small">Keine Regelverletzungen dokumentiert.</p>';
  proGet('weekReflection').value=data.reviews?.[w.start]?.reflection||'';proGet('weekFocus').value=data.reviews?.[w.start]?.focus||'';weeklyContext={owner:data.ownerId,week:w.start,base:{reflection:'',focus:'',...J.clone(data.reviews?.[w.start]||{})}};
}
function saveWeekly(){const w=F.week(proValue('weekDate')||iso());data.reviews=data.reviews||{};const base=weeklyContext?.owner===data.ownerId&&weeklyContext.week===w.start?weeklyContext.base:{reflection:'',focus:'',...(data.reviews[w.start]||{})},next={...base,reflection:proValue('weekReflection').trim(),focus:proValue('weekFocus').trim(),updated_at:new Date().toISOString()},current={reflection:'',focus:'',...(data.reviews[w.start]||{})},conflicts=[];data.reviews[w.start]=J.merge(base,next,current,'reviews.'+w.start,conflicts);weeklyContext={owner:data.ownerId,week:w.start,base:J.clone(data.reviews[w.start])};if(cloudUser)rememberConflicts(conflicts);if(save()!==false)savedToast('Wochen-Review gespeichert.');}
function downloadCSVTemplate(){const blob=new Blob(['\uFEFFDatum;Uhrzeit;Markt;Richtung;P&L;Risiko;Gebühren;Notiz;TradeId\n2026-10-06;15:35;NQ;LONG;250;250;5;IFVG Retest;demo-001\n'],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Journal-CSV-Vorlage.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function openCSVImport(){proGet('csvAccount').parentElement.hidden=false;proGet('csvAccount').required=true;csvDraft=null;proGet('csvForm').reset();fillFilter('csvAccount',data.accounts.map(a=>({value:a.id,label:a.name})),'Konto auswählen');proGet('csvMapping').innerHTML='';proGet('csvPreview').innerHTML='<p class="small">Datei auswählen, Spalten prüfen und Vorschau erstellen.</p>';proGet('csvCommit').disabled=true;proGet('csvDialog').showModal();}
async function readCSV(){const file=proGet('csvFile').files[0];csvDraft=null;proGet('csvCommit').disabled=true;if(!file)return;if(file.size>4000000)return csvError('Bitte eine CSV unter 4 MB verwenden.');const owner=data.ownerId;proGet('csvCommit').disabled=true;csvDraft=null;try{const parsed=F.csv(await file.text());if(owner!==data.ownerId||!proGet('csvDialog').open||proGet('csvFile').files[0]!==file)return;csvDraft={owner,parsed,result:null};const nt=F.ninjaMap(parsed.headers);
proGet('csvAccount').parentElement.hidden=!!nt;proGet('csvAccount').required=!nt;
if(nt){
  proGet('csvGross').checked=false;
  const sources=[...new Set(parsed.rows.map(r=>(r[nt.account]||'').trim()))];
  if(sources.length>100)throw Error('Zu viele Quellkonten.');
  csvDraft.nt=nt;
  csvDraft.sources=sources;
  proGet('csvMapping').innerHTML=sources.map((name,i)=>{
    const matches=data.accounts.filter(a=>a.name.trim().toLowerCase()===name.toLowerCase());
    return '<label>NT8 / MT5 · '+esc(name||'ohne Konto')+'<select required id="ntTarget'+i+'"><option value="">Zielkonto wählen</option>'+data.accounts.map(a=>'<option value="'+esc(a.id)+'" '+(matches.length===1&&matches[0]===a?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label>';
  }).join('');
  proGet('csvPreview').textContent='NT8 / MT5 · '+parsed.rows.length+' Zeilen. Es gelten die Zielkonten je Quelle. Datum nach Exit, / = US-Format. Bei Netto-Profit „brutto“ ausgeschaltet lassen.';
  return;
}
const guessed=F.guess(parsed.headers);proGet('csvMapping').innerHTML=Object.entries({date:'Datum *',time:'Uhrzeit',market:'Markt *',pnl:'P&L *',direction:'Richtung',risk:'Risiko',fees:'Gebühren',note:'Notiz',externalId:'Trade-ID'}).map(([key,label])=>`<div class="field"><label for="csv-${key}">${label}</label><select id="csv-${key}" data-map="${key}"><option value="-1">Nicht vorhanden</option>${parsed.headers.map((h,i)=>`<option value="${i}" ${guessed[key]===i?'selected':''}>${esc(h)}</option>`).join('')}</select></div>`).join('');proGet('csvPreview').innerHTML=`<p class="small">${parsed.rows.length} Zeilen erkannt. Datumsformate: JJJJ-MM-TT oder TT.MM.JJJJ. Uhrzeit: HH:MM.</p>`;proGet('csvCommit').disabled=true;}catch(e){if(owner!==data.ownerId||!proGet('csvDialog').open)return;csvDraft=null;csvError(e.message);}}
function csvError(message){proGet('csvPreview').innerHTML=`<p class="form-error" role="alert">${esc(message)}</p>`;proGet('csvCommit').disabled=true;}
function previewCSV(){try{if(!csvDraft)return csvError('Bitte zuerst eine CSV-Datei auswählen.');const targets=new Map(csvDraft.sources?.map((name,i)=>[name,proValue('ntTarget'+i)]));const account=proValue('csvAccount');if(!csvDraft.nt&&!data.accounts.some(a=>a.id===account))return csvError('Bitte ein Trading-Konto auswählen.');const mapping=Object.fromEntries([...document.querySelectorAll('[data-map]')].map(el=>[el.dataset.map,Number(el.value)]));csvDraft.config={targets,mapping,account,gross:proGet('csvGross').checked};const result=csvDraft.nt?F.ninjaRows(csvDraft.parsed,csvDraft.nt,csvDraft.config.targets,data.trades,csvDraft.config.gross):F.importRows(csvDraft.parsed,mapping,account,data.trades,{gross:csvDraft.config.gross});csvDraft.result=result;proGet('csvPreview').innerHTML=`<div class="notice">${result.trades.length} neue Trades · ${result.duplicates.length} Dubletten · ${result.errors.length} fehlerhafte Zeilen · Netto ${money(result.trades.reduce((sum,t)=>sum+t.pnl,0))} · Gebühren ${money(result.trades.reduce((sum,t)=>sum+t.fees,0))}</div>${result.errors.length?`<ul class="small">${result.errors.slice(0,15).map(e=>`<li>Zeile ${e.row}: ${esc(e.message)}</li>`).join('')}</ul>`:''}<div class="table-scroll"><table><tr><th>Datum / Konto / Ausführung</th><th>Markt</th><th>Richtung</th><th>P&L netto</th></tr>${result.trades.slice(0,10).map(t=>`<tr><td>${t.date} ${esc(data.accounts.find(a=>a.id===t.accountId)?.name||"")} ${executionInfo(t)}</td><td>${esc(t.market)}</td><td>${esc(t.direction)}</td><td>${money(t.pnl)}</td></tr>`).join('')}</table></div><p class="small">Vorschau der ersten 10 Trades. Fehlerhafte Zeilen und Dubletten werden nicht importiert.</p>`;proGet('csvCommit').disabled=!result.trades.length;}catch(e){csvError(e.message);}}
function commitCSV(){if(!csvDraft?.result||csvDraft.owner!==data.ownerId)return;const {mapping,account,gross}=csvDraft.config;if((csvDraft.nt?[...csvDraft.config.targets.values()]:[account]).some(id=>!data.accounts.some(a=>a.id===id)))return csvError('Das ausgewählte Konto wurde entfernt.');const result=csvDraft.nt?F.ninjaRows(csvDraft.parsed,csvDraft.nt,csvDraft.config.targets,data.trades,csvDraft.config.gross):F.importRows(csvDraft.parsed,mapping,account,data.trades,{gross});if(!result.trades.length)return csvError('Keine neuen Trades vorhanden.');const now=new Date().toISOString(),batch=crypto.randomUUID();for(const t of result.trades)data.trades.push({...t,id:crypto.randomUUID(),ownerId:data.ownerId,session:session(t.time),importBatch:batch,created_at:now,updated_at:now,liquidity:[],structure:[],ifvg:[],confirmation:[]});const persisted=save();csvDraft=null;proGet('csvDialog').close();show('trades');if(persisted!==false)savedToast(result.trades.length+' Trades importiert.');}
function renderAccountGoals(){const a=data.accounts.find(a=>a.id===window.selectedAccountId);if(!a)return;const q=F.tracker(a,data.trades),progress=q.target?Math.max(0,Math.min(100,q.pnl/q.target*100)):0,days=q.requiredDays?Math.min(100,q.qualifying/q.requiredDays*100):0;
  const html=`<div class="card tracker-card"><div class="head"><div><h2>Challenge & Payout</h2><p class="small">${a.cycleStart?'Zyklus ab '+esc(a.cycleStart):'Alle dokumentierten Trades'} · frei einstellbare Ziele</p></div><button class="btn secondary" onclick="openGoalDialog('${a.id}')">Ziele einstellen</button></div><div class="grid three">${proMetric('Zyklus-P&L',money(q.pnl),q.target?'Ziel: '+money(q.target):'Gewinnziel nicht hinterlegt')}${proMetric('Qualifizierende Tage',q.qualifying+' / '+(q.requiredDays||'—'),'Ab '+money(a.qualifyingDayTarget||0)+' Tagesgewinn')}${proMetric('Auszahlungen',money(q.payoutTotal))}</div><div class="goal-progress"><label>Gewinnziel <span>${proNumber(progress,0)}%</span><progress max="100" value="${progress}"></progress></label><label>Handelstage <span>${proNumber(days,0)}%</span><progress max="100" value="${days}"></progress></label></div><div class="notice">Realisierter Max. Drawdown: ${money(-q.drawdown)}${q.drawdownLimit?' · Hinterlegte Grenze: '+money(q.drawdownLimit)+(q.drawdown>=q.drawdownLimit?' · Grenze erreicht':''):''}. Kontostand nach dokumentierten Auszahlungen: ${money(q.balance)}.</div><p class="small">Der Drawdown basiert auf abgeschlossenen Trades. Offene Positionen und firmenspezifische Intraday-Regeln sind nicht enthalten.</p><div class="head"><h3>Auszahlungen</h3><button class="btn ghost" onclick="openPayoutDialog('${a.id}')">Auszahlung erfassen</button></div>${q.payouts.length?q.payouts.sort((x,y)=>y.date.localeCompare(x.date)).map(p=>`<div class="session"><span>${esc(p.date)} · ${esc(p.note||'Auszahlung')}</span><b>${money(p.amount)}</b><button class="btn danger" onclick="removePayout('${a.id}','${p.id}')">Entfernen</button></div>`).join(''):'<p class="small">Noch keine Auszahlung dokumentiert.</p>'}</div>`;proGet('accountDetail').insertAdjacentHTML('beforeend',html);
}
let goalContext=null,payoutContext=null,weeklyContext=null;
function openGoalDialog(id){const a=data.accounts.find(a=>a.id===id);if(!a)return;goalContext={id,owner:data.ownerId,base:{profitTarget:0,requiredDays:0,qualifyingDayTarget:0,maxDrawdown:0,cycleStart:'',...J.clone(a)}};for(const [el,key] of [['goalProfit','profitTarget'],['goalDays','requiredDays'],['goalDayProfit','qualifyingDayTarget'],['goalDrawdown','maxDrawdown'],['goalStart','cycleStart']])proGet(el).value=a[key]??(key==='cycleStart'?'':0);proGet('goalDialog').showModal();}
function openPayoutDialog(id){payoutContext={id,owner:data.ownerId};proGet('payoutForm').reset();proGet('payoutDate').value=iso();proGet('payoutDialog').showModal();}
async function removePayout(accountId,id){const owner=data.ownerId;if(!await confirmAction('Diese dokumentierte Auszahlung entfernen?',{title:'Auszahlung entfernen?',label:'Entfernen',danger:true})||owner!==data.ownerId)return;const a=data.accounts.find(a=>a.id===accountId);if(!a?.payouts?.[id])return;delete a.payouts[id];a.updated_at=new Date().toISOString();if(save()!==false)savedToast('Auszahlung entfernt.');renderAccounts();}
function resetProState(){resetFeed();resetPeriodProfile();if(typeof resetAdvisor==='function')resetAdvisor();resetDailyEditor();window.dashboardAccountId='';proGet('dashboardAccount').value='';window.selectedCalendarDate=null;window.calendarAccountId='';window.statsAccountId='';proGet('statsAccount').value='';proGet('dayDetail').innerHTML='';editingTrade=null;detailTrade=null;csvDraft=null;goalContext=null;payoutContext=null;weeklyContext=null;coachEpoch++;coachLists={outgoing:[],incoming:[]};const c=proGet('coachContent');if(c)c.innerHTML='';proGet('zoomImage').removeAttribute?.('src');for(const id of ['tradeDetailBody','receivedTradeBody','csvMapping','csvPreview']){const e=proGet(id);if(e)e.innerHTML='';}for(const id of ['shareForm','csvForm','goalForm','payoutForm'])proGet(id)?.reset();proGet('tradeHeading').textContent='Trade erfassen';proGet('cancelTradeEdit').hidden=true;proGet('removeTradeImage').hidden=true;for(const id of ['weekDate','weekReflection','weekFocus'])proGet(id).value='';document.querySelectorAll('#tradeFilters input,#tradeFilters select').forEach(e=>e.value='');tradePage=0;}
async function refreshCoach(){const owner=cloudUser?.id,epoch=++coachEpoch;if(!owner){proGet('coachContent').innerHTML='<div class="empty">Bitte anmelden, um Freigaben zu verwalten.</div>';return;}proGet('coachContent').innerHTML='<p class="small">Freigaben werden geladen …</p>';try{const r=await sb.rpc('coach_share_list');if(owner!==cloudUser?.id||epoch!==coachEpoch)return;if(r.error)throw r.error;coachLists=r.data;proGet('coachContent').innerHTML=`<h3>Von dir freigegeben</h3>${coachLists.outgoing.length?coachLists.outgoing.map(s=>`<div class="session"><span>${esc(s.recipient_email)}<br><span class="small">${esc(s.trade_date||'Trade entfernt')} · ${esc(s.market||'')} · ${s.include_notes?'Notizen freigegeben':'Ohne Notizen'}</span></span><button class="btn danger" onclick="revokeCoachShare('${s.id}')">Widerrufen</button></div>`).join(''):'<p class="small">Keine aktiven Freigaben.</p>'}<h3>Für dich freigegeben</h3>${coachLists.incoming.length?coachLists.incoming.map(s=>`<button class="review-trade" onclick="openReceivedTrade('${s.share_id}')"><span>${esc(s.owner_name||'Journal-Mitglied')}<br><span class="small">${esc(s.trade.date)} · ${esc(s.trade.market)}</span></span><b class="${cls(s.trade.pnl)}">${money(s.trade.pnl)}</b></button>`).join(''):'<p class="small">Noch keine Trades für dich freigegeben.</p>'}`;}catch(e){if(owner===cloudUser?.id&&epoch===coachEpoch)proGet('coachContent').innerHTML=`<p class="form-error">${esc(e.message)}</p>`;}}
function openShareDialog(){if(!detailTrade||detailTrade.owner!==data.ownerId)return;if(!cloudUser)return toast('Bitte anmelden, um diesen Trade freizugeben.','info');proGet('tradeDetailDialog').close();proGet('shareForm').reset();proGet('shareError').hidden=true;proGet('shareDialog').showModal();}
async function revokeCoachShare(id){const owner=cloudUser?.id;if(!await confirmAction('Der Coach kann diesen Trade danach nicht mehr über die App abrufen.',{title:'Freigabe widerrufen?',label:'Widerrufen',danger:true})||owner!==cloudUser?.id)return;try{const r=await sb.rpc('coach_share_revoke',{share_id:id});if(owner!==cloudUser?.id)return;if(r.error)throw r.error;if(!r.data)throw new Error('Freigabe nicht mehr vorhanden.');toast('Freigabe widerrufen.');refreshCoach();}catch(e){toast(e.message,'error');}}
async function openReceivedTrade(id){const owner=cloudUser?.id;try{const r=await sb.rpc('coach_share_read',{share_id:id});if(owner!==cloudUser?.id)return;if(r.error)throw r.error;if(!r.data)throw new Error('Diese Freigabe ist nicht mehr verfügbar.');proGet('receivedTradeTitle').textContent=(r.data.owner_name||'Journal-Mitglied')+' · '+r.data.trade.market;proGet('receivedTradeBody').innerHTML=tradeDetailsHTML(r.data.trade,{coach:true});proGet('receivedTradeDialog').showModal();}catch(e){toast(e.message,'error');refreshCoach();}}
function initPro(){
  proGet('preflightRows').innerHTML=F.checklist.map(([key,label,hint])=>`<label class="preflight-row"><input type="checkbox" id="preflight-${key}" onchange="updatePreflight()"><span><b>${label}</b><span class="small">${hint}</span></span></label>`).join('');updatePreflight();
  renderTrades=renderProTrades;const originalStats=renderStats;renderStats=()=>{originalStats();renderRiskStats();};const originalDaily=renderDaily;renderDaily=()=>{originalDaily();renderWeekly();};const originalAccount=renderAccountDetail;renderAccountDetail=()=>{originalAccount();renderAccountGoals();};
  for(const el of document.querySelectorAll('#tradeFilters input,#tradeFilters select'))el.addEventListener('input',()=>{tradePage=0;renderProTrades();});
  proGet('weekDate').onchange=()=>{if(proValue('weekDate')&&F.validDate(proValue('weekDate')))renderWeekly();};proGet('csvFile').onchange=readCSV;proGet('csvForm').addEventListener('change',e=>{if(e.target.id!=='csvFile')proGet('csvCommit').disabled=true;});
  proGet('goalForm').onsubmit=e=>{e.preventDefault();const c=goalContext,a=data.accounts.find(a=>a.id===c?.id);if(!a||c.owner!==data.ownerId)return;const vals={profitTarget:Number(proValue('goalProfit')),requiredDays:Number(proValue('goalDays')),qualifyingDayTarget:Number(proValue('goalDayProfit')),maxDrawdown:Number(proValue('goalDrawdown')),cycleStart:proValue('goalStart')};if(![vals.profitTarget,vals.requiredDays,vals.qualifyingDayTarget,vals.maxDrawdown].every(v=>Number.isFinite(v)&&v>=0)||!Number.isInteger(vals.requiredDays)||vals.cycleStart&&!F.validDate(vals.cycleStart))return;const current={profitTarget:0,requiredDays:0,qualifyingDayTarget:0,maxDrawdown:0,cycleStart:'',...a},conflicts=[];Object.assign(a,J.merge(c.base,{...c.base,...vals,updated_at:new Date().toISOString()},current,'accounts.'+a.id,conflicts));if(cloudUser)rememberConflicts(conflicts);proGet('goalDialog').close();if(save()!==false)savedToast('Kontoziele gespeichert.');renderAccounts();};
  proGet('payoutForm').onsubmit=e=>{e.preventDefault();const c=payoutContext,a=data.accounts.find(a=>a.id===c?.id),amount=Number(proValue('payoutAmount')),date=proValue('payoutDate');if(!a||c.owner!==data.ownerId||!Number.isFinite(amount)||amount<=0||!F.validDate(date))return;const id=crypto.randomUUID();a.payouts=a.payouts||{};a.payouts[id]={id,date,amount,note:proValue('payoutNote').trim(),updated_at:new Date().toISOString()};a.updated_at=new Date().toISOString();proGet('payoutDialog').close();if(save()!==false)savedToast('Auszahlung gespeichert.');renderAccounts();};
  proGet('shareForm').onsubmit=async e=>{e.preventDefault();const owner=cloudUser?.id,trade=detailTrade,button=proGet('shareSubmit');if(!owner||trade?.owner!==owner)return;button.disabled=true;try{const ok=await syncRoundTrip(false);if(owner!==cloudUser?.id||trade.owner!==data.ownerId)return;if(!ok||!J.equal(data,cloudCache.base))throw new Error('Bitte zuerst den Cloud-Abgleich abschließen.');const r=await sb.rpc('coach_share_create',{trade_id:trade.id,coach_email:proValue('coachEmail').trim(),include_notes:proGet('shareNotes').checked,include_psychology:proGet('sharePsychology').checked,include_screenshot:proGet('shareScreenshot').checked});if(owner!==cloudUser?.id)return;if(r.error)throw r.error;proGet('shareDialog').close();toast('Trade für den Coach freigegeben.');refreshCoach();}catch(e){if(owner===cloudUser?.id){proGet('shareError').textContent=e.message;proGet('shareError').hidden=false;}}finally{button.disabled=false;}};
  render();
}
document.addEventListener('DOMContentLoaded',initPro);
async function loadInbox(){
  const owner=data.ownerId;
  try{
    if(!sb||!owner||cloudUser?.id!==owner)throw Error('Bitte anmelden.');
    const rows=[feedHeaders];
    for(let start=0;start<5000;start+=500){
      const response=await sb.from('ifvg_inbox').select('trade').eq('user_id',owner).order('source_key').range(start,start+499);
      if(response.error)throw response.error;
      if(data.ownerId!==owner||!proGet('csvDialog').open)return;
      rows.push(...response.data.map(x=>x.trade));
      if(response.data.length<500)break;
    }
    if(rows.length===1)throw Error('Eingang leer.');
    const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\n');
    const dt=new DataTransfer();
    dt.items.add(new File([csv],'Eingang.csv',{type:'text/csv'}));
    proGet('csvFile').files=dt.files;
    proGet('csvGross').checked=false;
    await readCSV();
  }catch(e){csvError(e.message)}
}

// Device-local opt-in. The bridge never writes to the journal document directly.
const feedKey=owner=>'ifvg.nt8.v1.'+owner;
let feedBusy=false, feedRevision=0, feedOwner;
function feedConfig(owner){
  return new Map(JSON.parse(localStorage.getItem(feedKey(owner))||'[]'));
}
function feedStatus(message){
  proGet('ntStatus').textContent=message;
}
function resetFeed(){
  feedRevision++;
  if(!proGet('ntStatus'))return;
  proGet('ntAccounts').replaceChildren();
  feedStatus('Status abrufen und Konten prüfen.');
}
function configureFeed(names,targets,owner){
  const area=proGet('ntAccounts');
  area.replaceChildren();
  if(!names.length)return;
  const inputs=names.map(name=>{
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent=name;
    select.add(new Option('Kein Auto-Import',''));
    data.accounts.forEach(a=>select.add(new Option(a.name,a.id)));
    select.value=targets.get(name)||'';
    label.append(select);
    area.append(label);
    return select;
  });
  const button=document.createElement('button');
  button.className='btn secondary';
  button.textContent='Auto-Import auf diesem Gerät aktivieren';
  button.onclick=()=>{
    if((!globalThis.ifvgLocal&&owner!==cloudUser?.id)||owner!==data.ownerId||feedBusy)return;
    const pairs=names.map((name,i)=>[name,inputs[i].value]).filter(p=>p[1]);
    if(!pairs.length||pairs.length!==new Set(pairs.map(p=>p[1])).size)
      return feedStatus('Bitte getrennte Zielkonten wählen.');
    if(!confirm('Alle verfügbaren und künftigen NT8-Abschlüsse der ausgewählten Konten übernehmen? Gebühren und Historie vorher prüfen.'))return;
    localStorage.setItem(feedKey(owner),JSON.stringify(pairs));
    feedRevision++;
    syncFeed(true);
  };
  area.append(button);
}
async function syncFeed(manual=false){
  if(feedBusy||document.hidden)return;
  if(globalThis.ifvgLocal)return globalThis.ifvgLocal.sync(manual);
  const owner=cloudUser?.id,epoch=cloudEpoch,revision=feedRevision;
  if(!owner||owner!==data.ownerId||!sb){
    if(manual)feedStatus('Bitte im Journal anmelden.');
    return;
  }
  const active=()=>owner===cloudUser?.id&&owner===data.ownerId&&epoch===cloudEpoch&&revision===feedRevision;
  feedBusy=true;
  try{
    const targets=feedConfig(owner);
    if(!manual&&!targets.size)return;
    const status=await sb.from('ifvg_status').select('accounts,last_sync').eq('user_id',owner).maybeSingle();
    if(!active())return;
    if(status.error)throw status.error;
    const last=status.data;
    const fresh=last&&Date.now()-Date.parse(last.last_sync)<150000;
    const names=fresh?last.accounts:[];
    const info=(fresh?'Brücke aktiv · '+names.length+' NT-Konten gemeldet':'Keine aktuelle Verbindung')+
      (last?' · Letzte Übertragung '+new Date(last.last_sync).toLocaleString('de-DE'):'');
    if(manual)configureFeed(names,targets,owner);
    feedStatus(info+' · Auto-Import '+(targets.size?'aktiv':'aus'));
    if(!targets.size||proGet('csvDialog').open)return;
    let count=0;
    for(const [name,id] of targets){
      const result=await sb.from('ifvg_inbox').select('receipt,trade').eq('user_id',owner)
        .is('accepted_at',null).eq('trade->>0',name).like('trade->>10','NT8:%').order('receipt').limit(100);
      if(!active())return;
      if(result.error)throw result.error;
      if(!result.data.length)continue;
      if(!await syncRoundTrip(false)||!active()||proGet('csvDialog').open)return;
      if(!data.accounts.some(a=>a.id===id))return feedStatus('Zielkonto fehlt. Zuordnung prüfen.');
      const parsed={headers:feedHeaders,rows:result.data.map(x=>x.trade)};
      const batch=F.ninjaRows(parsed,F.ninjaMap(feedHeaders),targets,data.trades,false);
      if(batch.errors.length)return feedStatus('Fehler im Eingang. Bitte CSV-Vorschau prüfen.');
      const receipts=new Map(result.data.map(x=>[x.trade[10],x.receipt]));
      if(receipts.size!==result.data.length||parsed.rows.some(r=>r[0]!==name||!r[10].startsWith('NT8:')))
        throw Error('Eingang inkonsistent');
      const now=new Date().toISOString();
      const additions=batch.trades.map(t=>({...t,id:receipts.get(t.sourceTradeId),ownerId:owner,
        session:session(t.time),created_at:now,updated_at:now,liquidity:[],structure:[],ifvg:[],confirmation:[]}));
      if(additions.some(t=>data.trades.some(old=>old.id===t.id)))return feedStatus('Importkonflikt. Konto prüfen.');
      if(additions.length){
        data.trades.push(...additions);
        save();
        count+=additions.length;
        if(!await syncRoundTrip(false)||!active())return;
      }
      // Only acknowledge rows that are also present in the confirmed cloud copy.
      const base=cloudCache.base;
      if(!base.accounts.some(a=>a.id===id))return;
      const verified=F.ninjaRows(parsed,F.ninjaMap(feedHeaders),targets,base.trades,false);
      if(verified.duplicates.length!==parsed.rows.length)return;
      const ack=await sb.from('ifvg_inbox').update({accepted_at:now}).eq('user_id',owner)
        .in('receipt',[...receipts.values()]).is('accepted_at',null);
      if(!active())return;
      if(ack.error)throw ack.error;
    }
    feedStatus(info+' · Auto-Import aktiv · '+count+' neu');
  }catch(e){
    if(active())feedStatus('Abgleich fehlgeschlagen. Verbindung, Anmeldung und status.sql prüfen.');
  }finally{feedBusy=false}
}
const feedHeaders=['Account','Instrument','Market pos.','Qty','Entry price','Exit price','Entry time','Exit time','Profit','Commission','Trade ID'];
document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.createElement('details');
  panel.innerHTML='<summary>NinjaTrader · Verbindung und Auto-Import</summary><p class="small" role="status" id="ntStatus">Status abrufen und Konten prüfen.</p><button class="btn secondary" id="ntCheck">Status abrufen</button> <button class="btn ghost" id="ntStop">Auto-Import stoppen</button><div class="formgrid" id="ntAccounts"></div>';
  proGet('tradeFilters').before(panel);
  proGet('ntCheck').onclick=()=>syncFeed(true);
  proGet('ntStop').onclick=()=>{
    localStorage.removeItem(feedKey(data.ownerId));
    resetFeed();
    feedStatus('Auto-Import auf diesem Gerät aus.');
  };
  if(typeof sb!=='undefined'&&sb)sb.auth.onAuthStateChange(event=>{
    if(event==='SIGNED_OUT')resetFeed();
  });
  panel.ontoggle=()=>{if(panel.open)syncFeed(true)};
  setInterval(()=>syncFeed(),60000);
  document.addEventListener('visibilitychange',()=>syncFeed());
  window.addEventListener('storage',e=>{if(e.key===feedKey(data.ownerId))resetFeed()});
});
