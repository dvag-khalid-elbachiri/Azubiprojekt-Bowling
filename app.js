/* ========== Bowling – app.js (v2.1) ========== */

// --- XSS-Schutz ---
function escHtml(str){
  if(str===null||str===undefined) return '';
  const d=document.createElement('div');
  d.textContent=String(str);
  return d.innerHTML;
}

// --- Toast-System ---
function showToast(msg,type='info',duration=3000,action=null){
  const c=document.getElementById('toastContainer');
  const t=document.createElement('div');
  t.className=`toast toast-${type}`;
  t.setAttribute('role','status');
  const icons={success:'✅',error:'❌',info:'ℹ️',warning:'⚠️'};
  t.innerHTML=`<span class="toast-icon">${icons[type]||'ℹ️'}</span><span class="toast-msg">${escHtml(msg)}</span>`;
  if(action&&action.label){
    const btn=document.createElement('button');
    btn.className='toast-action';
    btn.textContent=action.label;
    btn.onclick=()=>{if(action.onClick)action.onClick();t.classList.remove('show');setTimeout(()=>t.remove(),300);};
    t.appendChild(btn);
  }
  c.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show'));
  setTimeout(()=>{t.classList.remove('show');setTimeout(()=>t.remove(),300);},duration);
}

// --- State ---
let _currentEntries=[];
let _gameFieldCount=1;
let _editIdx=null;
let _calView='month';
let _calDate=new Date();
let _dcDate=new Date();
let _selectedSaison=String(new Date().getFullYear());
let _darkMode=localStorage.getItem('bowlingDarkMode')==='1';
let _spielerLigaFilter='alle';
let _saisonLigaFilter='alle';
let _paymentFilter='alle';

// --- LocalStorage helpers ---
const LS={
  get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},
  set(k,v){
    try{localStorage.setItem(k,JSON.stringify(v));return true;}
    catch(e){
      if(e&&(e.name==='QuotaExceededError'||e.code===22||e.code===1014))
        showToast('Speicher voll! Bitte Daten exportieren und alte Spieltage löschen.','error',7000,{label:'Export',onClick:exportData});
      else
        showToast('Speichern fehlgeschlagen: '+(e.message||e),'error',5000);
      return false;
    }
  }
};
function getLiga(l){return LS.get('bowlingLiga_'+l)||[];}
function setLiga(l,d){LS.set('bowlingLiga_'+l,d);}
function getPayments(){return LS.get('bowlingPayments')||{};}
function setPayments(p){LS.set('bowlingPayments',p);}
function getSavedPlayers(){return LS.get('bowlingSavedPlayers')||[];}
function setSavedPlayers(p){LS.set('bowlingSavedPlayers',p);}
function getSavedVenues(){return LS.get('bowlingSavedVenues')||[];}
function setSavedVenues(v){LS.set('bowlingSavedVenues',v);}
function getScheduledDates(){return LS.get('bowlingScheduledDates')||[];}
function setScheduledDates(d){LS.set('bowlingScheduledDates',d);}

// --- All entries across all leagues ---
function allEntries(){
  let all=[];
  ['herren','frauen','rentner'].forEach(l=>{
    getLiga(l).forEach(e=>{all.push({...e,liga:l});});
  });
  return all;
}
function saisonEntries(){
  let all=allEntries();
  if(_selectedSaison&&_selectedSaison!=='alle') all=all.filter(e=>e.date&&e.date.startsWith(_selectedSaison+'-'));
  if(_saisonLigaFilter&&_saisonLigaFilter!=='alle') all=all.filter(e=>e.liga===_saisonLigaFilter);
  return all;
}
function getSaisonYears(){
  const all=allEntries();
  const years=[...new Set(all.map(e=>e.date?e.date.substring(0,4):null).filter(Boolean))].sort().reverse();
  return years;
}

// --- Trend-Berechnung (Spieltag-Schnitt) ---
function getPlayerTrend(playerName,entries){
  const pe=entries.filter(e=>(e.first+' '+e.last)===playerName);
  const dates=[...new Set(pe.map(e=>e.date))].sort();
  if(dates.length<2) return {dir:'stable',diff:0};
  const lastDate=dates[dates.length-1];
  const prevDate=dates[dates.length-2];
  // Spieltag-Schnitt = Gesamtpins / Gesamtrunden des ganzen Spieltags
  const lastE=pe.filter(e=>e.date===lastDate);
  const prevE=pe.filter(e=>e.date===prevDate);
  const lastPins=lastE.reduce((a,e)=>a+e.total,0);
  const lastRounds=lastE.reduce((a,e)=>a+e.scores.length,0);
  const prevPins=prevE.reduce((a,e)=>a+e.total,0);
  const prevRounds=prevE.reduce((a,e)=>a+e.scores.length,0);
  const lastAvg=lastRounds?lastPins/lastRounds:0;
  const prevAvg=prevRounds?prevPins/prevRounds:0;
  const diff=Math.round((lastAvg-prevAvg)*10)/10;
  if(diff>0) return {dir:'up',diff};
  if(diff<0) return {dir:'down',diff};
  return {dir:'stable',diff:0};
}
function trendHtml(trend){
  if(trend.dir==='up') return `<span class="trend trend-up">↗ +${trend.diff}</span>`;
  if(trend.dir==='down') return `<span class="trend trend-down">↘ ${trend.diff}</span>`;
  return `<span class="trend trend-stable">→</span>`;
}

// --- Siegesrate-Berechnung ---
function getPlayerWinRates(playerName,entries){
  const pe=entries.filter(e=>(e.first+' '+e.last)===playerName);
  if(!pe.length) return {wanderWins:0,wanderTotal:0,gruppeWins:0,gruppeTotal:0};
  const playerDates=[...new Set(pe.map(e=>e.date))];
  let wanderWins=0,gruppeWins=0;
  playerDates.forEach(date=>{
    const dayAll=entries.filter(e=>e.date===date);
    const playerDay=pe.filter(e=>e.date===date);
    if(!playerDay.length) return;
    const playerAvg=playerDay[0].avg;
    const playerLiga=playerDay[0].liga;
    const bestAvgAll=Math.max(...dayAll.map(e=>e.avg));
    if(playerAvg>=bestAvgAll) wanderWins++;
    const dayLiga=dayAll.filter(e=>e.liga===playerLiga);
    if(dayLiga.length){
      const bestAvgLiga=Math.max(...dayLiga.map(e=>e.avg));
      if(playerAvg>=bestAvgLiga) gruppeWins++;
    }
  });
  return {wanderWins,wanderTotal:playerDates.length,gruppeWins,gruppeTotal:playerDates.length};
}
function winRateHtml(wins,total,icon){
  const pct=total?Math.round(wins/total*100):0;
  return `<span class="trend" style="background:rgba(79,70,229,0.1);color:var(--primary)">${icon} ${wins}/${total} (${pct}%)</span>`;
}

// --- Konstanz (Standardabweichung der Runden) ---
function getPlayerStdDev(scores){
  if(!scores||scores.length<2) return 0;
  const mean=scores.reduce((a,b)=>a+b,0)/scores.length;
  const variance=scores.reduce((a,b)=>a+(b-mean)**2,0)/scores.length;
  return Math.round(Math.sqrt(variance)*10)/10;
}

// --- Konfetti-Animation (Sieger-Feier) ---
function launchConfetti(){
  const colors=['#6366f1','#8b5cf6','#10b981','#f59e0b','#ef4444','#06b6d4','#ec4899'];
  const container=document.createElement('div');
  container.className='confetti-container';
  for(let i=0;i<90;i++){
    const piece=document.createElement('div');
    piece.className='confetti-piece';
    piece.style.left=Math.random()*100+'%';
    piece.style.background=colors[Math.floor(Math.random()*colors.length)];
    piece.style.animationDelay=Math.random()*0.6+'s';
    piece.style.animationDuration=(2+Math.random()*1.5)+'s';
    piece.style.width=piece.style.height=(6+Math.random()*7)+'px';
    container.appendChild(piece);
  }
  document.body.appendChild(container);
  setTimeout(()=>container.remove(),4200);
}

// --- Backup-Erinnerung ---
function maybeRemindBackup(){
  const totalMatchdays=[...new Set(allEntries().map(e=>e.date))].length;
  const lastReminder=parseInt(localStorage.getItem('bowlingBackupReminder')||'0');
  if(totalMatchdays>0&&totalMatchdays%5===0&&totalMatchdays!==lastReminder){
    localStorage.setItem('bowlingBackupReminder',String(totalMatchdays));
    showToast('💾 Tipp: Sichere deine Daten mit einem Backup!','info',8000,{label:'Export',onClick:exportData});
  }
}

// --- Navigation ---
function showPage(id,btn){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  if(btn) btn.classList.add('active');
  if(id==='saison'){renderSaisonSelector();renderSaison();}
  if(id==='spieler') renderSpieler();
  if(id==='spieltage'){renderCalendar();renderPastMatchdays();renderAllEntries();}
  if(id==='verwaltung'){renderSavedPlayers();renderSavedVenues();renderScheduledDates();renderPayments();}
  if(id==='home') updateNextMatchday();
}
function showSubPage(id,btn){
  document.querySelectorAll('.sub-page').forEach(p=>p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.sub-tab').forEach(t=>t.classList.remove('active'));
  if(btn) btn.classList.add('active');
  if(id==='sub-spieler') renderSavedPlayers();
  if(id==='sub-spielorte') renderSavedVenues();
  if(id==='sub-termine') renderScheduledDates();
  if(id==='sub-zahlungen') renderPayments();
}

// --- Next Matchday Banner ---
function updateNextMatchday(){
  const dates=getScheduledDates().map(d=>({...d,dt:new Date(d.date+'T00:00:00')})).filter(d=>d.dt>=new Date(new Date().toDateString())).sort((a,b)=>a.dt-b.dt);
  const el=document.getElementById('nextMatchdayBanner');
  if(!dates.length){el.style.display='none';return;}
  el.style.display='flex';
  const next=dates[0];
  document.getElementById('nextMdDate').textContent=fmtDate(next.date);
  const diff=Math.ceil((next.dt-new Date(new Date().toDateString()))/(1000*60*60*24));
  document.getElementById('nextMdCountdown').textContent=diff===0?'Heute!':diff===1?'Morgen!':'in '+diff+' Tagen';
}

// --- Date Formatting ---
function fmtDate(iso){
  if(!iso) return '–';
  const d=new Date(iso+'T00:00:00');
  return d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
}

// --- Date Calendar Popup ---
function toggleDateCalendar(e){
  e.stopPropagation();
  const pop=document.getElementById('dateCalPopup');
  pop.classList.toggle('open');
  if(pop.classList.contains('open')) renderDateCalendar();
}
function renderDateCalendar(){
  const pop=document.getElementById('dateCalPopup');
  const y=_dcDate.getFullYear(),m=_dcDate.getMonth();
  const months=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
  const days=['Mo','Di','Mi','Do','Fr','Sa','So'];
  const scheduled=getScheduledDates().map(d=>d.date);
  const first=new Date(y,m,1),startDay=(first.getDay()+6)%7;
  const daysInMonth=new Date(y,m+1,0).getDate();
  const today=new Date();const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
  let html=`<div class="dc-nav"><button onclick="_dcDate.setMonth(_dcDate.getMonth()-1);renderDateCalendar()">‹</button><span>${months[m]} ${y}</span><button onclick="_dcDate.setMonth(_dcDate.getMonth()+1);renderDateCalendar()">›</button></div><div class="dc-grid">`;
  days.forEach(d=>{html+=`<div class="dc-header">${d}</div>`;});
  const prevDays=new Date(y,m,0).getDate();
  for(let i=startDay-1;i>=0;i--) html+=`<div class="dc-day dc-other">${prevDays-i}</div>`;
  for(let d=1;d<=daysInMonth;d++){
    const iso=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    let cls='dc-day';
    if(iso===todayStr) cls+=' dc-today';
    if(scheduled.includes(iso)) cls+=' dc-scheduled';
    html+=`<div class="${cls}" onclick="pickDate('${iso}')">${d}</div>`;
  }
  const totalCells=startDay+daysInMonth;const rem=totalCells%7?7-totalCells%7:0;
  for(let i=1;i<=rem;i++) html+=`<div class="dc-day dc-other">${i}</div>`;
  html+='</div>';
  pop.innerHTML=html;
}
function pickDate(iso){
  document.getElementById('matchDate').value=iso;
  document.getElementById('dateCalPopup').classList.remove('open');
}
document.addEventListener('click',e=>{
  const pop=document.getElementById('dateCalPopup');
  if(pop&&!pop.contains(e.target)&&!e.target.classList.contains('date-cal-btn')) pop.classList.remove('open');
});

// --- Player Autocomplete ---
function showPlayerAC(val){
  const dd=document.getElementById('playerACDropdown');
  const players=getSavedPlayers();
  if(!val){dd.classList.remove('open');return;}
  const lower=val.toLowerCase();
  const matches=players.filter(p=>(p.first+' '+p.last).toLowerCase().includes(lower));
  if(!matches.length){dd.classList.remove('open');return;}
  dd.innerHTML=matches.map(p=>{
    const f=escHtml(p.first),l=escHtml(p.last),li=escHtml(p.liga);
    return `<div class="ac-item" onmousedown="selectPlayer('${p.first.replace(/'/g,"\\'")}','${p.last.replace(/'/g,"\\'")}','${p.liga}',${p.hc||0},${p.ownShoes||0})"><strong>${f} ${l}</strong> <span style="color:var(--text2);font-size:0.65rem">${li}</span></div>`;
  }).join('');
  dd.classList.add('open');
}
function selectPlayer(f,l,liga,hc,shoes){
  document.getElementById('playerFirst').value=f;
  document.getElementById('playerLast').value=l;
  document.getElementById('playerLiga').value=liga;
  document.getElementById('playerHC').value=hc;
  document.getElementById('playerOwnShoes').value=shoes;
  document.getElementById('playerACDropdown').classList.remove('open');
}

// --- Venue Autocomplete ---
function showVenueAC(val){
  const dd=document.getElementById('venueACDropdown');
  const venues=getSavedVenues();
  if(!val){dd.classList.remove('open');return;}
  const lower=val.toLowerCase();
  const matches=venues.filter(v=>v.name.toLowerCase().includes(lower));
  if(!matches.length){dd.classList.remove('open');return;}
  dd.innerHTML=matches.map(v=>{
    const n=escHtml(v.name),a=escHtml(v.address||'');
    return `<div class="ac-item" onmousedown="selectVenue('${v.name.replace(/'/g,"\\'")}','${(v.address||'').replace(/'/g,"\\'")}')"><strong>${n}</strong> <span style="color:var(--text2);font-size:0.65rem">${a} ${v.costGame?'· '+v.costGame+'€/Runde':''}</span></div>`;
  }).join('');
  dd.classList.add('open');
}
function selectVenue(name,addr){
  document.getElementById('matchVenue').value=name;
  document.getElementById('matchAddress').value=addr;
  document.getElementById('venueACDropdown').classList.remove('open');
}

// --- Game (Runden) Fields ---
function initGameFields(){_gameFieldCount=1;renderGameFields();}
function renderGameFields(){
  const row=document.getElementById('gameScoresRow');
  const vals=[];
  row.querySelectorAll('.game-input').forEach(inp=>vals.push(inp.value));
  let html='';
  for(let i=0;i<_gameFieldCount;i++){
    const v=vals[i]||'';
    html+=`<div class="game-score-item"><label>Runde ${i+1}</label><input type="number" class="game-input" min="0" max="300" placeholder="0" value="${v}">`;
    if(_gameFieldCount>1) html+=`<button class="round-remove-btn" onclick="removeGameField(${i})" title="Runde entfernen">✕</button>`;
    html+=`</div>`;
  }
  row.innerHTML=html;
}
function addGameField(){_gameFieldCount++;renderGameFields();}
function removeGameField(idx){
  const inputs=document.querySelectorAll('#gameScoresRow .game-input');
  const vals=[];
  inputs.forEach(inp=>vals.push(inp.value));
  vals.splice(idx,1);
  _gameFieldCount--;
  if(_gameFieldCount<1)_gameFieldCount=1;
  renderGameFields();
  const newInputs=document.querySelectorAll('#gameScoresRow .game-input');
  vals.forEach((v,i)=>{if(newInputs[i])newInputs[i].value=v;});
}

// --- Submit Entry ---
function submitEntry(){
  const date=document.getElementById('matchDate').value;
  const venue=document.getElementById('matchVenue').value;
  const address=document.getElementById('matchAddress').value;
  const first=document.getElementById('playerFirst').value.trim();
  const last=document.getElementById('playerLast').value.trim();
  const liga=document.getElementById('playerLiga').value;
  const hc=parseInt(document.getElementById('playerHC').value)||0;
  const ownShoes=parseInt(document.getElementById('playerOwnShoes').value)||0;

  if(!date||!first||!last){showToast('Bitte Datum, Vorname und Nachname ausfüllen.','warning');return;}

  const inputs=document.querySelectorAll('#gameScoresRow .game-input');
  const scores=[];
  inputs.forEach(inp=>{const v=parseInt(inp.value);if(!isNaN(v)&&v>0)scores.push(v);});
  if(!scores.length){showToast('Mindestens eine Runde eingeben.','warning');return;}

  // Score-Validierung (0-300)
  const invalid=scores.find(s=>s>300);
  if(invalid){showToast('Maximale Punktzahl pro Runde ist 300.','warning');return;}

  // Duplikat-Prüfung
  const dup=_currentEntries.find(e=>e.first.toLowerCase()===first.toLowerCase()&&e.last.toLowerCase()===last.toLowerCase());
  if(dup){
    if(!confirm(`${first} ${last} ist bereits eingetragen. Trotzdem hinzufügen?`)) return;
  }

  const total=scores.reduce((a,b)=>a+b,0);
  const avg=Math.round(total/scores.length*10)/10;
  const entry={date,venue,address,first,last,liga,hc,ownShoes,scores,total,avg};
  _currentEntries.push(entry);
  renderCurrentMatchday();

  document.getElementById('playerFirst').value='';
  document.getElementById('playerLast').value='';
  document.getElementById('playerHC').value='0';
  document.getElementById('playerOwnShoes').value='0';
  const gameInputs=document.querySelectorAll('#gameScoresRow .game-input');
  gameInputs.forEach(inp=>inp.value='');

  autoSavePlayer(first,last,liga,hc,ownShoes);
  showToast(`${first} ${last} hinzugefügt!`,'success');
}

function autoSavePlayer(first,last,liga,hc,ownShoes){
  const players=getSavedPlayers();
  const exists=players.find(p=>p.first.toLowerCase()===first.toLowerCase()&&p.last.toLowerCase()===last.toLowerCase());
  if(!exists){players.push({first,last,liga,hc,ownShoes});setSavedPlayers(players);}
}

// --- Edit Entry (load back into form) ---
function editEntry(i){
  const e=_currentEntries[i];
  document.getElementById('playerFirst').value=e.first;
  document.getElementById('playerLast').value=e.last;
  document.getElementById('playerLiga').value=e.liga;
  document.getElementById('playerHC').value=e.hc;
  document.getElementById('playerOwnShoes').value=e.ownShoes?'1':'0';
  _gameFieldCount=e.scores.length;
  renderGameFields();
  const inputs=document.querySelectorAll('#gameScoresRow .game-input');
  e.scores.forEach((s,j)=>{if(inputs[j])inputs[j].value=s;});
  _currentEntries.splice(i,1);
  renderCurrentMatchday();
  document.querySelector('.card.glass').scrollIntoView({behavior:'smooth',block:'start'});
}

function renderCurrentMatchday(){
  const card=document.getElementById('currentMatchdayCard');
  const body=document.getElementById('matchdayBody');
  const btn=document.getElementById('btnCalculate');
  if(!_currentEntries.length){card.style.display='none';return;}
  card.style.display='';
  body.innerHTML=_currentEntries.map((e,i)=>{
    const name=escHtml(e.first)+' '+escHtml(e.last);
    const scoresStr=e.scores.join(', ');
    return `<tr><td>${i+1}</td><td>${name}</td><td>${escHtml(e.liga)}</td><td>${scoresStr}</td><td>${e.total}</td><td>${e.avg}</td><td>${e.hc}</td><td>${e.ownShoes?'Eigene':'Leih'}</td><td><button class="btn-delete" style="background:#eef2ff;color:#4f46e5;margin-right:0.2rem" onclick="editEntry(${i})" title="Bearbeiten" aria-label="Spieler ${name} bearbeiten">✏️</button><button class="btn-delete" onclick="removeEntry(${i})" title="Entfernen" aria-label="Spieler ${name} entfernen">✕</button></td></tr>`;
  }).join('');
  btn.style.display=_currentEntries.length>=1?'':'none';

  const venueInfo=getSavedVenues().find(v=>v.name===_currentEntries[0].venue);
  let costInfo='';
  if(venueInfo){
    let totalCost=0;
    _currentEntries.forEach(e=>{
      totalCost+=e.scores.length*(parseFloat(venueInfo.costGame)||0);
      if(!e.ownShoes) totalCost+=parseFloat(venueInfo.costShoes)||0;
    });
    costInfo=`<span>💰 Geschätzte Kosten: <strong>${totalCost.toFixed(2)}€</strong></span>`;
  }
  document.getElementById('matchdayTotals').innerHTML=`<span>👥 ${_currentEntries.length} Spieler</span><span>🎳 ${_currentEntries.reduce((a,e)=>a+e.scores.length,0)} Runden</span>${costInfo}`;
}

function removeEntry(i){_currentEntries.splice(i,1);renderCurrentMatchday();}

// --- Calculate Matchday ---
function calculateMatchday(){
  if(!_currentEntries.length){showToast('Keine Spieler eingetragen.','warning');return;}

  // Pflichtfeld-Validierung
  const missingDate=_currentEntries.some(e=>!e.date);
  const missingVenue=_currentEntries.some(e=>!e.venue||!e.venue.trim());
  const missingScores=_currentEntries.some(e=>!e.scores||!e.scores.length);
  const missingNames=_currentEntries.some(e=>!e.first||!e.last);
  if(missingDate||missingNames||missingScores){showToast('Nicht alle Pflichtdaten ausgefüllt (Datum, Name, Runden).','warning');return;}
  if(missingVenue){showToast('Bitte einen Spielort angeben.','warning');return;}

  const date=_currentEntries[0].date;
  const venue=_currentEntries[0].venue;
  const matchdayEntries=[..._currentEntries];

  // Sofort dauerhaft speichern
  matchdayEntries.forEach(e=>{
    const data=getLiga(e.liga);
    data.push({date:e.date,venue:e.venue,address:e.address,first:e.first,last:e.last,scores:e.scores,total:e.total,avg:e.avg,hc:e.hc,ownShoes:e.ownShoes});
    setLiga(e.liga,data);
  });

  // === WANDERPOKAL (Alle Ligen) ===
  const sorted=[...matchdayEntries].sort((a,b)=>b.avg-a.avg);
  let rankings=[];
  let rank=1;
  for(let i=0;i<sorted.length;i++){
    if(i>0&&sorted[i].avg<sorted[i-1].avg) rank=i+1;
    rankings.push({...sorted[i],rank});
  }

  const trophies=['🥇','🥈','🥉'];
  let html=`<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem">
    <div class="matchday-result-date" style="margin-bottom:0">📅 ${fmtDate(date)} – ${escHtml(venue)||'Unbekannter Ort'}</div>
    <div style="display:flex;gap:0.35rem">
      <button class="btn btn-sm btn-back" onclick="shareMatchdayResult('${date}')" aria-label="Ergebnis teilen">🔗 Teilen</button>
      <button class="btn btn-sm btn-back" onclick="printResult()" aria-label="Ergebnis drucken">🖨️ Drucken</button>
    </div>
  </div>`;
  html+=`<div class="pokal-section" style="margin-top:0;border-top:none;padding-top:0"><h3>🏆 Wanderpokal <span style="font-weight:400;font-size:0.65rem;color:var(--text2)">(Alle Ligen – Gesamtwertung)</span></h3>`;
  rankings.forEach(r=>{
    const trophy=r.rank<=3?trophies[r.rank-1]:'';
    const bestRound=Math.max(...r.scores);
    html+=`<div class="result-trophy" style="${r.rank===1?'background:linear-gradient(135deg,#fef9c3,#fde68a);border-color:rgba(245,158,11,0.3)':r.rank===2?'background:linear-gradient(135deg,#f3f4f6,#e5e7eb)':r.rank===3?'background:linear-gradient(135deg,#fed7aa,#fdba74)':'background:#f9fafb'}">
      <div class="result-trophy-icon">${trophy||'#'+r.rank}</div>
      <div class="result-trophy-content">
        <div><strong>${escHtml(r.first)} ${escHtml(r.last)}</strong> – ⌀ ${r.avg} (Gesamt: ${r.total})</div>
        <div class="player-stat-line"><span>${r.scores.length} Runden</span><span>Best: ${bestRound}</span><span>HC: ${r.hc}</span><span>${escHtml(r.liga)}</span></div>
      </div>
    </div>`;
  });
  html+='</div>';

  // === GRUPPENPOKAL (Pro Liga) ===
  const ligaNames={herren:'🔵 Herren',frauen:'🩷 Frauen',rentner:'🟡 Rentner'};
  ['herren','frauen','rentner'].forEach(liga=>{
    const ligaEntries=matchdayEntries.filter(e=>e.liga===liga);
    if(!ligaEntries.length) return;
    const ligaSorted=[...ligaEntries].sort((a,b)=>b.avg-a.avg);
    let ranked=[];let gRank=1;
    for(let i=0;i<ligaSorted.length;i++){
      if(i>0&&ligaSorted[i].avg<ligaSorted[i-1].avg) gRank=i+1;
      ranked.push({...ligaSorted[i],rank:gRank});
    }
    html+=`<div class="pokal-section"><h3>${ligaNames[liga]} – Gruppenpokal</h3>`;
    ranked.forEach(p=>{
      const t=p.rank<=3?trophies[p.rank-1]:'';
      const bestRound=Math.max(...p.scores);
      html+=`<div class="result-trophy" style="margin-bottom:0.3rem;${p.rank===1?'background:linear-gradient(135deg,#fef9c3,#fde68a)':p.rank===2?'background:linear-gradient(135deg,#f3f4f6,#e5e7eb)':p.rank===3?'background:linear-gradient(135deg,#fed7aa,#fdba74)':'background:#f9fafb'}">
        <div class="result-trophy-icon">${t||'#'+p.rank}</div>
        <div class="result-trophy-content">
          <div><strong>${escHtml(p.first)} ${escHtml(p.last)}</strong> – ⌀ ${p.avg}</div>
          <div class="player-stat-line"><span>Gesamt: ${p.total}</span><span>${p.scores.length} Runden</span><span>Best: ${bestRound}</span></div>
        </div>
      </div>`;
    });
    html+='</div>';
  });

  document.getElementById('matchdayResult').innerHTML=html;
  document.getElementById('matchdayResultCard').style.display='';
  document.getElementById('pokalStandings').innerHTML='';

  _currentEntries=[];
  renderCurrentMatchday();
  _gameFieldCount=1;
  renderGameFields();
  showToast('Spieltag gespeichert!','success');
  launchConfetti();
  document.getElementById('matchdayResultCard').scrollIntoView({behavior:'smooth',block:'start'});
  maybeRemindBackup();
}

// --- Ergebnis teilen / drucken ---
function buildMatchdayShareText(date){
  const all=allEntries().filter(e=>e.date===date);
  if(!all.length) return '';
  const venue=all[0].venue||'';
  const sorted=[...all].sort((a,b)=>b.avg-a.avg);
  let text=`🎳 Bowling – ${fmtDate(date)}${venue?' · '+venue:''}\n\n🏆 Wanderpokal:\n`;
  sorted.forEach((e,i)=>{
    const medal=i===0?'🥇':i===1?'🥈':i===2?'🥉':(i+1)+'.';
    text+=`${medal} ${e.first} ${e.last} – ⌀ ${e.avg} (${e.total})\n`;
  });
  return text;
}
async function shareMatchdayResult(date){
  const text=buildMatchdayShareText(date);
  if(!text){showToast('Keine Daten zum Teilen.','warning');return;}
  if(navigator.share){
    try{await navigator.share({title:'Bowling Ergebnis',text});}
    catch(e){/* Nutzer hat abgebrochen */}
  } else if(navigator.clipboard){
    try{await navigator.clipboard.writeText(text);showToast('Ergebnis in Zwischenablage kopiert!','success');}
    catch(e){showToast('Kopieren fehlgeschlagen.','error');}
  } else {
    showToast('Teilen wird von diesem Browser nicht unterstützt.','warning');
  }
}
function printResult(){window.print();}

// --- Payments ---
function renderPayments(){
  const container=document.getElementById('paymentContent');
  const all=allEntries();
  const venuesCache=getSavedVenues();
  const payments=getPayments();
  const players={};
  all.forEach(e=>{
    const key=e.first+' '+e.last;
    if(!players[key]) players[key]={name:key,details:[]};
    const venue=venuesCache.find(v=>v.name===e.venue);
    const gameCost=e.scores.length*(venue?parseFloat(venue.costGame)||0:0);
    const shoeCost=e.ownShoes?0:(venue?parseFloat(venue.costShoes)||3.50:3.50);
    players[key].details.push({date:e.date,venue:e.venue||'Unbekannt',rounds:e.scores.length,gameCost,shoeCost,totalCost:gameCost+shoeCost,ownShoes:e.ownShoes});
  });
  const arr=Object.values(players);
  if(!arr.length){container.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Keine Daten vorhanden</p>';document.getElementById('paymentSummary').innerHTML='';return;}

  // Compute each player's totals for filtering
  const computed=arr.map(p=>{
    const dateMap={};
    p.details.forEach(m=>{
      if(!dateMap[m.date]) dateMap[m.date]={date:m.date,venue:m.venue,rounds:0,gameCost:0,shoeCost:0,totalCost:0};
      dateMap[m.date].rounds+=m.rounds;
      dateMap[m.date].gameCost+=m.gameCost;
      dateMap[m.date].shoeCost+=m.shoeCost;
      dateMap[m.date].totalCost+=m.totalCost;
    });
    const uniqueDates=Object.values(dateMap).sort((a,b)=>b.date.localeCompare(a.date));
    const totalOwed=uniqueDates.reduce((a,d)=>a+d.totalCost,0);
    const paid=payments[p.name]||0;
    const remaining=Math.max(0,totalOwed-paid);
    return {...p,uniqueDates,totalOwed,paid,remaining};
  });

  // Apply payment status filter
  const filtered=_paymentFilter==='offen'?computed.filter(p=>p.remaining>0):_paymentFilter==='bezahlt'?computed.filter(p=>p.remaining<=0):computed;

  let totalGesamt=0,totalBezahlt=0;
  container.innerHTML=filtered.length?filtered.map(p=>{
    totalGesamt+=p.totalOwed;
    totalBezahlt+=p.paid;
    const statusColor=p.remaining<=0?'color:#059669':'color:#dc2626';
    const statusText=p.remaining<=0?'✅ Bezahlt':'⚠️ '+p.remaining.toFixed(2)+'€ offen';
    const detailRows=p.uniqueDates.map(d=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:0.3rem 0.4rem;font-size:0.68rem;border-bottom:1px solid var(--border)">
      <span><strong>${fmtDate(d.date)}</strong> – ${escHtml(d.venue)}</span>
      <span>${d.rounds} Runden ${d.gameCost?d.gameCost.toFixed(2)+'€':'0€'} + ${d.shoeCost?d.shoeCost.toFixed(2)+'€ Schuhe':'keine Schuhe'} = <strong>${d.totalCost.toFixed(2)}€</strong></span>
    </div>`).join('');
    return `<div class="saved-item" style="flex-direction:column;align-items:stretch;gap:0.4rem;margin-bottom:0.5rem">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem">
        <div><div class="saved-item-name">${escHtml(p.name)}</div><div class="saved-item-meta">${p.uniqueDates.length} Spieltage · Gesamt: ${p.totalOwed.toFixed(2)}€ · Bezahlt: ${p.paid.toFixed(2)}€</div></div>
        <div style="display:flex;align-items:center;gap:0.4rem;flex-shrink:0">
          <span style="font-size:0.72rem;font-weight:600;${statusColor}">${statusText}</span>
          <button class="btn btn-sm btn-primary" onclick="openPaymentModal('${p.name.replace(/'/g,"\\'")}')">💰 Zahlung</button>
        </div>
      </div>
      <details style="font-size:0.72rem"><summary style="cursor:pointer;color:var(--text2);font-weight:600;padding:0.15rem 0">📋 Details (${p.uniqueDates.length} Spieltage)</summary><div style="margin-top:0.2rem;border-radius:8px;overflow:hidden;border:1px solid var(--border)">${detailRows}</div></details>
    </div>`;
  }).join(''):'<p style="font-size:0.78rem;color:var(--text2);padding:0.5rem 0">Keine Spieler in dieser Auswahl</p>';
  const totalOffen=Math.max(0,totalGesamt-totalBezahlt);
  document.getElementById('paymentSummary').innerHTML=`<div style="display:flex;justify-content:space-between;font-size:0.78rem;padding:0.6rem 0.2rem;border-top:2px solid var(--border);margin-top:0.3rem;flex-wrap:wrap;gap:0.3rem">
    <span>💰 <strong>Gesamt:</strong> ${totalGesamt.toFixed(2)}€</span>
    <span>✅ <strong>Bezahlt:</strong> ${totalBezahlt.toFixed(2)}€</span>
    <span style="${totalOffen>0?'color:#dc2626':'color:#059669'}">📊 <strong>Offen:</strong> ${totalOffen.toFixed(2)}€</span>
  </div>`;
}

function openPaymentModal(name){
  document.getElementById('paymentModalPlayer').textContent=name;
  document.getElementById('paymentAmount').value='';
  document.getElementById('paymentModal').classList.add('open');
  document.getElementById('paymentModal').dataset.player=name;
}
function closePaymentModal(){document.getElementById('paymentModal').classList.remove('open');}
function savePayment(){
  const name=document.getElementById('paymentModal').dataset.player;
  const amount=parseFloat(document.getElementById('paymentAmount').value)||0;
  if(!amount){showToast('Bitte einen Betrag eingeben.','warning');return;}
  const payments=getPayments();
  payments[name]=(payments[name]||0)+amount;
  setPayments(payments);
  closePaymentModal();
  renderPayments();
  showToast(`${amount.toFixed(2)}€ für ${name} verbucht.`,'success');
}

// --- Saved Players ---
function addSavedPlayer(){
  const first=document.getElementById('newPlayerFirst').value.trim();
  const last=document.getElementById('newPlayerLast').value.trim();
  const liga=document.getElementById('newPlayerLiga').value;
  const hc=parseInt(document.getElementById('newPlayerHC').value)||0;
  const ownShoes=parseInt(document.getElementById('newPlayerOwnShoes').value)||0;
  if(!first||!last){showToast('Vorname und Nachname angeben.','warning');return;}
  const players=getSavedPlayers();
  const exists=players.find(p=>p.first.toLowerCase()===first.toLowerCase()&&p.last.toLowerCase()===last.toLowerCase());
  if(exists){showToast('Spieler existiert bereits.','warning');return;}
  players.push({first,last,liga,hc,ownShoes});
  setSavedPlayers(players);
  document.getElementById('newPlayerFirst').value='';
  document.getElementById('newPlayerLast').value='';
  document.getElementById('newPlayerHC').value='0';
  document.getElementById('newPlayerOwnShoes').value='0';
  renderSavedPlayers();
  showToast(`${first} ${last} gespeichert!`,'success');
}
function renderSavedPlayers(){
  const list=document.getElementById('savedPlayersList');
  const players=getSavedPlayers();
  if(!players.length){list.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Keine Spieler gespeichert</p>';return;}
  list.innerHTML=players.map((p,i)=>`<div class="saved-item">
    <div class="saved-item-info"><span class="saved-item-name">${escHtml(p.first)} ${escHtml(p.last)}</span><span class="saved-item-meta">${escHtml(p.liga)} · HC ${p.hc||0} · ${p.ownShoes?'Eigene Schuhe':'Leihschuhe'}</span></div>
    <div class="saved-item-actions">
      <select class="edit-player-liga" onchange="updatePlayerLiga(${i},this.value)"><option value="herren" ${p.liga==='herren'?'selected':''}>Herren</option><option value="frauen" ${p.liga==='frauen'?'selected':''}>Frauen</option><option value="rentner" ${p.liga==='rentner'?'selected':''}>Rentner</option></select>
      <button class="btn-delete" onclick="deleteSavedPlayer(${i})" title="Löschen" aria-label="Spieler ${escHtml(p.first)} ${escHtml(p.last)} löschen">✕</button>
    </div>
  </div>`).join('');
}
function updatePlayerLiga(i,val){const p=getSavedPlayers();p[i].liga=val;setSavedPlayers(p);renderSavedPlayers();}
function deleteSavedPlayer(i){const p=getSavedPlayers();const name=p[i].first+' '+p[i].last;p.splice(i,1);setSavedPlayers(p);renderSavedPlayers();showToast(`${name} gelöscht.`,'info');}

// --- Saved Venues ---
function addSavedVenue(){
  const name=document.getElementById('newVenueName').value.trim();
  const address=document.getElementById('newVenueAddr').value.trim();
  const costGame=parseFloat(document.getElementById('newVenueCostGame').value)||0;
  const costShoes=parseFloat(document.getElementById('newVenueCostShoes').value)||3.50;
  if(!name){showToast('Name angeben.','warning');return;}
  const venues=getSavedVenues();
  venues.push({name,address,costGame,costShoes});
  setSavedVenues(venues);
  document.getElementById('newVenueName').value='';
  document.getElementById('newVenueAddr').value='';
  document.getElementById('newVenueCostGame').value='0';
  document.getElementById('newVenueCostShoes').value='3.50';
  renderSavedVenues();
  showToast(`${name} gespeichert!`,'success');
}
function renderSavedVenues(){
  const list=document.getElementById('savedVenuesList');
  const venues=getSavedVenues();
  if(!venues.length){list.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Keine Spielorte gespeichert</p>';return;}
  list.innerHTML=venues.map((v,i)=>`<div class="saved-item">
    <div class="saved-item-info"><span class="saved-item-name">${escHtml(v.name)}</span><span class="saved-item-meta">${escHtml(v.address||'–')} · ${v.costGame||0}€/Runde · Schuhe ${v.costShoes||0}€</span></div>
    <div class="saved-item-actions"><button class="btn-delete" onclick="deleteSavedVenue(${i})" title="Löschen" aria-label="Spielort ${escHtml(v.name)} löschen">✕</button></div>
  </div>`).join('');
}
function deleteSavedVenue(i){const v=getSavedVenues();const name=v[i].name;v.splice(i,1);setSavedVenues(v);renderSavedVenues();showToast(`${name} gelöscht.`,'info');}

// --- Scheduled Dates ---
function addScheduledDate(){
  const date=document.getElementById('schedDate').value;
  if(!date){showToast('Datum angeben.','warning');return;}
  const dates=getScheduledDates();
  dates.push({date});
  setScheduledDates(dates);
  document.getElementById('schedDate').value='';
  renderScheduledDates();
  updateNextMatchday();
  showToast(`Termin am ${fmtDate(date)} gespeichert!`,'success');
}
function renderScheduledDates(){
  const list=document.getElementById('scheduledDatesList');
  const dates=getScheduledDates().sort((a,b)=>a.date.localeCompare(b.date));
  if(!dates.length){list.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Keine Termine geplant</p>';return;}
  list.innerHTML=dates.map((d,i)=>`<div class="saved-item">
    <div class="saved-item-info"><span class="saved-item-name">📅 ${fmtDate(d.date)}</span></div>
    <div class="saved-item-actions"><button class="btn-delete" onclick="deleteScheduledDate(${i})" title="Löschen" aria-label="Termin am ${fmtDate(d.date)} löschen">✕</button></div>
  </div>`).join('');
}
function deleteScheduledDate(i){const d=getScheduledDates();d.sort((a,b)=>a.date.localeCompare(b.date));d.splice(i,1);setScheduledDates(d);renderScheduledDates();updateNextMatchday();showToast('Termin gelöscht.','info');}

// --- Saison Selector ---
function renderSaisonSelector(){
  const sel=document.getElementById('saisonSelect');
  if(!sel) return;
  const years=getSaisonYears();
  const currentYear=new Date().getFullYear();
  if(!years.includes(String(currentYear))) years.unshift(String(currentYear));
  years.sort().reverse();
  sel.innerHTML=years.map(y=>`<option value="${y}" ${String(_selectedSaison)===y?'selected':''}>${y}</option>`).join('')+`<option value="alle" ${_selectedSaison==='alle'?'selected':''}>Alle Jahre</option>`;
}
function changeSaison(val){
  _selectedSaison=val;
  renderSaison();
}

// --- Saison Stats ---
function renderSaison(){
  const all=saisonEntries();
  const dates=[...new Set(all.map(e=>e.date))];
  const totalRounds=all.reduce((a,e)=>a+e.scores.length,0);
  const totalPins=all.reduce((a,e)=>a+e.total,0);
  const avgAll=totalRounds?Math.round(totalPins/totalRounds*10)/10:0;
  const players=[...new Set(all.map(e=>e.first+' '+e.last))];
  const allScores=all.flatMap(e=>e.scores);
  const best=allScores.length?Math.max(...allScores):0;
  const label=_selectedSaison==='alle'?'Alle Jahre':'Saison '+_selectedSaison;

  document.getElementById('saisonHeroValue').textContent=label+' · '+dates.length+' Spieltage · '+players.length+' Spieler';
  document.getElementById('saisonStatsGrid').innerHTML=`
    <div class="stat-card c1"><div class="stat-num">${dates.length}</div><div class="stat-lbl">Spieltage</div></div>
    <div class="stat-card c2"><div class="stat-num">${players.length}</div><div class="stat-lbl">Spieler</div></div>
    <div class="stat-card c3"><div class="stat-num">${totalRounds}</div><div class="stat-lbl">Runden</div></div>
    <div class="stat-card c4"><div class="stat-num">${totalPins}</div><div class="stat-lbl">Pins</div></div>
    <div class="stat-card c5"><div class="stat-num">${avgAll}</div><div class="stat-lbl">⌀ Schnitt</div></div>
    <div class="stat-card c6"><div class="stat-num">${best}</div><div class="stat-lbl">Best</div></div>`;

  const pMap={};
  all.forEach(e=>{
    const k=e.first+' '+e.last;
    if(!pMap[k]) pMap[k]={total:0,rounds:0,matchdays:new Set()};
    pMap[k].total+=e.total;
    pMap[k].rounds+=e.scores.length;
    pMap[k].matchdays.add(e.date);
  });
  let top=Object.entries(pMap).map(([name,d])=>({name,avg:Math.round(d.total/d.rounds*10)/10})).sort((a,b)=>b.avg-a.avg).slice(0,10);
  const maxAvg=top.length?top[0].avg:1;
  const colors=['#4f46e5','#7c3aed','#a855f7','#06b6d4','#10b981','#f59e0b','#ef4444','#ec4899','#8b5cf6','#14b8a6'];
  document.getElementById('saisonChart').innerHTML=top.map((t,i)=>`<div class="bar-wrapper"><div class="bar-label">${escHtml(t.name)}</div><div class="bar-track"><div class="bar" style="width:${(t.avg/maxAvg*100).toFixed(1)}%;background:${colors[i%colors.length]}">${t.avg}</div></div></div>`).join('');

  // Wanderpokal
  const allDates=[...new Set(all.map(e=>e.date))].sort();
  let wanderWins={};
  allDates.forEach(date=>{
    const dayEntries=all.filter(e=>e.date===date);
    if(!dayEntries.length) return;
    const bestAvg2=Math.max(...dayEntries.map(e=>e.avg));
    dayEntries.filter(e=>e.avg===bestAvg2).forEach(w=>{
      const key=w.first+' '+w.last;
      wanderWins[key]=(wanderWins[key]||0)+1;
    });
  });
  let wanderArr=Object.entries(wanderWins).map(([name,wins])=>({name,wins})).sort((a,b)=>b.wins-a.wins);
  let wRank=1;
  document.getElementById('wanderRanking').innerHTML=wanderArr.map((w,i)=>{
    if(i>0&&w.wins<wanderArr[i-1].wins) wRank=i+1;
    return `<tr${wRank<=3?' class="rank-top"':''}><td>${wRank}</td><td>${escHtml(w.name)}</td><td>${w.wins}×</td></tr>`;
  }).join('')||'<tr><td colspan="3" class="empty-row">Keine Daten</td></tr>';

  // Gruppen-Ranking mit Trend
  let gArr=Object.entries(pMap).map(([name,d])=>({name,avg:Math.round(d.total/d.rounds*10)/10,matchdays:d.matchdays.size,trend:getPlayerTrend(name,all)})).sort((a,b)=>b.avg-a.avg);
  let gRank=1;
  document.getElementById('gruppeRanking').innerHTML=gArr.map((p,i)=>{
    if(i>0&&p.avg<gArr[i-1].avg) gRank=i+1;
    return `<tr${gRank<=3?' class="rank-top"':''}><td>${gRank}</td><td>${escHtml(p.name)}</td><td>${p.avg}</td><td>${p.matchdays}</td><td>${trendHtml(p.trend)}</td></tr>`;
  }).join('')||'<tr><td colspan="5" class="empty-row">Keine Daten</td></tr>';

  renderAwards(all);
}

function renderAwards(all){
  if(!all.length){document.getElementById('saisonAwards').style.display='none';return;}
  document.getElementById('saisonAwards').style.display='';
  const allScores=all.flatMap(e=>e.scores);
  const bestScore=Math.max(...allScores);
  const bestEntry=all.find(e=>e.scores.includes(bestScore));
  const pMap={};
  all.forEach(e=>{
    const k=e.first+' '+e.last;
    if(!pMap[k]) pMap[k]={matchdays:new Set(),total:0,rounds:0};
    pMap[k].matchdays.add(e.date);
    pMap[k].total+=e.total;
    pMap[k].rounds+=e.scores.length;
  });
  const mostGames=Object.entries(pMap).sort((a,b)=>b[1].matchdays.size-a[1].matchdays.size)[0];
  const bestAvgP=Object.entries(pMap).map(([n,d])=>({n,avg:d.total/d.rounds})).sort((a,b)=>b.avg-a.avg)[0];
  let html=`<div style="display:flex;flex-wrap:wrap;gap:0.5rem">`;
  html+=`<div class="stat-card c3" style="flex:1;min-width:140px"><div class="stat-num">🎯 ${bestScore}</div><div class="stat-lbl">Höchste Runde – ${bestEntry?escHtml(bestEntry.first+' '+bestEntry.last):''}</div></div>`;
  if(mostGames) html+=`<div class="stat-card c1" style="flex:1;min-width:140px"><div class="stat-num">🏟️ ${mostGames[1].matchdays.size}</div><div class="stat-lbl">Meiste Spieltage – ${escHtml(mostGames[0])}</div></div>`;
  if(bestAvgP) html+=`<div class="stat-card c5" style="flex:1;min-width:140px"><div class="stat-num">⌀ ${Math.round(bestAvgP.avg*10)/10}</div><div class="stat-lbl">Bester Schnitt – ${escHtml(bestAvgP.n)}</div></div>`;
  html+='</div>';
  document.getElementById('saisonAwardsContent').innerHTML=html;
}

// --- Spieler Stats ---
function renderSpieler(){
  const allRaw=allEntries();
  const all=_spielerLigaFilter==='alle'?allRaw:allRaw.filter(e=>e.liga===_spielerLigaFilter);
  const pMap={};
  all.forEach(e=>{
    const k=e.first+' '+e.last;
    if(!pMap[k]) pMap[k]={name:k,total:0,rounds:0,matchdays:new Set(),scores:[],liga:e.liga,hc:e.hc||0};
    pMap[k].total+=e.total;
    pMap[k].rounds+=e.scores.length;
    pMap[k].matchdays.add(e.date);
    pMap[k].scores.push(...e.scores);
    pMap[k].hc=e.hc||0;
  });
  const players=Object.values(pMap).map(p=>{
    const wr=getPlayerWinRates(p.name,all);
    const avg=Math.round(p.total/p.rounds*10)/10;
    return {...p,avg,hcAvg:Math.round((avg+(p.hc||0))*10)/10,std:getPlayerStdDev(p.scores),best:Math.max(...p.scores),matchdays:p.matchdays.size,trend:getPlayerTrend(p.name,all),wr};
  });

  document.getElementById('allzeitHeroValue').textContent=players.length+' Spieler · '+all.length+' Einträge';
  const totalRounds=all.reduce((a,e)=>a+e.scores.length,0);
  const totalPins=all.reduce((a,e)=>a+e.total,0);
  const avgAll=totalRounds?Math.round(totalPins/totalRounds*10)/10:0;
  const allScores=all.flatMap(e=>e.scores);
  const best=allScores.length?Math.max(...allScores):0;
  const dates=[...new Set(all.map(e=>e.date))].length;

  document.getElementById('allzeitStatsGrid').innerHTML=`
    <div class="stat-card c1"><div class="stat-num">${players.length}</div><div class="stat-lbl">Spieler</div></div>
    <div class="stat-card c2"><div class="stat-num">${dates}</div><div class="stat-lbl">Spieltage</div></div>
    <div class="stat-card c3"><div class="stat-num">${totalRounds}</div><div class="stat-lbl">Runden</div></div>
    <div class="stat-card c4"><div class="stat-num">${totalPins}</div><div class="stat-lbl">Pins</div></div>
    <div class="stat-card c5"><div class="stat-num">${avgAll}</div><div class="stat-lbl">⌀ Schnitt</div></div>
    <div class="stat-card c6"><div class="stat-num">${best}</div><div class="stat-lbl">Best</div></div>`;

  const sorted=[...players].sort((a,b)=>b.avg-a.avg);
  document.getElementById('playerCards').innerHTML=sorted.map((p,i)=>{
    const initials=p.name.split(' ').map(n=>n[0]).join('').toUpperCase();
    let badge='';
    if(i===0) badge='<span class="player-badge badge-gold">🥇 #1</span>';
    else if(i===1) badge='<span class="player-badge badge-silver">🥈 #2</span>';
    else if(i===2) badge='<span class="player-badge badge-bronze">🥉 #3</span>';
    return `<div class="player-card" onclick="openPlayerDetail('${p.name.replace(/'/g,"\\'")}')"><div class="player-avatar">${escHtml(initials)}</div><h3>${escHtml(p.name)}</h3><div class="player-stats">⌀ ${p.avg} ${trendHtml(p.trend)} · ${p.matchdays} Spieltage · Best: ${p.best} · σ ${p.std}</div><div class="player-stats" style="margin-top:0.2rem">${winRateHtml(p.wr.wanderWins,p.wr.wanderTotal,'🏆')} ${winRateHtml(p.wr.gruppeWins,p.wr.gruppeTotal,'👥')}</div>${badge}</div>`;
  }).join('');

  let rank=1;
  document.getElementById('allzeitRanking').innerHTML=sorted.map((p,i)=>{
    if(i>0&&p.avg<sorted[i-1].avg) rank=i+1;
    const wPct=p.wr.wanderTotal?Math.round(p.wr.wanderWins/p.wr.wanderTotal*100):0;
    const gPct=p.wr.gruppeTotal?Math.round(p.wr.gruppeWins/p.wr.gruppeTotal*100):0;
    return `<tr${rank<=3?' class="rank-top"':''}><td>${rank}</td><td>${escHtml(p.name)}</td><td>${p.avg}</td><td>${p.hcAvg}</td><td>${p.std}</td><td>${p.matchdays}</td><td>🏆 ${p.wr.wanderWins}/${p.wr.wanderTotal} (${wPct}%)</td><td>👥 ${p.wr.gruppeWins}/${p.wr.gruppeTotal} (${gPct}%)</td><td>${trendHtml(p.trend)}</td></tr>`;
  }).join('')||'<tr><td colspan="9" class="empty-row">Keine Daten</td></tr>';

  const top10=sorted.slice(0,10);
  const maxAvg=top10.length?top10[0].avg:1;
  const colors=['#4f46e5','#7c3aed','#a855f7','#06b6d4','#10b981','#f59e0b','#ef4444','#ec4899','#8b5cf6','#14b8a6'];
  document.getElementById('allzeitChart').innerHTML=top10.map((t,i)=>`<div class="bar-wrapper"><div class="bar-label">${escHtml(t.name)}</div><div class="bar-track"><div class="bar" style="width:${(t.avg/maxAvg*100).toFixed(1)}%;background:${colors[i%colors.length]}">${t.avg}</div></div></div>`).join('');

  renderRecords();
  renderCompareOptions();
}

// --- Head-to-Head Vergleich ---
function renderCompareOptions(){
  const selA=document.getElementById('cmpPlayerA');
  const selB=document.getElementById('cmpPlayerB');
  if(!selA||!selB) return;
  const players=[...new Set(allEntries().map(e=>e.first+' '+e.last))].sort((a,b)=>a.localeCompare(b));
  const opts=players.map(n=>`<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');
  const prevA=selA.value,prevB=selB.value;
  selA.innerHTML='<option value="">– Spieler A –</option>'+opts;
  selB.innerHTML='<option value="">– Spieler B –</option>'+opts;
  if(prevA) selA.value=prevA;
  if(prevB) selB.value=prevB;
}
function comparePlayers(){
  const a=document.getElementById('cmpPlayerA').value;
  const b=document.getElementById('cmpPlayerB').value;
  const box=document.getElementById('compareResult');
  if(!a||!b){box.innerHTML='<p style="font-size:0.78rem;color:var(--text2);padding:0.4rem 0">Bitte zwei Spieler auswählen.</p>';return;}
  if(a===b){box.innerHTML='<p style="font-size:0.78rem;color:var(--text2);padding:0.4rem 0">Bitte zwei unterschiedliche Spieler wählen.</p>';return;}
  const all=allEntries();
  const stat=name=>{
    const pe=all.filter(e=>(e.first+' '+e.last)===name);
    const scores=pe.flatMap(e=>e.scores);
    const rounds=scores.length;
    const avg=rounds?Math.round(pe.reduce((x,e)=>x+e.total,0)/rounds*10)/10:0;
    const wr=getPlayerWinRates(name,all);
    return {avg,best:scores.length?Math.max(...scores):0,worst:scores.length?Math.min(...scores):0,md:[...new Set(pe.map(e=>e.date))].length,rounds,wander:wr.wanderWins,gruppe:wr.gruppeWins,std:getPlayerStdDev(scores)};
  };
  const sa=stat(a),sb=stat(b);
  // Direkte Duelle an gemeinsamen Spieltagen
  const datesA=new Set(all.filter(e=>(e.first+' '+e.last)===a).map(e=>e.date));
  const commonDates=[...new Set(all.filter(e=>(e.first+' '+e.last)===b).map(e=>e.date))].filter(d=>datesA.has(d));
  let h2hA=0,h2hB=0;
  commonDates.forEach(d=>{
    const ae=all.filter(e=>(e.first+' '+e.last)===a&&e.date===d);
    const be=all.filter(e=>(e.first+' '+e.last)===b&&e.date===d);
    if(!ae.length||!be.length) return;
    const aa=ae.reduce((x,e)=>x+e.total,0)/ae.reduce((x,e)=>x+e.scores.length,0);
    const bb=be.reduce((x,e)=>x+e.total,0)/be.reduce((x,e)=>x+e.scores.length,0);
    if(aa>bb) h2hA++; else if(bb>aa) h2hB++;
  });
  const row=(label,va,vb,better)=>{
    let winA=false,winB=false;
    if(better==='high'){winA=va>vb;winB=vb>va;}
    else if(better==='low'){winA=va<vb;winB=vb<va;}
    return `<div class="cmp-row"><div class="cmp-val ${winA?'cmp-win':''}">${va}</div><div class="cmp-mid">${label}</div><div class="cmp-val ${winB?'cmp-win':''}">${vb}</div></div>`;
  };
  box.innerHTML=`
    <div class="cmp-head"><div class="cmp-name">${escHtml(a)}</div><div class="cmp-vs">VS</div><div class="cmp-name">${escHtml(b)}</div></div>
    ${row('⌀ Schnitt',sa.avg,sb.avg,'high')}
    ${row('🎯 Beste Runde',sa.best,sb.best,'high')}
    ${row('📉 Schwächste',sa.worst,sb.worst,'high')}
    ${row('📅 Spieltage',sa.md,sb.md,'high')}
    ${row('🎳 Runden',sa.rounds,sb.rounds,'high')}
    ${row('🏆 Wanderpokal',sa.wander,sb.wander,'high')}
    ${row('👥 Gruppenpokal',sa.gruppe,sb.gruppe,'high')}
    ${row('📊 Konstanz σ',sa.std,sb.std,'low')}
    ${commonDates.length?row('⚔️ Direkte Duelle',h2hA,h2hB,'high'):''}
    <p style="text-align:center;font-size:0.68rem;color:var(--text2);margin-top:0.5rem">${commonDates.length?commonDates.length+' gemeinsame Spieltage':'Keine gemeinsamen Spieltage'} · Grün = Vorteil</p>`;
}

// --- Rekorde / Hall of Fame ---
function renderRecords(){
  const box=document.getElementById('recordsContent');
  if(!box) return;
  const all=allEntries();
  if(!all.length){box.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Noch keine Rekorde vorhanden.</p>';return;}
  const scoreMeta=all.flatMap(e=>e.scores.map(s=>({s,name:e.first+' '+e.last,date:e.date})));
  const maxRound=scoreMeta.reduce((m,x)=>x.s>m.s?x:m,scoreMeta[0]);
  const pd={};
  all.forEach(e=>{const k=e.first+' '+e.last+'|'+e.date;if(!pd[k])pd[k]={name:e.first+' '+e.last,date:e.date,total:0,rounds:0};pd[k].total+=e.total;pd[k].rounds+=e.scores.length;});
  const pdArr=Object.values(pd).map(x=>({...x,avg:x.total/x.rounds}));
  const bestDay=pdArr.reduce((m,x)=>x.avg>m.avg?x:m,pdArr[0]);
  const pmap={};
  all.forEach(e=>{const k=e.first+' '+e.last;if(!pmap[k])pmap[k]={name:k,total:0,rounds:0,scores:[],dates:new Set()};pmap[k].total+=e.total;pmap[k].rounds+=e.scores.length;pmap[k].scores.push(...e.scores);pmap[k].dates.add(e.date);});
  const pArr=Object.values(pmap);
  const bestAvg=pArr.map(p=>({name:p.name,avg:p.total/p.rounds})).reduce((m,x)=>x.avg>m.avg?x:m);
  const mostGames=pArr.map(p=>({name:p.name,md:p.dates.size})).reduce((m,x)=>x.md>m.md?x:m);
  const consistent=pArr.filter(p=>p.scores.length>=3).map(p=>({name:p.name,std:getPlayerStdDev(p.scores)})).sort((a,b)=>a.std-b.std)[0];
  const titles={};
  [...new Set(all.map(e=>e.date))].forEach(d=>{const de=all.filter(e=>e.date===d);const bm=Math.max(...de.map(e=>e.avg));de.filter(e=>e.avg===bm).forEach(w=>{const k=w.first+' '+w.last;titles[k]=(titles[k]||0)+1;});});
  const mostTitles=Object.entries(titles).map(([name,n])=>({name,n})).sort((a,b)=>b.n-a.n)[0];
  const rec=(icon,val,label,sub)=>`<div class="record-card"><div class="record-icon">${icon}</div><div class="record-body"><div class="record-val">${val}</div><div class="record-label">${escHtml(label)}</div><div class="record-sub">${escHtml(sub)}</div></div></div>`;
  box.innerHTML=
    rec('🎯',maxRound.s,'Höchste Runde',maxRound.name+' · '+fmtDate(maxRound.date))+
    rec('🔥',Math.round(bestDay.avg*10)/10,'Bester Spieltag-⌀',bestDay.name+' · '+fmtDate(bestDay.date))+
    rec('⭐',Math.round(bestAvg.avg*10)/10,'Bester Gesamt-⌀',bestAvg.name)+
    (mostTitles?rec('🏆',mostTitles.n+'×','Meiste Titel',mostTitles.name):'')+
    rec('📅',mostGames.md,'Meiste Spieltage',mostGames.name)+
    (consistent?rec('📊','σ '+consistent.std,'Konstantester Spieler',consistent.name):'');
}

// --- Player Detail Modal ---
function openPlayerDetail(name){
  const all=allEntries();
  const pe=all.filter(e=>(e.first+' '+e.last)===name);
  if(!pe.length) return;
  const totalPins=pe.reduce((a,e)=>a+e.total,0);
  const totalRounds=pe.reduce((a,e)=>a+e.scores.length,0);
  const avg=totalRounds?Math.round(totalPins/totalRounds*10)/10:0;
  const allScores=pe.flatMap(e=>e.scores);
  const best=allScores.length?Math.max(...allScores):0;
  const worst=allScores.length?Math.min(...allScores):0;
  const dates=[...new Set(pe.map(e=>e.date))];
  const trend=getPlayerTrend(name,all);
  const wr=getPlayerWinRates(name,all);
  const std=getPlayerStdDev(allScores);
  const liga=pe[pe.length-1].liga;
  const hc=pe[pe.length-1].hc||0;
  const initials=name.split(' ').map(n=>n[0]).join('').toUpperCase();

  const wPct=wr.wanderTotal?Math.round(wr.wanderWins/wr.wanderTotal*100):0;
  const gPct=wr.gruppeTotal?Math.round(wr.gruppeWins/wr.gruppeTotal*100):0;

  let html=`
    <div class="pd-header">
      <div class="player-avatar" style="width:64px;height:64px;font-size:1.3rem">${escHtml(initials)}</div>
      <div class="pd-info">
        <h2>${escHtml(name)}</h2>
        <span class="pd-meta">${escHtml(liga)} · HC ${hc} · ⌀+HC ${Math.round((avg+hc)*10)/10} · σ ${std} ${trendHtml(trend)}</span>
      </div>
    </div>
    <div class="stats-grid pd-stats">
      <div class="stat-card c1"><div class="stat-num">${avg}</div><div class="stat-lbl">⌀ Schnitt</div></div>
      <div class="stat-card c2"><div class="stat-num">${dates.length}</div><div class="stat-lbl">Spieltage</div></div>
      <div class="stat-card c3"><div class="stat-num">${best}</div><div class="stat-lbl">Best</div></div>
      <div class="stat-card c4"><div class="stat-num">${worst}</div><div class="stat-lbl">Schwächste</div></div>
      <div class="stat-card c5"><div class="stat-num">${totalPins}</div><div class="stat-lbl">Pins Gesamt</div></div>
      <div class="stat-card c6"><div class="stat-num">${totalRounds}</div><div class="stat-lbl">Runden</div></div>
    </div>
    <h3 style="font-size:0.85rem;margin:0.8rem 0 0.4rem">🏆 Siegesrate</h3>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem">
      <div class="stat-card c1" style="flex:1;min-width:140px"><div class="stat-num">${wr.wanderWins}/${wr.wanderTotal}</div><div class="stat-lbl">🏆 Wanderpokal (${wPct}%)</div></div>
      <div class="stat-card c2" style="flex:1;min-width:140px"><div class="stat-num">${wr.gruppeWins}/${wr.gruppeTotal}</div><div class="stat-lbl">👥 Gruppenpokal (${gPct}%)</div></div>
    </div>
    <h3 style="font-size:0.85rem;margin:0.8rem 0 0.4rem">📋 Spieltag-Verlauf</h3>
    <div class="table-wrap"><table>
      <thead><tr><th>Datum</th><th>Spielort</th><th>Runden</th><th>Gesamt</th><th>⌀</th></tr></thead>
      <tbody>${dates.sort().reverse().map(d=>{
        const de=pe.filter(e=>e.date===d);
        const dt=de.reduce((a,e)=>a+e.total,0);
        const dr=de.reduce((a,e)=>a+e.scores.length,0);
        const da=Math.round(dt/dr*10)/10;
        const scores=de.flatMap(e=>e.scores);
        return `<tr><td>${fmtDate(d)}</td><td>${escHtml(de[0].venue||'–')}</td><td>${scores.join(', ')}</td><td>${dt}</td><td>${da}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <h3 style="font-size:0.85rem;margin:0.8rem 0 0.4rem">📊 Entwicklung</h3>
    <div class="chart">${dates.sort().map((d,i)=>{
      const de=pe.filter(e=>e.date===d);
      const da=Math.round(de.reduce((a,e)=>a+e.total,0)/de.reduce((a,e)=>a+e.scores.length,0)*10)/10;
      const maxA=best;
      return `<div class="bar-wrapper"><div class="bar-label">${fmtDate(d)}</div><div class="bar-track"><div class="bar" style="width:${(da/maxA*100).toFixed(1)}%;background:${da>=avg?'#10b981':'#f59e0b'}">${da}</div></div></div>`;
    }).join('')}</div>`;

  document.getElementById('playerDetailBody').innerHTML=html;
  document.getElementById('playerDetailModal').classList.add('open');
}
function closePlayerDetail(){document.getElementById('playerDetailModal').classList.remove('open');}

// --- Past Matchdays ---
function renderPastMatchdays(){
  const all=allEntries();
  const dates=[...new Set(all.map(e=>e.date))].sort().reverse();
  const container=document.getElementById('pastMatchdays');
  if(!dates.length){container.innerHTML='<p style="font-size:0.78rem;color:var(--text2)">Keine vergangenen Spieltage</p>';return;}
  container.innerHTML=dates.map(date=>{
    const entries=all.filter(e=>e.date===date);
    const venue=entries[0].venue||'Unbekannt';
    const d=new Date(date+'T00:00:00');
    const day=d.getDate(),monthNames=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
    const month=monthNames[d.getMonth()];
    const totalPins=entries.reduce((a,e)=>a+e.total,0);
    const totalRounds=entries.reduce((a,e)=>a+e.scores.length,0);
    const avgAll=totalRounds?Math.round(totalPins/totalRounds*10)/10:0;
    const rows=entries.sort((a,b)=>b.avg-a.avg).map(e=>`<tr><td>${escHtml(e.first)} ${escHtml(e.last)}</td><td>${escHtml(e.liga)}</td><td>${e.scores.join(', ')}</td><td>${e.total}</td><td>${e.avg}</td></tr>`).join('');
    return `<div class="matchday-card" onclick="toggleMatchday(this)">
      <div class="matchday-header">
        <div class="matchday-info"><div class="matchday-date-badge"><span class="md-day">${day}</span><span class="md-month">${month}</span></div><div class="matchday-meta"><div class="md-location">${escHtml(venue)}</div><div class="md-stats">${entries.length} Spieler · ⌀ ${avgAll} · ${totalRounds} Runden</div></div></div>
        <div class="matchday-actions"><button class="btn btn-sm btn-back" onclick="event.stopPropagation();openEditModal('${date}')" title="Bearbeiten" aria-label="Spieltag ${fmtDate(date)} bearbeiten">✏️</button><button class="btn-delete" onclick="event.stopPropagation();deleteMatchday('${date}')" title="Löschen" aria-label="Spieltag ${fmtDate(date)} löschen">✕</button><span class="matchday-toggle">▼</span></div>
      </div>
      <div class="matchday-body"><table><thead><tr><th>Name</th><th>Liga</th><th>Runden</th><th>Gesamt</th><th>⌀</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
  }).join('');
}
function toggleMatchday(el){el.classList.toggle('expanded');}
let _lastDeletedMatchday=null;
function deleteMatchday(date){
  if(!confirm('Spieltag vom '+fmtDate(date)+' wirklich löschen?')) return;
  // Sicherung für Rückgängig-Funktion
  _lastDeletedMatchday={date,herren:getLiga('herren').filter(e=>e.date===date),frauen:getLiga('frauen').filter(e=>e.date===date),rentner:getLiga('rentner').filter(e=>e.date===date)};
  ['herren','frauen','rentner'].forEach(l=>{setLiga(l,getLiga(l).filter(e=>e.date!==date));});
  renderPastMatchdays();
  renderAllEntries();
  renderCalendar();
  showToast('Spieltag gelöscht.','info',6000,{label:'↶ Rückgängig',onClick:undoDeleteMatchday});
}
function undoDeleteMatchday(){
  if(!_lastDeletedMatchday) return;
  const b=_lastDeletedMatchday;
  ['herren','frauen','rentner'].forEach(l=>{
    if(b[l]&&b[l].length){const data=getLiga(l);b[l].forEach(e=>data.push(e));setLiga(l,data);}
  });
  _lastDeletedMatchday=null;
  renderPastMatchdays();
  renderAllEntries();
  renderCalendar();
  showToast('Löschen rückgängig gemacht.','success');
}

// --- All Entries Table ---
let _allEntriesSort={key:'date',dir:'desc'};
function sortAllEntries(key){
  if(_allEntriesSort.key===key) _allEntriesSort.dir=_allEntriesSort.dir==='asc'?'desc':'asc';
  else _allEntriesSort={key,dir:key==='date'?'desc':'asc'};
  renderAllEntries();
}
function renderAllEntries(){
  const {key,dir}=_allEntriesSort;
  const mult=dir==='asc'?1:-1;
  const all=allEntries().map(e=>({...e,name:(e.first+' '+e.last).toLowerCase(),rounds:e.scores.length}));
  all.sort((a,b)=>{
    let va,vb;
    switch(key){
      case 'name': va=a.name;vb=b.name;break;
      case 'liga': va=a.liga;vb=b.liga;break;
      case 'rounds': va=a.rounds;vb=b.rounds;break;
      case 'total': va=a.total;vb=b.total;break;
      case 'avg': va=a.avg;vb=b.avg;break;
      default: va=a.date;vb=b.date;
    }
    if(va<vb) return -mult;
    if(va>vb) return mult;
    return 0;
  });
  const body=document.getElementById('allEntriesBody');
  if(!all.length){body.innerHTML='<tr><td colspan="6" class="empty-row">Keine Einträge</td></tr>';return;}
  body.innerHTML=all.map(e=>`<tr><td>${fmtDate(e.date)}</td><td>${escHtml(e.first)} ${escHtml(e.last)}</td><td>${escHtml(e.liga)}</td><td>${e.scores.join(', ')}</td><td>${e.total}</td><td>${e.avg}</td></tr>`).join('');
  const table=document.getElementById('allEntriesTable');
  if(table) table.querySelectorAll('th.sortable').forEach(th=>{
    th.classList.remove('sort-asc','sort-desc');
    if(th.dataset.sortkey===key) th.classList.add(dir==='asc'?'sort-asc':'sort-desc');
  });
}

// --- Edit Modal ---
function openEditModal(date){
  const all=allEntries().filter(e=>e.date===date);
  if(!all.length) return;
  _editIdx=date;
  document.getElementById('editModalTitle').textContent='Spieltag bearbeiten – '+fmtDate(date);
  document.getElementById('editModalBody').innerHTML=all.map((e,i)=>`<div class="edit-row" data-liga="${escHtml(e.liga)}">
    <span class="edit-name">${escHtml(e.first)} ${escHtml(e.last)}</span>
    <select class="edit-liga" style="width:80px"><option value="herren" ${e.liga==='herren'?'selected':''}>Herren</option><option value="frauen" ${e.liga==='frauen'?'selected':''}>Frauen</option><option value="rentner" ${e.liga==='rentner'?'selected':''}>Rentner</option></select>
    <input class="edit-scores" value="${e.scores.join(', ')}" style="width:120px">
    <input type="number" class="edit-hc" value="${e.hc||0}" style="width:55px">
    <select class="edit-shoes" style="width:70px"><option value="0" ${!e.ownShoes?'selected':''}>Leih</option><option value="1" ${e.ownShoes?'selected':''}>Eigene</option></select>
    <button class="btn-delete" onclick="this.parentElement.remove()">✕</button>
  </div>`).join('');
  document.getElementById('editModal').classList.add('open');
}
function closeEditModal(){document.getElementById('editModal').classList.remove('open');_editIdx=null;}
function saveEditedMatchday(){
  if(!_editIdx) return;
  const date=_editIdx;
  ['herren','frauen','rentner'].forEach(l=>{setLiga(l,getLiga(l).filter(e=>e.date!==date));});
  const rows=document.querySelectorAll('#editModalBody .edit-row');
  rows.forEach(row=>{
    const name=row.querySelector('.edit-name').textContent.trim();
    const [first,...rest]=name.split(' ');
    const last=rest.join(' ');
    const liga=row.querySelector('.edit-liga').value;
    const scoresStr=row.querySelector('.edit-scores').value;
    const scores=scoresStr.split(',').map(s=>parseInt(s.trim())).filter(n=>!isNaN(n)&&n>0);
    const hc=parseInt(row.querySelector('.edit-hc').value)||0;
    const ownShoes=parseInt(row.querySelector('.edit-shoes').value)||0;
    if(!scores.length) return;
    const total=scores.reduce((a,b)=>a+b,0);
    const avg=Math.round(total/scores.length*10)/10;
    const existing=getLiga(liga);
    const allE=allEntries();
    const refEntry=allE.find(e=>e.date===date);
    existing.push({date,venue:refEntry?refEntry.venue:'',address:refEntry?refEntry.address:'',first,last,scores,total,avg,hc,ownShoes});
    setLiga(liga,existing);
  });
  closeEditModal();
  renderPastMatchdays();
  renderAllEntries();
  showToast('Spieltag aktualisiert!','success');
}

// --- Calendar ---
function setCalView(view,btn){
  _calView=view;
  document.querySelectorAll('.cal-view-btn').forEach(b=>b.classList.remove('active'));
  if(btn) btn.classList.add('active');
  renderCalendar();
}
function calPrev(){
  if(_calView==='month') _calDate.setMonth(_calDate.getMonth()-1);
  else _calDate.setFullYear(_calDate.getFullYear()-1);
  renderCalendar();
}
function calNext(){
  if(_calView==='month') _calDate.setMonth(_calDate.getMonth()+1);
  else _calDate.setFullYear(_calDate.getFullYear()+1);
  renderCalendar();
}
function calCellClick(iso){
  const all=allEntries();
  const dayEntries=all.filter(e=>e.date===iso);
  if(dayEntries.length){
    const venue=dayEntries[0].venue||'Unbekannt';
    const totalRounds=dayEntries.reduce((a,e)=>a+e.scores.length,0);
    const totalPins=dayEntries.reduce((a,e)=>a+e.total,0);
    const avg=totalRounds?Math.round(totalPins/totalRounds*10)/10:0;
    const bestPlayer=dayEntries.sort((a,b)=>b.avg-a.avg)[0];
    showToast(`${fmtDate(iso)} · ${venue} · ${dayEntries.length} Spieler · ⌀ ${avg} · 🏆 ${bestPlayer.first} ${bestPlayer.last}`,'info',4000);
  } else {
    const sched=getScheduledDates().find(d=>d.date===iso);
    if(sched) showToast(`Geplant: ${fmtDate(iso)}`,'info',3000);
  }
}
function renderCalendar(){
  const grid=document.getElementById('calendarGrid');
  const title=document.getElementById('calTitle');
  const monthNames=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
  const dayNames=['Mo','Di','Mi','Do','Fr','Sa','So'];
  const y=_calDate.getFullYear(),m=_calDate.getMonth();
  const all=allEntries();
  const gameDates=new Set(all.map(e=>e.date));
  const scheduled=new Set(getScheduledDates().map(d=>d.date));
  const today=new Date();
  const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');

  if(_calView==='month'){
    title.textContent=monthNames[m]+' '+y;
    const first=new Date(y,m,1);
    const startDay=(first.getDay()+6)%7;
    const daysInMonth=new Date(y,m+1,0).getDate();
    const prevDays=new Date(y,m,0).getDate();
    let html='<div class="cal-grid">';
    dayNames.forEach(d=>html+=`<div class="cal-header-cell">${d}</div>`);
    for(let i=startDay-1;i>=0;i--) html+=`<div class="cal-cell other-month">${prevDays-i}</div>`;
    for(let d=1;d<=daysInMonth;d++){
      const iso=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
      let cls='cal-cell';
      if(iso===todayStr) cls+=' today';
      if(gameDates.has(iso)) cls+=' has-games';
      if(scheduled.has(iso)) cls+=' scheduled';
      const clickable=gameDates.has(iso)||scheduled.has(iso)?` onclick="calCellClick('${iso}')"`:''
      html+=`<div class="${cls}"${clickable}>${d}</div>`;
    }
    const totalCells=startDay+daysInMonth;const rem=totalCells%7?7-totalCells%7:0;
    for(let i=1;i<=rem;i++) html+=`<div class="cal-cell other-month">${i}</div>`;
    html+='</div>';
    grid.innerHTML=html;
  } else {
    title.textContent=y.toString();
    let html='<div class="cal-year-grid">';
    monthNames.forEach((name,mi)=>{
      const prefix=y+'-'+String(mi+1).padStart(2,'0');
      const gameCount=[...gameDates].filter(d=>d.startsWith(prefix)).length;
      const schedCount=[...scheduled].filter(d=>d.startsWith(prefix)).length;
      let countText='';
      if(gameCount) countText+=gameCount+' Spieltage';
      if(schedCount) countText+=(countText?' · ':'')+schedCount+' Termine';
      html+=`<div class="cal-month-card" onclick="_calDate.setMonth(${mi});setCalView('month',document.querySelector('.cal-view-btn'))">${name}<span class="month-count">${countText||'–'}</span></div>`;
    });
    html+='</div>';
    grid.innerHTML=html;
  }
}

// --- Global Search ---
function globalSearchHandler(val){
  const dd=document.getElementById('searchDropdown');
  if(!val||val.length<2){dd.classList.remove('open');return;}
  const lower=val.toLowerCase();
  const all=allEntries();
  const results=[];
  const players=[...new Set(all.map(e=>e.first+' '+e.last))];
  players.filter(p=>p.toLowerCase().includes(lower)).forEach(p=>{
    const pe=all.filter(e=>e.first+' '+e.last===p);
    const avg=pe.reduce((a,e)=>a+e.total,0)/pe.reduce((a,e)=>a+e.scores.length,0);
    results.push({text:'👤 '+p,sub:'⌀ '+Math.round(avg*10)/10+' · '+pe.length+' Einträge',action:"showPage('spieler',document.querySelectorAll('.nav-item')[3])"});
  });
  const venues=[...new Set(all.map(e=>e.venue).filter(v=>v))];
  venues.filter(v=>v.toLowerCase().includes(lower)).forEach(v=>{
    const ve=all.filter(e=>e.venue===v);
    results.push({text:'📍 '+v,sub:[...new Set(ve.map(e=>e.date))].length+' Spieltage',action:"showPage('spieltage',document.querySelectorAll('.nav-item')[4])"});
  });
  getSavedPlayers().filter(p=>(p.first+' '+p.last).toLowerCase().includes(lower)).forEach(p=>{
    if(!results.find(r=>r.text.includes(p.first+' '+p.last))) results.push({text:'👤 '+p.first+' '+p.last,sub:p.liga+' (gespeichert)',action:"showPage('spieler',document.querySelectorAll('.nav-item')[3])"});
  });
  if(!results.length){dd.classList.remove('open');return;}
  dd.innerHTML=results.slice(0,8).map(r=>`<div class="search-item" onmousedown="${r.action}"><strong>${escHtml(r.text)}</strong><br><span style="font-size:0.65rem;color:var(--text2)">${escHtml(r.sub)}</span></div>`).join('');
  dd.classList.add('open');
}

// --- Filter Functions ---
function filterSpieler(liga,btn){
  _spielerLigaFilter=liga;
  document.querySelectorAll('#spielerFilterBar .filter-chip').forEach(c=>c.classList.remove('active'));
  if(btn) btn.classList.add('active');
  renderSpieler();
}
function filterSaisonLiga(liga,btn){
  _saisonLigaFilter=liga;
  document.querySelectorAll('#saisonLigaFilter .filter-chip').forEach(c=>c.classList.remove('active'));
  if(btn) btn.classList.add('active');
  renderSaison();
}
function filterPayments(status,btn){
  _paymentFilter=status;
  document.querySelectorAll('#paymentFilterBar .filter-chip').forEach(c=>c.classList.remove('active'));
  if(btn) btn.classList.add('active');
  renderPayments();
}

// --- Dark Mode ---
function toggleDarkMode(){
  _darkMode=!_darkMode;
  document.body.classList.toggle('dark-mode',_darkMode);
  localStorage.setItem('bowlingDarkMode',_darkMode?'1':'0');
  const btn=document.getElementById('darkModeBtn');
  if(btn) btn.textContent=_darkMode?'☀️':'🌙';
}
function applyDarkMode(){
  if(_darkMode){
    document.body.classList.add('dark-mode');
    const btn=document.getElementById('darkModeBtn');
    if(btn) btn.textContent='☀️';
  }
}

// --- Export / Import ---
function exportData(){
  const data={
    bowlingExport:true,version:1,
    exportDate:new Date().toISOString(),
    herren:getLiga('herren'),
    frauen:getLiga('frauen'),
    rentner:getLiga('rentner'),
    players:getSavedPlayers(),
    venues:getSavedVenues(),
    payments:getPayments(),
    scheduledDates:getScheduledDates()
  };
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=`bowling-daten-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Daten exportiert!','success');
}

function triggerImport(){document.getElementById('importFileInput').click();}
function validateImportData(data){
  const errors=[];
  if(!data||typeof data!=='object') return ['Datei enthält kein gültiges JSON-Objekt.'];
  if(!data.bowlingExport) errors.push('Kein Bowling-Export (Feld "bowlingExport" fehlt).');
  ['herren','frauen','rentner'].forEach(l=>{
    if(data[l]!==undefined){
      if(!Array.isArray(data[l])){errors.push(`Liga "${l}" ist kein Array.`);return;}
      data[l].forEach((e,i)=>{
        if(!e||typeof e!=='object') errors.push(`${l}[${i}]: kein gültiges Objekt.`);
        else{
          if(!e.date) errors.push(`${l}[${i}]: Datum fehlt.`);
          if(!Array.isArray(e.scores)) errors.push(`${l}[${i}]: "scores" ist kein Array.`);
        }
      });
    }
  });
  if(data.players!==undefined&&!Array.isArray(data.players)) errors.push('"players" ist kein Array.');
  if(data.venues!==undefined&&!Array.isArray(data.venues)) errors.push('"venues" ist kein Array.');
  if(data.scheduledDates!==undefined&&!Array.isArray(data.scheduledDates)) errors.push('"scheduledDates" ist kein Array.');
  if(data.payments!==undefined&&(typeof data.payments!=='object'||Array.isArray(data.payments))) errors.push('"payments" ist kein Objekt.');
  return errors;
}
function handleImportFile(event){
  const file=event.target.files[0];
  if(!file) return;
  const reader=new FileReader();
  reader.onload=function(e){
    try{
      const data=JSON.parse(e.target.result);
      const errors=validateImportData(data);
      if(errors.length){
        showToast('Import abgebrochen – '+errors[0]+(errors.length>1?` (+${errors.length-1} weitere Probleme)`:''),'error',7000);
        return;
      }
      if(!confirm('Alle aktuellen Daten werden durch den Import ersetzt. Fortfahren?')) return;
      if(data.herren) setLiga('herren',data.herren);
      if(data.frauen) setLiga('frauen',data.frauen);
      if(data.rentner) setLiga('rentner',data.rentner);
      if(data.players) setSavedPlayers(data.players);
      if(data.venues) setSavedVenues(data.venues);
      if(data.payments) setPayments(data.payments);
      if(data.scheduledDates) setScheduledDates(data.scheduledDates);
      showToast('Daten erfolgreich importiert!','success');
      showPage('home',document.querySelectorAll('.nav-item')[0]);
    }catch(err){
      showToast('Fehler beim Import: '+err.message,'error');
    }
  };
  reader.readAsText(file);
  event.target.value='';
}
function resetAllData(){
  if(!confirm('ALLE Daten unwiderruflich löschen?')) return;
  if(!confirm('Wirklich sicher? Diese Aktion kann NICHT rückgängig gemacht werden!')) return;
  ['bowlingLiga_herren','bowlingLiga_frauen','bowlingLiga_rentner','bowlingSavedPlayers','bowlingSavedVenues','bowlingPayments','bowlingScheduledDates','bowlingBackupReminder','bowlingDemoLoaded4','bowlingDemoLoaded5','bowlingDemoLoaded6'].forEach(k=>localStorage.removeItem(k));
  _currentEntries=[];
  showToast('Alle Daten gelöscht.','info');
  showPage('home',document.querySelectorAll('.nav-item')[0]);
  renderCurrentMatchday();
  updateNextMatchday();
}

// --- Demo Data ---
function loadDemoData(){
  if(localStorage.getItem('bowlingDemoLoaded6')) return;
  // Migration älterer Versionen
  if(localStorage.getItem('bowlingDemoLoaded5')||localStorage.getItem('bowlingDemoLoaded4')){localStorage.setItem('bowlingDemoLoaded6','1');return;}

  const venues=[
    {name:'Bowling World',address:'Hauptstr. 12, Köln',costGame:4.50,costShoes:3.50},
    {name:'Strike Center',address:'Am Markt 5, Düsseldorf',costGame:5.00,costShoes:4.00},
    {name:'Pin Palace',address:'Berliner Str. 88, Bonn',costGame:4.00,costShoes:3.00}
  ];
  setSavedVenues(venues);

  const players=[
    {first:'Max',last:'Müller',liga:'herren',hc:0,ownShoes:1},
    {first:'Tom',last:'Schmidt',liga:'herren',hc:5,ownShoes:0},
    {first:'Jan',last:'Weber',liga:'herren',hc:0,ownShoes:0},
    {first:'Peter',last:'Lang',liga:'herren',hc:8,ownShoes:1},
    {first:'Lisa',last:'Fischer',liga:'frauen',hc:10,ownShoes:1},
    {first:'Anna',last:'Klein',liga:'frauen',hc:5,ownShoes:0},
    {first:'Sarah',last:'Becker',liga:'frauen',hc:0,ownShoes:0},
    {first:'Karl',last:'Braun',liga:'rentner',hc:15,ownShoes:1},
    {first:'Hans',last:'Wagner',liga:'rentner',hc:10,ownShoes:0},
    {first:'Monika',last:'Schulz',liga:'rentner',hc:12,ownShoes:0}
  ];
  setSavedPlayers(players);

  const today=new Date();
  const schedDates=[];
  for(let i=1;i<=6;i++){
    const d=new Date(today);d.setDate(today.getDate()+i*14);
    schedDates.push({date:d.toISOString().slice(0,10)});
  }
  setScheduledDates(schedDates);

  // Helper zum Eintragen
  function addMatch(match,playerList,scoresMap){
    playerList.forEach(p=>{
      const key=p.first+' '+p.last;
      if(!scoresMap[key]) return;
      const scores=scoresMap[key];
      const total=scores.reduce((a,b)=>a+b,0);
      const avg=Math.round(total/scores.length*10)/10;
      const data=getLiga(p.liga);
      data.push({date:match.date,venue:match.venue,address:match.address,first:p.first,last:p.last,scores,total,avg,hc:p.hc,ownShoes:p.ownShoes});
      setLiga(p.liga,data);
    });
  }

  // ===== 2025 =====
  addMatch({date:'2025-09-18',venue:'Bowling World',address:'Hauptstr. 12, Köln'},players,{
    'Max Müller':[170,155,180],'Tom Schmidt':[140,130,150],'Jan Weber':[120,135,125],'Peter Lang':[155,160,145],
    'Lisa Fischer':[150,165,160],'Anna Klein':[110,125,115],'Sarah Becker':[135,140,130],
    'Karl Braun':[130,140,135],'Hans Wagner':[100,110,105],'Monika Schulz':[115,120,110]
  });
  addMatch({date:'2025-10-16',venue:'Strike Center',address:'Am Markt 5, Düsseldorf'},players,{
    'Max Müller':[165,190,175],'Tom Schmidt':[155,145,160],'Jan Weber':[130,140,135],'Peter Lang':[170,150,165],
    'Lisa Fischer':[145,155,170],'Anna Klein':[120,130,125],'Sarah Becker':[145,150,140],
    'Karl Braun':[125,135,140],'Hans Wagner':[115,105,110],'Monika Schulz':[125,115,120]
  });
  addMatch({date:'2025-11-20',venue:'Pin Palace',address:'Berliner Str. 88, Bonn'},players,{
    'Max Müller':[185,170,160],'Tom Schmidt':[135,150,145],'Jan Weber':[145,130,125],'Peter Lang':[160,175,155],
    'Lisa Fischer':[160,170,155],'Anna Klein':[115,120,130],'Sarah Becker':[140,135,150],
    'Karl Braun':[140,130,145],'Hans Wagner':[105,115,120],'Monika Schulz':[120,130,115]
  });
  addMatch({date:'2025-12-11',venue:'Bowling World',address:'Hauptstr. 12, Köln'},players,{
    'Max Müller':[200,175,180],'Tom Schmidt':[160,155,165],'Jan Weber':[135,140,150],'Peter Lang':[180,165,170],
    'Lisa Fischer':[165,160,175],'Anna Klein':[130,125,135],'Sarah Becker':[155,145,160],
    'Karl Braun':[135,145,130],'Hans Wagner':[110,120,115],'Monika Schulz':[130,120,125]
  });

  // ===== 2026 =====
  addMatch({date:'2026-01-15',venue:'Strike Center',address:'Am Markt 5, Düsseldorf'},players,{
    'Max Müller':[180,165,190],'Tom Schmidt':[150,140,160],'Jan Weber':[130,145,135],'Peter Lang':[165,175,160],
    'Lisa Fischer':[160,175,170],'Anna Klein':[120,135,125],'Sarah Becker':[145,155,140],
    'Karl Braun':[140,150,145],'Hans Wagner':[110,120,115],'Monika Schulz':[125,130,120]
  });
  addMatch({date:'2026-02-12',venue:'Bowling World',address:'Hauptstr. 12, Köln'},players,{
    'Max Müller':[175,200,185],'Tom Schmidt':[165,155,170],'Jan Weber':[140,150,145],'Peter Lang':[180,170,175],
    'Lisa Fischer':[155,165,180],'Anna Klein':[130,140,135],'Sarah Becker':[160,150,155],
    'Karl Braun':[135,145,150],'Hans Wagner':[125,115,120],'Monika Schulz':[135,125,130]
  });
  addMatch({date:'2026-03-19',venue:'Pin Palace',address:'Berliner Str. 88, Bonn'},players,{
    'Max Müller':[195,180,170],'Tom Schmidt':[145,160,155],'Jan Weber':[155,140,135],'Peter Lang':[175,185,170],
    'Lisa Fischer':[170,180,165],'Anna Klein':[125,130,140],'Sarah Becker':[155,160,150],
    'Karl Braun':[150,140,155],'Hans Wagner':[115,125,130],'Monika Schulz':[130,140,125]
  });
  addMatch({date:'2026-04-16',venue:'Strike Center',address:'Am Markt 5, Düsseldorf'},players,{
    'Max Müller':[210,185,190],'Tom Schmidt':[170,165,175],'Jan Weber':[145,150,160],'Peter Lang':[190,175,185],
    'Lisa Fischer':[175,170,185],'Anna Klein':[140,135,145],'Sarah Becker':[165,155,170],
    'Karl Braun':[145,155,140],'Hans Wagner':[120,130,125],'Monika Schulz':[140,130,135]
  });
  addMatch({date:'2026-05-14',venue:'Bowling World',address:'Hauptstr. 12, Köln'},players,{
    'Max Müller':[200,195,205],'Tom Schmidt':[180,170,165],'Jan Weber':[150,155,140],'Peter Lang':[185,180,190],
    'Lisa Fischer':[180,175,190],'Anna Klein':[135,140,130],'Sarah Becker':[170,160,165],
    'Karl Braun':[155,150,145],'Hans Wagner':[130,125,120],'Monika Schulz':[135,140,130]
  });
  addMatch({date:'2026-06-04',venue:'Pin Palace',address:'Berliner Str. 88, Bonn'},players,{
    'Max Müller':[190,210,185],'Tom Schmidt':[175,160,180],'Jan Weber':[140,160,145],'Peter Lang':[195,185,175],
    'Lisa Fischer':[185,190,170],'Anna Klein':[145,130,150],'Sarah Becker':[160,175,155],
    'Karl Braun':[150,160,140],'Hans Wagner':[125,135,115],'Monika Schulz':[145,135,140]
  });

  // Demo-Zahlungen – einige Spieler haben teilweise bezahlt
  const payments={};
  payments['Tom Schmidt']=35;
  payments['Jan Weber']=20;
  payments['Anna Klein']=25;
  payments['Sarah Becker']=40;
  payments['Hans Wagner']=55;
  payments['Monika Schulz']=30;
  setPayments(payments);

  localStorage.setItem('bowlingDemoLoaded6','1');
}

// --- Init ---
function bindEnter(id,fn){
  const el=document.getElementById(id);
  if(el) el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();fn();}});
}
function setupKeyboardAndA11y(){
  // Enter-Navigation im Spieltag-Formular
  const lastName=document.getElementById('playerLast');
  if(lastName) lastName.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();const gi=document.querySelector('#gameScoresRow .game-input');if(gi)gi.focus();}
  });
  const scoresRow=document.getElementById('gameScoresRow');
  if(scoresRow) scoresRow.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.classList.contains('game-input')){
      e.preventDefault();
      const inputs=[...document.querySelectorAll('#gameScoresRow .game-input')];
      const idx=inputs.indexOf(e.target);
      if(idx>-1&&idx<inputs.length-1) inputs[idx+1].focus();
      else submitEntry();
    }
  });
  // Enter zum Absenden bei weiteren Formularen
  bindEnter('paymentAmount',savePayment);
  bindEnter('schedDate',addScheduledDate);
  bindEnter('newPlayerLast',addSavedPlayer);
  bindEnter('newVenueAddr',addSavedVenue);
  // ESC schließt Modals & Popups
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      ['editModal','paymentModal','playerDetailModal'].forEach(id=>{
        const m=document.getElementById(id);
        if(m&&m.classList.contains('open')) m.classList.remove('open');
      });
      const dc=document.getElementById('dateCalPopup');
      if(dc) dc.classList.remove('open');
    }
  });
  // Klick auf Overlay schließt Modal
  ['editModal','paymentModal','playerDetailModal'].forEach(id=>{
    const ov=document.getElementById(id);
    if(ov) ov.addEventListener('mousedown',e=>{if(e.target===ov)ov.classList.remove('open');});
  });
}
function init(){
  loadDemoData();
  applyDarkMode();
  initGameFields();
  updateNextMatchday();
  setupKeyboardAndA11y();
  document.getElementById('matchDate').valueAsDate=new Date();
}
init();