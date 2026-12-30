/* Pure journal calculations and CSV parsing, shared by UI and tests. */
(function(root){
  const checklist=[['bias','HTF-Bias bestimmt','4H bis 24H: Richtung und relevante Liquiditätsabgriffe.'],['zone','Liquiditätszone markiert','1H bis 15M: Highs, Lows, FVGs oder Orderblöcke.'],['sweep','Liquidity Sweep erfolgt','Externe Liquidität abgegriffen.'],['internal','Interne Liquidität geprüft','Interne Buy-/Sell-Side oder FVG im Entry-Bereich.'],['ifvg','IFVG mit Displacement','Relevante FVGs der Entry-Timeframes invertiert.'],['smt','SMT geprüft','Vergleichsmarkt auf Divergenz geprüft.'],['cisd','CISD / Retest geprüft','Richtungswechsel und geplanter Entry bestätigt.'],['target','Ziel und Risiko festgelegt','Ziel-Liquidität, Stop und geplantes Risiko dokumentiert.']];
  function ordered(trades){return [...trades].sort((a,b)=>(a.date+(a.time||'')+(a.created_at||'')+a.id).localeCompare(b.date+(b.time||'')+(b.created_at||'')+b.id));}
  function multiple(t){const risk=Number(t.risk);return Number.isFinite(risk)&&risk>0?Number(t.pnl)/risk:null;}
  function metrics(trades){
    let pnl=0,winSum=0,lossSum=0,wins=0,losses=0,peak=0,drawdown=0,streak=0,maxLossStreak=0;
    const rs=[];for(const t of ordered(trades)){const p=Number(t.pnl)||0;pnl+=p;if(p>0){wins++;winSum+=p;}if(p<0){losses++;lossSum-=p;streak++;}else streak=0;maxLossStreak=Math.max(maxLossStreak,streak);peak=Math.max(peak,pnl);drawdown=Math.max(drawdown,peak-pnl);const r=multiple(t);if(r!==null)rs.push(r);}
    const plans=trades.filter(t=>['Ja','Nein','Teilweise'].includes(t.plan));
    return {count:trades.length,pnl,wins,losses,breakeven:trades.length-wins-losses,winrate:trades.length?wins/trades.length*100:0,profitFactor:lossSum?winSum/lossSum:winSum?Infinity:null,expectancy:trades.length?pnl/trades.length:null,drawdown,maxLossStreak,rCount:rs.length,averageR:rs.length?rs.reduce((a,b)=>a+b,0)/rs.length:null,planCount:plans.length,planRate:plans.length?plans.filter(t=>t.plan==='Ja').length/plans.length*100:null};
  }
  function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T12:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===value;}
  function week(date){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const start=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return {start,end:d.toISOString().slice(0,10)};}
  function weekTrades(trades,date){const w=week(date);return trades.filter(t=>t.date>=w.start&&t.date<=w.end);}
  function groups(trades,key){const map=new Map();for(const t of trades){const name=String(t[key]||'Nicht dokumentiert');if(!map.has(name))map.set(name,[]);map.get(name).push(t);}return [...map].map(([name,rows])=>({name,...metrics(rows)})).sort((a,b)=>b.pnl-a.pnl);}
  function tracker(account,trades){
    const rows=ordered(trades.filter(t=>t.accountId===account.id&&(!account.cycleStart||t.date>=account.cycleStart))),m=metrics(rows),days={};for(const t of rows)days[t.date]=(days[t.date]||0)+Number(t.pnl);
    const threshold=Math.max(0,Number(account.qualifyingDayTarget)||0),qualifying=Object.values(days).filter(v=>v>0&&v>=threshold).length;
    const payouts=Object.values(account.payouts||{}).filter(p=>p&&Number.isFinite(Number(p.amount))&&Number(p.amount)>0);
    const all=metrics(trades.filter(t=>t.accountId===account.id));
    return {...m,qualifying,dayCount:Object.keys(days).length,target:Math.max(0,Number(account.profitTarget)||0),requiredDays:Math.max(0,Number(account.requiredDays)||0),drawdownLimit:Math.max(0,Number(account.maxDrawdown)||0),balance:(Number(account.size)||0)+all.pnl-payouts.reduce((n,p)=>n+Number(p.amount),0),payoutTotal:payouts.reduce((n,p)=>n+Number(p.amount),0),payouts};
  }
  function filter(trades,f={}){const q=String(f.search||'').trim().toLowerCase();return ordered(trades).reverse().filter(t=>(!f.account||t.accountId===f.account)&&(!f.from||t.date>=f.from)&&(!f.to||t.date<=f.to)&&(!f.market||t.market===f.market)&&(!f.session||t.session===f.session)&&(!f.setup||(t.setup||'IFVG')===f.setup)&&(!q||[t.market,t.note,t.setup,t.session,t.direction,...(t.confirmation||[])].join(' ').toLowerCase().includes(q)));}
  function number(value){let s=String(value??'').trim().replace(/[\s$€]/g,'');if(!s)return null;if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');else if(s.includes(','))s=s.replace(',','.');return /^[-+]?\d+(\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;}
  function csv(text){
    text=String(text).replace(/^\uFEFF/,'');const first=text.split(/\r?\n/)[0];const counts=[',',';','\t'].map(d=>[d,(first.match(new RegExp(d==='\t'?'\t':d,'g'))||[]).length]);const delim=counts.sort((a,b)=>b[1]-a[1])[0][0];
    const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else if(quoted)quoted=false;else if(field==='')quoted=true;else throw new Error('Ungültiges Anführungszeichen in CSV.');}else if(c===delim&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field='';}else field+=c;}
    if(quoted)throw new Error('CSV enthält ein nicht geschlossenes Textfeld.');row.push(field);if(row.some(x=>x.trim()))rows.push(row);if(rows.length<2)throw new Error('CSV benötigt eine Kopfzeile und mindestens einen Trade.');if(rows.length>5001)throw new Error('Bitte maximal 5.000 Trades pro Datei importieren.');const headers=rows.shift().map(h=>h.trim());if(new Set(headers).size!==headers.length)throw new Error('CSV-Kopfzeilen müssen eindeutig sein.');return {headers,rows};
  }
  const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9äöü]/g,'');
  function guess(headers){const aliases={date:['date','datum','tradedate','closedate','closingdate'],time:['time','uhrzeit','tradetime','closetime'],market:['market','markt','symbol','instrument','contract','contracts'],pnl:['pnl','netpnl','netprofit','realizedpnl','profitloss','profit','pl','realizedpl','ergebnis'],direction:['direction','richtung','side','buysell'],risk:['risk','risiko','plannedrisk'],fees:['fees','gebühren','commission','commissions'],note:['note','notes','notiz','comment'],externalId:['tradeid','orderid','executionid','id']};const out={};for(const [key,names] of Object.entries(aliases))out[key]=headers.findIndex(h=>names.includes(norm(h)));return out;}
  function dateValue(value){let s=String(value||'').trim().split(/[ T]/)[0];let m;if((m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)))s=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return validDate(s)?s:null;}
  function fingerprint(t){return t.externalId?'id|'+t.accountId+'|'+t.externalId:'row|'+[t.accountId,t.date,t.time||'',String(t.market).trim().toUpperCase(),t.direction||'',Number(t.pnl)].join('|');}
  function importRows(parsed,mapping,accountId,existing,{gross=false}={}){
    const seen=new Set(existing.map(fingerprint)),result=[],errors=[],duplicates=[];
    if(['date','market','pnl'].some(k=>mapping[k]===undefined||Number(mapping[k])<0))throw new Error('Bitte Datum, Markt und P&L zuordnen.');
    parsed.rows.forEach((row,i)=>{const get=k=>Number(mapping[k])>=0?String(row[Number(mapping[k])]??'').trim():'';const date=dateValue(get('date')),rawPnl=number(get('pnl')),rawFees=number(get('fees')),rawRisk=number(get('risk'));const tm=get('time')||'00:00',time=tm.slice(0,5);const dir=get('direction').toUpperCase(),direction=['BUY','B','LONG','KAUF'].includes(dir)?'LONG':['SELL','S','SHORT','VERKAUF'].includes(dir)?'SHORT':dir;
      const issue=row.length!==parsed.headers.length?'Anzahl der Spalten stimmt nicht':!date?'Ungültiges Datum':rawPnl===null?'Ungültiges P&L':!get('market')?'Markt fehlt':!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(tm)?'Uhrzeit muss HH:MM sein':!['','LONG','SHORT'].includes(direction)?'Richtung muss LONG/SHORT oder BUY/SELL sein':get('fees')&&(rawFees===null||rawFees<0)?'Ungültige Gebühren':get('risk')&&(rawRisk===null||rawRisk<=0)?'Risiko muss positiv sein':null;
      if(issue){errors.push({row:i+2,message:issue});return;}const t={accountId,date,time,market:get('market').toUpperCase(),direction,pnl:rawPnl-(gross?(rawFees||0):0),risk:rawRisk,fees:rawFees||0,note:get('note'),externalId:get('externalId'),setup:'CSV-Import'};const key=fingerprint(t);if(seen.has(key)){duplicates.push(i+2);return;}seen.add(key);result.push(t);
    });return {trades:result,errors,duplicates};
  }
  function performanceSeries(trades){const days=new Map();for(const t of trades){if(!validDate(t.date))continue;const row=days.get(t.date)||{date:t.date,daily:0,count:0};row.daily+=Number(t.pnl)||0;row.count++;days.set(t.date,row);}let total=0;return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({...r,cumulative:total+=r.daily}));}
  // Fixed-capital return of documented net P&L; never average account percentages.
  function profitability(trades,accounts,account=''){
    const selected=accounts.filter(a=>!account||a.id===account),ids=new Set(selected.map(a=>a.id));
    const rows=ordered(trades.filter(t=>ids.has(t.accountId)&&validDate(t.date)&&Number.isFinite(Number(t.pnl))));
    const missing=selected.filter(a=>!Number.isFinite(Number(a.size))||Number(a.size)<=0),capital=selected.reduce((n,a)=>n+(Number(a.size)>0&&Number.isFinite(Number(a.size))?Number(a.size):0),0);
    const available=selected.length>0&&!missing.length&&Number.isFinite(capital)&&capital>0,m=metrics(rows);
    return {rows,metrics:m,capital,missing,available,percent:available?m.pnl/capital*100:null,series:performanceSeries(rows).map(r=>({...r,percent:available?r.cumulative/capital*100:null,dailyPercent:available?r.daily/capital*100:null}))};
  }
  function addDays(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
  function periodBounds(date,kind='week'){
    if(!validDate(date)||!['week','month'].includes(kind))return null;
    if(kind==='week')return week(date);
    const d=new Date(date+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1,0);return {start:date.slice(0,7)+'-01',end:d.toISOString().slice(0,10)};
  }
  function shiftPeriod(date,kind,offset){const b=periodBounds(date,kind);if(!b||!Number.isInteger(offset))return null;if(kind==='week')return addDays(b.start,offset*7);const d=new Date(b.start+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,10);}
  function periodProfile(trades,accounts,{date,kind='week',account='',today=date}={}){
    const bounds=periodBounds(date,kind);if(!bounds||!validDate(today))return null;
    const ongoing=today>=bounds.start&&today<=bounds.end,end=ongoing?today:bounds.end,previous=periodBounds(shiftPeriod(date,kind,-1),kind);
    const days=Math.round((new Date(end+'T12:00:00Z')-new Date(bounds.start+'T12:00:00Z'))/86400000)+1;
    const previousEnd=ongoing?[previous.end,addDays(previous.start,days-1)].sort()[0]:previous.end;
    const inRange=(from,to)=>profitability(trades.filter(t=>t.date>=from&&t.date<=to),accounts,account),current=inRange(bounds.start,end),prior=inRange(previous.start,previousEnd),m=current.metrics;
    const known=current.rows.filter(t=>['Ja','Nein','Teilweise'].includes(t.plan)),kept=known.filter(t=>t.plan==='Ja'&&!String(t.violation||'').trim());
    const emotions=groups(current.rows.filter(t=>String(t.before||'').trim()),'before').sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    return {kind,start:bounds.start,end:bounds.end,through:end,ongoing,future:bounds.start>today,previous:{start:previous.start,end:previousEnd},current,prior,delta:{pnl:m.pnl-prior.metrics.pnl,winrate:m.count&&prior.metrics.count?m.winrate-prior.metrics.winrate:null},plan:{kept:kept.length,known:known.length},emotions};
  }
  function niceScale(values){let min=0,max=0;for(const v of values){if(Number.isFinite(v)){min=Math.min(min,v);max=Math.max(max,v);}}if(min===max){min=-1;max=1;}const span=max-min,pad=span*.08;min=min<0?min-pad:0;max=max>0?max+pad:0;const raw=(max-min)/5,power=10**Math.floor(Math.log10(raw)),ratio=raw/power,step=Math.max(.01,(ratio<=1?1:ratio<=2?2:ratio<=5?5:10)*power);min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;const ticks=[];for(let i=0;i<=Math.round((max-min)/step);i++)ticks.push(Number((min+i*step).toFixed(8)));return {min,max,step,ticks};}
  function stamp(s){
    s=s.replace(/^(\d{2})(\d{2})(\d{4})(?=[ T])/,'$1.$2.$3');
    const m=s.match(/^(\d{1,4})([-./])(\d{1,2})\2(\d{1,4})[ T](\d{1,2}):([0-5]\d)(?::([0-5]\d)(\.\d+)?)?\s*(AM|PM)?$/i);
    if(!m)return null;
    const [,a,sep,b,c,h,min,sec='00',frac='',ampm]=m;
    const pad=v=>String(v).padStart(2,'0');
    const [year,month,day]=sep==='-'?[a,b,c]:sep==='/'?[c,a,b]:[c,b,a];
    const date=year+'-'+pad(month)+'-'+pad(day);
    if(!validDate(date)||(ampm?(+h<1||+h>12):+h>23))return null;
    const hour=ampm?+h%12+(/pm/i.test(ampm)?12:0):+h;
    return date+'T'+pad(hour)+':'+min+':'+sec+frac.replace(/0+$/,'').replace(/\.$/,'');
  }
  function ninjaMap(headers){
    const fields={
      account:'account konto',market:'instrument symbol',direction:'marketpos marketposition marktposition position side richtung',
      quantity:'qty quantity menge anzahl kontrakte',entry:'entryprice einstiegspreis eintrittspreis',
      exit:'exitprice ausstiegspreis austrittspreis',entryAt:'entrytime einstiegszeit eintrittszeit',
      exitAt:'exittime ausstiegszeit austrittszeit',pnl:'profit gewinn gewinnverlust pnl netprofit',
      clearing:'clearingfee',exchange:'exchangefee',ip:'ipfee',nfa:'nfafee',
      fees:'commission provision kommission gebühren fees',mae:'mae',mfe:'mfe',etd:'etd',sourceId:'tradeid'
    };
    const map=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,headers.findIndex(h=>v.split(' ').includes(norm(h)))]));
    if(map.entryAt<0&&map.exitAt<0||map.entry<0&&map.exit<0&&map.exitAt<0)return null;
    const missing=['market','direction','quantity','entry','exit','entryAt','exitAt','pnl'].filter(k=>map[k]<0);
    if(missing.length)throw Error('Unvollständiger Trades-Export. Fehlende Felder: '+missing.join(', '));
    return map;
  }
  function ninjaRows(parsed,map,targets,existing,gross){
    const trades=[],errors=[],duplicates=[],seen=new Set(existing.map(fingerprint));
    const signature=t=>JSON.stringify([t.accountId,t.market,t.direction,t.quantity,t.entry,t.exit,t.entryAt?.slice(0,19),t.exitAt?.slice(0,19)]);
    const anonymous=new Set(), identified=new Set(), sourceKeys=new Set();
    function remember(t){
      if(/^(NT8|MT5):/.test(t.sourceTradeId||''))sourceKeys.add(t.externalId);
      if(t.entryAt)(t.sourceTradeId?identified:anonymous).add(signature(t));
    }
    existing.forEach(remember);
    parsed.rows.forEach((row,i)=>{
      try{
        const get=k=>(row[map[k]]||'').trim();
        const accountId=targets.get(get('account'));
        const entryAt=stamp(get('entryAt')),exitAt=stamp(get('exitAt'));
        const market=get('market').toUpperCase(),direction=get('direction').toUpperCase();
        if(!accountId||row.length!==parsed.headers.length||!market||!['LONG','SHORT'].includes(direction))throw Error('Konto, Spalten, Markt oder Richtung prüfen');
        if(!entryAt||!exitAt||entryAt>exitAt)throw Error('Entry-/Exit-Zeit prüfen');
        const values={};
        for(const k of ['quantity','entry','exit','pnl','fees','mae','mfe','etd']){
          const n=number(get(k));
          if(n===null&&(get(k)||['quantity','entry','exit','pnl'].includes(k)))throw Error('Ungültiger Wert: '+k);
          values[k]=n;
        }
        const {quantity,entry,exit}=values;
        if(quantity<=0||(!get('sourceId').startsWith('MT5:')&&!Number.isSafeInteger(quantity)))throw Error('Kontraktzahl prüfen');
        const feeDetails={commission:Math.abs(values.fees??0)};
        for(const k of ['clearing','exchange','ip','nfa']){
          if(!get(k))continue;
          const amount=number(get(k));
          if(amount===null)throw Error('Ungültige Gebühr: '+k);
          feeDetails[k]=Math.abs(amount);
        }
        const fees=Number(Object.values(feeDetails).reduce((sum,v)=>sum+v,0).toFixed(8));
        const externalId='nt8:'+JSON.stringify(get('sourceId')?[get('account'),get('sourceId')]:[market,direction,quantity,entryAt,exitAt,entry,exit]);
        const t={...values,feeDetails,sourceTradeId:get('sourceId'),accountId,market,direction,entryAt,exitAt,externalId,fees,sourceAccount:get('account'),
          date:exitAt.slice(0,10),time:exitAt.slice(11,16),pnl:values.pnl-(gross?fees:0),setup:get('sourceId').startsWith('MT5:')?'MT5':'NinjaTrader',note:'',risk:null};
        const key=fingerprint(t);
        if(seen.has(key)||sourceKeys.has(externalId)||(t.sourceTradeId&&anonymous.has(signature(t)))||(!t.sourceTradeId&&identified.has(signature(t))))duplicates.push(i+2);
        else {remember(t);seen.add(key);trades.push(t)}
      }catch(e){errors.push({row:i+2,message:e.message})}
    });
    return {trades,errors,duplicates};
  }
  const api={ninjaMap,ninjaRows,periodBounds,shiftPeriod,periodProfile,profitability,performanceSeries,niceScale,checklist,ordered,multiple,metrics,validDate,week,weekTrades,groups,tracker,filter,number,csv,guess,importRows,fingerprint};root.JournalFeatures=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
