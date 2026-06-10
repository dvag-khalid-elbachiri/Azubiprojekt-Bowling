/* ===== Bowling Tracker – app.js ===== */

// ── Storage helpers ──
const LIGA_KEYS = { herren: 'bowlingLiga_herren', frauen: 'bowlingLiga_frauen', rentner: 'bowlingLiga_rentner' };
function loadGames(liga) { return JSON.parse(localStorage.getItem(LIGA_KEYS[liga]) || '[]'); }
function saveGames(liga, data) { localStorage.setItem(LIGA_KEYS[liga], JSON.stringify(data)); }
function loadAllGames() { let all = []; for (const l of ['herren','frauen','rentner']) { loadGames(l).forEach(g => { g.liga = l; all.push(g); }); } return all; }
function loadPayments() { return JSON.parse(localStorage.getItem('bowlingPayments') || '{}'); }
function savePayments(p) { localStorage.setItem('bowlingPayments', JSON.stringify(p)); }
function loadSavedPlayers() { return JSON.parse(localStorage.getItem('bowlingSavedPlayers') || '[]'); }
function saveSavedPlayers(p) { localStorage.setItem('bowlingSavedPlayers', JSON.stringify(p)); }
function loadSavedVenues() { return JSON.parse(localStorage.getItem('bowlingSavedVenues') || '[]'); }
function saveSavedVenues(v) { localStorage.setItem('bowlingSavedVenues', JSON.stringify(v)); }
function loadScheduledDates() { return JSON.parse(localStorage.getItem('bowlingScheduledDates') || '[]'); }
function saveScheduledDates(d) { localStorage.setItem('bowlingScheduledDates', JSON.stringify(d)); }

// ── Pending matchday ──
let _pendingMatchday = { date: '', venue: '', address: '', entries: [] };

// ── Demo data ──
function initDemoData() {
  if (localStorage.getItem('bowlingDemoLoaded')) return;
  const players = [
    { first: 'Thomas', last: 'Müller', liga: 'herren' },
    { first: 'Stefan', last: 'Schmidt', liga: 'herren' },
    { first: 'Michael', last: 'Weber', liga: 'herren' },
    { first: 'Andreas', last: 'Fischer', liga: 'herren' },
    { first: 'Sabine', last: 'Becker', liga: 'frauen' },
    { first: 'Claudia', last: 'Hoffmann', liga: 'frauen' },
    { first: 'Petra', last: 'Koch', liga: 'frauen' },
    { first: 'Hans', last: 'Wagner', liga: 'rentner' },
    { first: 'Karl', last: 'Schulz', liga: 'rentner' },
    { first: 'Werner', last: 'Braun', liga: 'rentner' }
  ];
  saveSavedPlayers(players);
  const venues = [
    { name: 'Bowl Factory Berlin', address: 'Hauptstr. 12, Berlin' },
    { name: 'Strike Center Hamburg', address: 'Reeperbahn 45, Hamburg' },
    { name: 'Pin Palace München', address: 'Leopoldstr. 78, München' },
    { name: 'Super Bowl Köln', address: 'Domstr. 5, Köln' },
    { name: 'Lucky Lanes Frankfurt', address: 'Zeil 90, Frankfurt' }
  ];
  saveSavedVenues(venues);

  const today = new Date();
  const sched = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + (i + 1) * 14);
    sched.push({ date: fmt(d), venue: venues[i % venues.length].name });
  }
  saveScheduledDates(sched);

  const herren = [], frauen = [], rentner = [];
  for (let m = 0; m < 6; m++) {
    const d = new Date(today);
    d.setMonth(d.getMonth() - m - 1);
    const ds = fmt(d);
    const v = venues[m % venues.length];
    const rndScores = (n, min, max) => Array.from({ length: n }, () => Math.floor(Math.random() * (max - min) + min));
    for (const p of players.filter(x => x.liga === 'herren')) {
      const sc = rndScores(3, 120, 220);
      herren.push({ date: ds, venue: v.name, address: v.address, firstName: p.first, lastName: p.last, scores: sc, total: sc.reduce((a, b) => a + b, 0), avg: +(sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1), hc: Math.random() > 0.5 ? 10 : 0, shoes: Math.random() > 0.3 ? 3.5 : 0 });
    }
    for (const p of players.filter(x => x.liga === 'frauen')) {
      const sc = rndScores(3, 100, 200);
      frauen.push({ date: ds, venue: v.name, address: v.address, firstName: p.first, lastName: p.last, scores: sc, total: sc.reduce((a, b) => a + b, 0), avg: +(sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1), hc: Math.random() > 0.5 ? 10 : 0, shoes: Math.random() > 0.3 ? 3.5 : 0 });
    }
    for (const p of players.filter(x => x.liga === 'rentner')) {
      const sc = rndScores(3, 90, 180);
      rentner.push({ date: ds, venue: v.name, address: v.address, firstName: p.first, lastName: p.last, scores: sc, total: sc.reduce((a, b) => a + b, 0), avg: +(sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1), hc: Math.random() > 0.5 ? 10 : 0, shoes: Math.random() > 0.3 ? 3.5 : 0 });
    }
  }
  saveGames('herren', herren);
  saveGames('frauen', frauen);
  saveGames('rentner', rentner);

  const pay = {};
  players.forEach(p => { const k = p.first + ' ' + p.last; pay[k] = { amount: +(Math.random() * 20 + 5).toFixed(2), paid: Math.random() > 0.4 }; });
  savePayments(pay);
  localStorage.setItem('bowlingDemoLoaded', '1');
}

// ── Helpers ──
function fmt(d) { return d.toISOString().slice(0, 10); }
function fmtDE(s) { const [y, m, d] = s.split('-'); return d + '.' + m + '.' + y; }
function weekday(s) { return new Date(s + 'T00:00:00').toLocaleDateString('de-DE', { weekday: 'long' }); }
function $(id) { return document.getElementById(id); }

// ── Page navigation ──
function showPage(name, btn) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  $('page-' + name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  updateAll();
  if (name === 'home') updateNextMatchday();
}

function showSubPage(id, btn) {
  document.querySelectorAll('#page-verwaltung .sub-page').forEach(p => p.classList.remove('active'));
  $(id).classList.add('active');
  document.querySelectorAll('#page-verwaltung .sub-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

// ── Next Matchday Banner ──
function updateNextMatchday() {
  const sched = loadScheduledDates();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let next = null;
  for (const s of sched) {
    const d = new Date(s.date + 'T00:00:00');
    if (d >= today) { if (!next || d < new Date(next.date + 'T00:00:00')) next = s; }
  }
  if (next) {
    const nd = new Date(next.date + 'T00:00:00');
    $('nextMdDate').textContent = weekday(next.date) + ', ' + fmtDE(next.date) + (next.venue ? ' – ' + next.venue : '');
    const diff = Math.ceil((nd - today) / 86400000);
    $('nextMdCountdown').textContent = diff === 0 ? '🎳 Heute!' : diff === 1 ? 'Morgen!' : 'in ' + diff + ' Tagen';
    $('nextMatchdayBanner').style.display = 'flex';
  } else {
    $('nextMdDate').textContent = 'Kein Termin geplant';
    $('nextMdCountdown').textContent = '–';
  }
}

// ── Autocomplete: Player ──
function showPlayerAC(val) {
  const dd = $('playerACDropdown');
  if (!val) { dd.classList.remove('open'); return; }
  const sp = loadSavedPlayers();
  const q = val.toLowerCase();
  const matches = sp.filter(p => p.first.toLowerCase().includes(q) || p.last.toLowerCase().includes(q));
  if (!matches.length) { dd.classList.remove('open'); return; }
  dd.innerHTML = matches.map((p, i) => '<div class="ac-item" onmousedown="pickPlayerAC(\'' + p.first + '\',\'' + p.last + '\',\'' + (p.liga || 'herren') + '\')"><strong>' + p.first + '</strong> ' + p.last + ' <span style="color:#9ca3af;font-size:0.65rem">(' + (p.liga || 'herren') + ')</span></div>').join('');
  dd.classList.add('open');
}
function pickPlayerAC(fn, ln, liga) {
  $('playerFirst').value = fn;
  $('playerLast').value = ln;
  $('playerLiga').value = liga || 'herren';
  $('playerACDropdown').classList.remove('open');
}

// ── Autocomplete: Venue ──
function showVenueAC(val) {
  const dd = $('venueACDropdown');
  if (!val) { dd.classList.remove('open'); return; }
  const sv = loadSavedVenues();
  const q = val.toLowerCase();
  const matches = sv.filter(v => v.name.toLowerCase().includes(q));
  if (!matches.length) { dd.classList.remove('open'); return; }
  dd.innerHTML = matches.map(v => '<div class="ac-item" onmousedown="pickVenueAC(\'' + v.name.replace(/'/g, "\\'") + '\',\'' + (v.address || '').replace(/'/g, "\\'") + '\')">' + v.name + ' <span style="color:#9ca3af;font-size:0.65rem">' + v.address + '</span></div>').join('');
  dd.classList.add('open');
}
function pickVenueAC(name, addr) {
  $('matchVenue').value = name;
  $('matchAddress').value = addr;
  $('venueACDropdown').classList.remove('open');
}

// ── Add player to pending matchday ──
var _gameFieldCount = 3;
function startAddPlayer() {
  var d = $('matchDate').value, v = $('matchVenue').value;
  if (!d || !v) { alert('Bitte Datum und Spielort eingeben.'); return; }
  _pendingMatchday.date = d;
  _pendingMatchday.venue = v;
  _pendingMatchday.address = $('matchAddress').value;
  $('gameInputArea').style.display = 'block';
  _gameFieldCount = 3;
  $('gameScoresRow').innerHTML = '';
  for (var i = 0; i < 3; i++) {
    $('gameScoresRow').innerHTML += '<input class="game-input" type="number" placeholder="Spiel ' + (i + 1) + '" min="0" max="300">';
  }
  var fn = $('playerFirst').value, ln = $('playerLast').value;
  $('gamePlayerLabel').textContent = fn && ln ? 'Spiele für ' + fn + ' ' + ln : 'Spiele';
}
function addGameField() {
  _gameFieldCount++;
  $('gameScoresRow').innerHTML += '<input class="game-input" type="number" placeholder="Spiel ' + _gameFieldCount + '" min="0" max="300">';
}
function submitEntry() {
  var fn = $('playerFirst').value.trim(), ln = $('playerLast').value.trim(), liga = $('playerLiga').value;
  if (!fn || !ln) { alert('Bitte Vor- und Nachname eingeben.'); return; }
  var inputs = $('gameScoresRow').querySelectorAll('input');
  var scores = [];
  inputs.forEach(function(inp) { var v = parseInt(inp.value); if (!isNaN(v) && v >= 0) scores.push(v); });
  if (!scores.length) { alert('Mindestens ein Spiel eingeben.'); return; }
  var total = scores.reduce(function(a, b) { return a + b; }, 0);
  var avg = +(total / scores.length).toFixed(1);
  _pendingMatchday.entries.push({ firstName: fn, lastName: ln, liga: liga, scores: scores, total: total, avg: avg, hc: 0, shoes: 3.5 });
  $('playerFirst').value = '';
  $('playerLast').value = '';
  $('playerLiga').value = 'herren';
  $('gameInputArea').style.display = 'none';
  renderMatchdayPreview();
}

// ── Render pending matchday table ──
function renderMatchdayPreview() {
  var card = $('currentMatchdayCard');
  if (!_pendingMatchday.entries.length) { card.style.display = 'none'; return; }
  card.style.display = '';
  var tbody = $('matchdayBody');
  var html = '';
  _pendingMatchday.entries.forEach(function(e, i) {
    html += '<tr>';
    html += '<td>' + (i + 1) + '</td>';
    html += '<td>' + e.firstName + ' ' + e.lastName + '</td>';
    html += '<td>' + e.liga + '</td>';
    html += '<td>' + e.scores.join(', ') + '</td>';
    html += '<td>' + e.total + '</td>';
    html += '<td>' + e.avg + '</td>';
    html += '<td><input type="number" value="' + e.hc + '" style="width:50px" onchange="_pendingMatchday.entries[' + i + '].hc=+this.value;renderMatchdayPreview()"></td>';
    html += '<td><input type="number" step="0.5" value="' + e.shoes + '" style="width:55px" onchange="_pendingMatchday.entries[' + i + '].shoes=+this.value;renderMatchdayPreview()"></td>';
    html += '<td><button class="btn-delete" onclick="_pendingMatchday.entries.splice(' + i + ',1);renderMatchdayPreview()">✕</button></td>';
    html += '</tr>';
  });
  tbody.innerHTML = html;
  var totals = _pendingMatchday.entries.reduce(function(a, e) { return { pins: a.pins + e.total, shoes: a.shoes + e.shoes, hc: a.hc + e.hc }; }, { pins: 0, shoes: 0, hc: 0 });
  $('matchdayTotals').innerHTML = '<span>🎳 ' + totals.pins + ' Pins</span><span>👟 ' + totals.shoes.toFixed(2) + ' €</span><span>HC: ' + totals.hc + '</span>';
  $('btnCalculate').style.display = _pendingMatchday.entries.length >= 1 ? '' : 'none';
}

// ── Calculate & save matchday ──
function calculateMatchday() {
  if (!_pendingMatchday.entries.length) return;
  var byLiga = {};
  _pendingMatchday.entries.forEach(function(e) {
    if (!byLiga[e.liga]) byLiga[e.liga] = [];
    byLiga[e.liga].push({
      date: _pendingMatchday.date, venue: _pendingMatchday.venue, address: _pendingMatchday.address,
      firstName: e.firstName, lastName: e.lastName,
      scores: e.scores, total: e.total, avg: e.avg, hc: e.hc, shoes: e.shoes
    });
  });
  for (var liga in byLiga) {
    var existing = loadGames(liga);
    saveGames(liga, existing.concat(byLiga[liga]));
  }
  var sorted = _pendingMatchday.entries.slice().sort(function(a, b) { return b.avg - a.avg; });
  var winner = sorted[0];
  var resCard = $('matchdayResultCard');
  resCard.style.display = '';
  var icons = ['🥇', '🥈', '🥉'];
  var resHTML = sorted.map(function(e, i) {
    var icon = icons[i] || '#' + (i + 1);
    return '<div class="result-trophy"><span class="result-trophy-icon">' + icon + '</span><span>' + e.firstName + ' ' + e.lastName + ' – ⌀ ' + e.avg + ' (' + e.total + ' Pins, ' + e.liga + ')</span></div>';
  }).join('');
  $('matchdayResult').innerHTML = '<p class="matchday-result-date">' + weekday(_pendingMatchday.date) + ', ' + fmtDE(_pendingMatchday.date) + ' – ' + _pendingMatchday.venue + '</p>' + resHTML;

  _pendingMatchday = { date: '', venue: '', address: '', entries: [] };
  $('currentMatchdayCard').style.display = 'none';
  $('matchDate').value = '';
  $('matchVenue').value = '';
  $('matchAddress').value = '';
  updateAll();
}

// ── Saved Players ──
function addSavedPlayer() {
  var fn = $('newPlayerFirst').value.trim(), ln = $('newPlayerLast').value.trim(), liga = $('newPlayerLiga').value;
  if (!fn || !ln) return;
  var sp = loadSavedPlayers();
  sp.push({ first: fn, last: ln, liga: liga });
  saveSavedPlayers(sp);
  $('newPlayerFirst').value = '';
  $('newPlayerLast').value = '';
  renderSavedPlayersList();
}
function renderSavedPlayersList() {
  var sp = loadSavedPlayers();
  if (!sp.length) {
    $('savedPlayersList').innerHTML = '<p style="color:#9ca3af;font-size:0.8rem;text-align:center;padding:1rem">Keine Spieler gespeichert</p>';
    return;
  }
  var html = '';
  sp.forEach(function(p, i) {
    html += '<div class="saved-item">';
    html += '<div class="saved-item-info"><span class="saved-item-name">' + p.first + ' ' + p.last + '</span></div>';
    html += '<div class="saved-item-actions">';
    html += '<select class="edit-player-liga" onchange="updatePlayerLiga(' + i + ',this.value)">';
    html += '<option value="herren"' + ((p.liga || 'herren') === 'herren' ? ' selected' : '') + '>Herren</option>';
    html += '<option value="frauen"' + ((p.liga || 'herren') === 'frauen' ? ' selected' : '') + '>Frauen</option>';
    html += '<option value="rentner"' + ((p.liga || 'herren') === 'rentner' ? ' selected' : '') + '>Rentner</option>';
    html += '</select>';
    html += '<button class="btn-delete" onclick="deleteSavedPlayer(' + i + ')">✕</button>';
    html += '</div></div>';
  });
  $('savedPlayersList').innerHTML = html;
}
function deleteSavedPlayer(i) { var sp = loadSavedPlayers(); sp.splice(i, 1); saveSavedPlayers(sp); renderSavedPlayersList(); }
function updatePlayerLiga(i, liga) { var sp = loadSavedPlayers(); sp[i].liga = liga; saveSavedPlayers(sp); }

// ── Saved Venues ──
function addSavedVenue() {
  var n = $('newVenueName').value.trim(), a = $('newVenueAddr').value.trim();
  if (!n) return;
  var sv = loadSavedVenues();
  sv.push({ name: n, address: a });
  saveSavedVenues(sv);
  $('newVenueName').value = '';
  $('newVenueAddr').value = '';
  renderSavedVenuesList();
}
function renderSavedVenuesList() {
  var sv = loadSavedVenues();
  if (!sv.length) {
    $('savedVenuesList').innerHTML = '<p style="color:#9ca3af;font-size:0.8rem;text-align:center;padding:1rem">Keine Spielorte gespeichert</p>';
    return;
  }
  $('savedVenuesList').innerHTML = sv.map(function(v, i) {
    return '<div class="saved-item"><div class="saved-item-info"><span class="saved-item-name">' + v.name + '</span><span class="saved-item-meta">' + v.address + '</span></div><button class="btn-delete" onclick="deleteSavedVenue(' + i + ')">✕</button></div>';
  }).join('');
}
function deleteSavedVenue(i) { var sv = loadSavedVenues(); sv.splice(i, 1); saveSavedVenues(sv); renderSavedVenuesList(); }

// ── Scheduled Dates ──
function addScheduledDate() {
  var d = $('schedDate').value, v = $('schedVenue').value.trim();
  if (!d) return;
  var sd = loadScheduledDates();
  sd.push({ date: d, venue: v });
  sd.sort(function(a, b) { return a.date.localeCompare(b.date); });
  saveScheduledDates(sd);
  $('schedDate').value = '';
  $('schedVenue').value = '';
  renderScheduledDates();
}
function renderScheduledDates() {
  var sd = loadScheduledDates();
  var today = fmt(new Date());
  if (!sd.length) {
    $('scheduledDatesList').innerHTML = '<p style="color:#9ca3af;font-size:0.8rem;text-align:center;padding:1rem">Keine Termine geplant</p>';
    return;
  }
  $('scheduledDatesList').innerHTML = sd.map(function(s, i) {
    var past = s.date < today;
    return '<div class="saved-item" style="' + (past ? 'opacity:0.5' : '') + '"><div class="saved-item-info"><span class="saved-item-name">' + weekday(s.date) + ', ' + fmtDE(s.date) + '</span><span class="saved-item-meta">' + (s.venue || '–') + '</span></div><button class="btn-delete" onclick="deleteScheduledDate(' + i + ')">✕</button></div>';
  }).join('');
}
function deleteScheduledDate(i) { var sd = loadScheduledDates(); sd.splice(i, 1); saveScheduledDates(sd); renderScheduledDates(); }

// ── Payments ──
function renderPayments() {
  var allGames = loadAllGames();
  var players = {};
  allGames.forEach(function(g) { var k = g.firstName + ' ' + g.lastName; if (!players[k]) players[k] = 0; players[k] += g.shoes || 0; });
  var pay = loadPayments();
  var keys = Object.keys(players).sort();
  $('paymentBody').innerHTML = keys.length ? keys.map(function(k) {
    var p = pay[k] || { amount: 0, paid: false };
    return '<tr><td>' + k + '</td><td>' + players[k].toFixed(2) + ' €</td><td><span style="color:' + (p.paid ? '#059669' : '#ef4444') + ';font-weight:700">' + (p.paid ? '✅ Bezahlt' : '❌ Offen') + '</span></td><td><button class="chip-btn btn-sm" onclick="openPaymentModal(\'' + k.replace(/'/g, "\\'") + '\')">💰</button></td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="4">Keine Daten</td></tr>';
}
function openPaymentModal(name) {
  $('paymentModalPlayer').textContent = name;
  $('paymentAmount').value = '';
  $('paymentModal').classList.add('open');
  $('paymentModal').dataset.player = name;
}
function closePaymentModal() { $('paymentModal').classList.remove('open'); }
function savePayment() {
  var name = $('paymentModal').dataset.player;
  var amt = parseFloat($('paymentAmount').value);
  if (isNaN(amt)) { alert('Bitte Betrag eingeben.'); return; }
  var pay = loadPayments();
  pay[name] = { amount: amt, paid: true };
  savePayments(pay);
  closePaymentModal();
  renderPayments();
}

// ── Erstattung ──
function renderErstattung() {
  var allGames = loadAllGames();
  var players = {};
  allGames.forEach(function(g) {
    var k = g.firstName + ' ' + g.lastName;
    if (!players[k]) players[k] = { games: 0, shoes: 0 };
    players[k].games++;
    players[k].shoes += g.shoes || 0;
  });
  var totalErstattung = 0;
  var keys = Object.keys(players).sort();
  $('erstattungBody').innerHTML = keys.length ? keys.map(function(k) {
    var p = players[k];
    totalErstattung += p.shoes;
    return '<tr><td>' + k + '</td><td>' + p.games + '</td><td>' + p.shoes.toFixed(2) + ' €</td><td>' + p.shoes.toFixed(2) + ' €</td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="4">Keine Daten</td></tr>';
  $('erstattungTotal').innerHTML = '<strong>Gesamt Erstattung: ' + totalErstattung.toFixed(2) + ' €</strong>';
}

// ── Past Matchdays (Spieltage page) ──
function updatePastMatchdays() {
  var allGames = loadAllGames();
  var byDate = {};
  allGames.forEach(function(g) {
    if (!byDate[g.date]) byDate[g.date] = [];
    byDate[g.date].push(g);
  });
  var dates = Object.keys(byDate).sort().reverse();
  var months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  if (!dates.length) {
    $('pastMatchdays').innerHTML = '<p style="color:#9ca3af;text-align:center;padding:1rem">Keine vergangenen Spieltage</p>';
    return;
  }
  $('pastMatchdays').innerHTML = dates.map(function(d) {
    var games = byDate[d];
    var venue = games[0].venue || '–';
    var totalPins = games.reduce(function(a, g) { return a + g.total; }, 0);
    var avgAll = games.length ? (totalPins / games.length).toFixed(0) : 0;
    var parts = d.split('-');
    var dy = parts[2], m = parts[1];
    var sorted = games.slice().sort(function(a, b) { return b.avg - a.avg; });
    var rows = sorted.map(function(g, i) {
      return '<tr' + (i === 0 ? ' class="rank-top"' : '') + '><td>' + (i + 1) + '</td><td>' + g.firstName + ' ' + g.lastName + '</td><td>' + g.liga + '</td><td>' + (g.scores || []).join(', ') + '</td><td>' + g.total + '</td><td>' + g.avg + '</td></tr>';
    }).join('');
    return '<div class="matchday-card" id="mc-' + d + '">' +
      '<div class="matchday-header" onclick="toggleMatchday(\'' + d + '\')">' +
      '<div class="matchday-info"><div class="matchday-date-badge"><span class="md-day">' + parseInt(dy) + '</span><span class="md-month">' + months[parseInt(m) - 1] + '</span></div>' +
      '<div class="matchday-meta"><div class="md-location">' + venue + '</div><div class="md-stats">' + games.length + ' Spieler · ⌀ ' + avgAll + ' · ' + totalPins + ' Pins</div></div></div>' +
      '<div class="matchday-actions"><button class="chip-btn btn-sm" onclick="event.stopPropagation();openEditModal(\'' + d + '\')">✏️</button><span class="matchday-toggle">▼</span></div></div>' +
      '<div class="matchday-body"><table><thead><tr><th>#</th><th>Name</th><th>Liga</th><th>Spiele</th><th>Gesamt</th><th>⌀</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }).join('');
}
function toggleMatchday(d) { $('mc-' + d).classList.toggle('expanded'); }

// ── All Entries Table ──
function renderAllEntries() {
  var allGames = loadAllGames();
  allGames.sort(function(a, b) { return b.date.localeCompare(a.date); });
  $('allEntriesBody').innerHTML = allGames.length ? allGames.map(function(g) {
    return '<tr><td>' + fmtDE(g.date) + '</td><td>' + g.firstName + ' ' + g.lastName + '</td><td>' + g.liga + '</td><td>' + (g.scores || []).join(', ') + '</td><td>' + g.total + '</td><td>' + g.avg + '</td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="6">Keine Einträge</td></tr>';
}

// ── Edit Modal ──
var _editDate = '';
function openEditModal(date) {
  _editDate = date;
  $('editModalTitle').textContent = 'Spieltag ' + fmtDE(date) + ' bearbeiten';
  var allGames = loadAllGames().filter(function(g) { return g.date === date; });
  if (!allGames.length) {
    $('editModalBody').innerHTML = '<p style="text-align:center;color:#9ca3af;padding:1rem">Keine Einträge</p>';
  } else {
    $('editModalBody').innerHTML = allGames.map(function(g) {
      return '<div class="edit-row" data-liga="' + g.liga + '" data-fn="' + g.firstName + '" data-ln="' + g.lastName + '">' +
        '<span class="edit-name">' + g.firstName + ' ' + g.lastName + '</span>' +
        '<select class="edit-player-liga" data-field="liga">' +
        '<option value="herren"' + (g.liga === 'herren' ? ' selected' : '') + '>Herren</option>' +
        '<option value="frauen"' + (g.liga === 'frauen' ? ' selected' : '') + '>Frauen</option>' +
        '<option value="rentner"' + (g.liga === 'rentner' ? ' selected' : '') + '>Rentner</option>' +
        '</select>' +
        '<input data-field="total" type="number" value="' + g.total + '">' +
        '<input data-field="hc" type="number" value="' + (g.hc || 0) + '">' +
        '<input data-field="shoes" type="number" step="0.5" value="' + (g.shoes || 0) + '">' +
        '<button class="btn-delete" onclick="deleteFromEdit(\'' + date + '\',\'' + g.liga + '\',\'' + g.firstName + '\',\'' + g.lastName + '\')">✕</button>' +
        '</div>';
    }).join('');
  }
  $('editModal').classList.add('open');
}
function closeEditModal() { $('editModal').classList.remove('open'); }

function deleteFromEdit(date, liga, fn, ln) {
  var games = loadGames(liga);
  var idx = -1;
  for (var i = 0; i < games.length; i++) {
    if (games[i].date === date && games[i].firstName === fn && games[i].lastName === ln) { idx = i; break; }
  }
  if (idx >= 0) { games.splice(idx, 1); saveGames(liga, games); }
  openEditModal(date);
  updateAll();
}

function saveEditedMatchday() {
  var rows = $('editModalBody').querySelectorAll('.edit-row');
  rows.forEach(function(row) {
    var origLiga = row.dataset.liga;
    var fn = row.dataset.fn;
    var ln = row.dataset.ln;
    var newLiga = row.querySelector('[data-field="liga"]').value;
    var total = parseInt(row.querySelector('[data-field="total"]').value) || 0;
    var hc = parseInt(row.querySelector('[data-field="hc"]').value) || 0;
    var shoes = parseFloat(row.querySelector('[data-field="shoes"]').value) || 0;

    var origGames = loadGames(origLiga);
    var idx = -1;
    for (var i = 0; i < origGames.length; i++) {
      if (origGames[i].date === _editDate && origGames[i].firstName === fn && origGames[i].lastName === ln) { idx = i; break; }
    }
    var entry = null;
    if (idx >= 0) {
      entry = origGames.splice(idx, 1)[0];
      saveGames(origLiga, origGames);
    }
    if (entry) {
      entry.total = total;
      entry.avg = entry.scores && entry.scores.length ? +(total / entry.scores.length).toFixed(1) : total;
      entry.hc = hc;
      entry.shoes = shoes;
      var targetGames = origLiga === newLiga ? origGames : loadGames(newLiga);
      targetGames.push(entry);
      saveGames(newLiga, targetGames);
    }
  });
  closeEditModal();
  updateAll();
}

// ── Saison Stats ──
function updateSaisonStats() {
  var allGames = loadAllGames();
  var year = new Date().getFullYear();
  var saison = allGames.filter(function(g) { return g.date.startsWith(year); });
  var totalGames = saison.length;
  var totalPins = saison.reduce(function(a, g) { return a + g.total; }, 0);
  var avgAll = totalGames ? (totalPins / totalGames).toFixed(0) : 0;
  var best = saison.length ? Math.max.apply(null, saison.map(function(g) { return g.total; })) : 0;
  var uniqueSet = {};
  saison.forEach(function(g) { uniqueSet[g.firstName + ' ' + g.lastName] = true; });
  var uniquePlayers = Object.keys(uniqueSet).length;
  var dateSet = {};
  saison.forEach(function(g) { dateSet[g.date] = true; });
  var matchdays = Object.keys(dateSet).length;

  $('saisonHeroValue').textContent = totalGames + ' Spiele · ⌀ ' + avgAll + ' · ' + totalPins + ' Pins';

  var statData = [
    ['🎳', totalGames, 'Spiele', 'c1'], ['📊', avgAll, 'Schnitt', 'c2'], ['🏆', best, 'Best', 'c3'],
    ['📌', totalPins, 'Pins', 'c4'], ['👥', uniquePlayers, 'Spieler', 'c5'], ['📅', matchdays, 'Spieltage', 'c6']
  ];
  $('saisonStatsGrid').innerHTML = statData.map(function(s) {
    return '<div class="stat-card ' + s[3] + '"><div class="stat-num">' + s[1] + '</div><div class="stat-lbl">' + s[0] + ' ' + s[2] + '</div></div>';
  }).join('');

  // Top 10 chart
  var playerStats = {};
  saison.forEach(function(g) {
    var k = g.firstName + ' ' + g.lastName;
    if (!playerStats[k]) playerStats[k] = { total: 0, games: 0 };
    playerStats[k].total += g.total;
    playerStats[k].games++;
  });
  var top10 = Object.keys(playerStats).map(function(name) {
    var s = playerStats[name];
    return { name: name, avg: +(s.total / s.games).toFixed(1) };
  }).sort(function(a, b) { return b.avg - a.avg; }).slice(0, 10);

  var maxAvg = top10.length ? top10[0].avg : 1;
  var colors = ['#4f46e5', '#7c3aed', '#a855f7', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'];
  $('saisonChart').innerHTML = top10.length ? top10.map(function(p, i) {
    return '<div class="bar-wrapper"><span class="bar-label">' + p.name + '</span><div class="bar-track"><div class="bar" style="width:' + (p.avg / maxAvg * 100).toFixed(1) + '%;background:' + colors[i % colors.length] + '">⌀ ' + p.avg + '</div></div></div>';
  }).join('') : '<p style="color:#9ca3af;text-align:center">Keine Daten</p>';

  // Wanderpokal
  var byDate = {};
  saison.forEach(function(g) { if (!byDate[g.date]) byDate[g.date] = []; byDate[g.date].push(g); });
  var dateWinners = {};
  Object.keys(byDate).forEach(function(d) {
    var sorted = byDate[d].slice().sort(function(a, b) { return b.avg - a.avg; });
    if (sorted.length) { var w = sorted[0]; var k = w.firstName + ' ' + w.lastName; dateWinners[k] = (dateWinners[k] || 0) + 1; }
  });
  var wanderSorted = Object.keys(dateWinners).map(function(k) { return [k, dateWinners[k]]; }).sort(function(a, b) { return b[1] - a[1]; });
  var wIcons = ['🥇', '🥈', '🥉'];
  $('wanderRanking').innerHTML = wanderSorted.length ? wanderSorted.map(function(w, i) {
    return '<tr' + (i === 0 ? ' class="rank-top"' : '') + '><td>' + (wIcons[i] || (i + 1)) + '</td><td>' + w[0] + '</td><td>' + w[1] + '×</td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="3">Keine Daten</td></tr>';

  // Gruppen Ranking
  var gruppeSorted = Object.keys(playerStats).map(function(name) {
    var s = playerStats[name];
    return { name: name, avg: +(s.total / s.games).toFixed(1), games: s.games };
  }).sort(function(a, b) { return b.avg - a.avg; });
  $('gruppeRanking').innerHTML = gruppeSorted.length ? gruppeSorted.map(function(p, i) {
    return '<tr' + (i === 0 ? ' class="rank-top"' : '') + '><td>' + (wIcons[i] || (i + 1)) + '</td><td>' + p.name + '</td><td>' + p.avg + '</td><td>' + p.games + '</td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="4">Keine Daten</td></tr>';

  // Awards
  if (saison.length) {
    var bestGame = saison.reduce(function(a, b) { return a.total > b.total ? a : b; });
    var mostGamesArr = Object.keys(playerStats).map(function(k) { return [k, playerStats[k]]; }).sort(function(a, b) { return b[1].games - a[1].games; });
    var mostGames = mostGamesArr[0];
    $('saisonAwards').style.display = '';
    $('saisonAwardsContent').innerHTML =
      '<div class="result-trophy"><span class="result-trophy-icon">🎯</span><span>Bestes Spiel: ' + bestGame.firstName + ' ' + bestGame.lastName + ' – ' + bestGame.total + ' Pins (' + fmtDE(bestGame.date) + ')</span></div>' +
      (mostGames ? '<div class="result-trophy"><span class="result-trophy-icon">🏋️</span><span>Meiste Spiele: ' + mostGames[0] + ' – ' + mostGames[1].games + ' Spiele</span></div>' : '');
  } else {
    $('saisonAwards').style.display = 'none';
  }
}

// ── Allzeit Stats (Spieler page) ──
function updateAllzeitStats() {
  var allGames = loadAllGames();
  var totalGames = allGames.length;
  var totalPins = allGames.reduce(function(a, g) { return a + g.total; }, 0);
  var avgAll = totalGames ? (totalPins / totalGames).toFixed(0) : 0;
  var best = allGames.length ? Math.max.apply(null, allGames.map(function(g) { return g.total; })) : 0;
  var uniqueSet = {};
  allGames.forEach(function(g) { uniqueSet[g.firstName + ' ' + g.lastName] = true; });
  var uniquePlayers = Object.keys(uniqueSet).length;
  var dateSet = {};
  allGames.forEach(function(g) { dateSet[g.date] = true; });
  var matchdays = Object.keys(dateSet).length;

  $('allzeitHeroValue').textContent = totalGames + ' Spiele · ⌀ ' + avgAll + ' · ' + totalPins + ' Pins';

  var statData = [
    ['🎳', totalGames, 'Spiele', 'c1'], ['📊', avgAll, 'Schnitt', 'c2'], ['🏆', best, 'Best', 'c3'],
    ['📌', totalPins, 'Pins', 'c4'], ['👥', uniquePlayers, 'Spieler', 'c5'], ['📅', matchdays, 'Spieltage', 'c6']
  ];
  $('allzeitStatsGrid').innerHTML = statData.map(function(s) {
    return '<div class="stat-card ' + s[3] + '"><div class="stat-num">' + s[1] + '</div><div class="stat-lbl">' + s[0] + ' ' + s[2] + '</div></div>';
  }).join('');

  // Player cards & ranking
  var playerStats = {};
  allGames.forEach(function(g) {
    var k = g.firstName + ' ' + g.lastName;
    if (!playerStats[k]) playerStats[k] = { first: g.firstName, last: g.lastName, total: 0, games: 0, best: 0, liga: g.liga };
    playerStats[k].total += g.total;
    playerStats[k].games++;
    if (g.total > playerStats[k].best) playerStats[k].best = g.total;
  });
  var sorted = Object.keys(playerStats).map(function(k) { return playerStats[k]; }).sort(function(a, b) { return (b.total / b.games) - (a.total / a.games); });

  var badges = ['badge-gold', 'badge-silver', 'badge-bronze'];
  var badgeLabels = ['🥇 1. Platz', '🥈 2. Platz', '🥉 3. Platz'];
  $('playerCards').innerHTML = sorted.length ? sorted.map(function(p, i) {
    var avg = (p.total / p.games).toFixed(1);
    return '<div class="player-card"><div class="player-avatar">' + p.first[0] + p.last[0] + '</div><h3>' + p.first + ' ' + p.last + '</h3><div class="player-stats">⌀ ' + avg + ' · ' + p.games + ' Spiele · Best: ' + p.best + '</div>' + (i < 3 ? '<span class="player-badge ' + badges[i] + '">' + badgeLabels[i] + '</span>' : '') + '</div>';
  }).join('') : '<p style="color:#9ca3af;text-align:center">Keine Spieler</p>';

  var rIcons = ['🥇', '🥈', '🥉'];
  $('allzeitRanking').innerHTML = sorted.length ? sorted.map(function(p, i) {
    var avg = (p.total / p.games).toFixed(1);
    return '<tr' + (i === 0 ? ' class="rank-top"' : '') + '><td>' + (rIcons[i] || (i + 1)) + '</td><td>' + p.first + ' ' + p.last + '</td><td>' + avg + '</td><td>' + p.games + '</td><td>' + p.total + '</td><td>' + p.best + '</td></tr>';
  }).join('') : '<tr class="empty-row"><td colspan="6">Keine Daten</td></tr>';

  // Top 10 chart
  var top10 = sorted.slice(0, 10);
  var maxA = top10.length ? top10[0].total / top10[0].games : 1;
  var colors = ['#4f46e5', '#7c3aed', '#a855f7', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'];
  $('allzeitChart').innerHTML = top10.length ? top10.map(function(p, i) {
    var avg = (p.total / p.games).toFixed(1);
    return '<div class="bar-wrapper"><span class="bar-label">' + p.first + ' ' + p.last + '</span><div class="bar-track"><div class="bar" style="width:' + (avg / maxA * 100).toFixed(1) + '%;background:' + colors[i] + '">⌀ ' + avg + '</div></div></div>';
  }).join('') : '<p style="color:#9ca3af;text-align:center">Keine Daten</p>';
}

// ── Calendar ──
var _calView = 'month';
var _calDate = new Date();
function setCalView(view, btn) {
  _calView = view;
  document.querySelectorAll('.cal-view-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  renderCalendar();
}
function calPrev() {
  if (_calView === 'month') _calDate.setMonth(_calDate.getMonth() - 1);
  else _calDate.setFullYear(_calDate.getFullYear() - 1);
  renderCalendar();
}
function calNext() {
  if (_calView === 'month') _calDate.setMonth(_calDate.getMonth() + 1);
  else _calDate.setFullYear(_calDate.getFullYear() + 1);
  renderCalendar();
}
function renderCalendar() {
  var schedArr = loadScheduledDates().map(function(s) { return s.date; });
  var sched = {};
  schedArr.forEach(function(d) { sched[d] = true; });
  var gameArr = loadAllGames().map(function(g) { return g.date; });
  var gameDates = {};
  gameArr.forEach(function(d) { gameDates[d] = true; });
  var today = fmt(new Date());

  if (_calView === 'year') {
    var y = _calDate.getFullYear();
    $('calTitle').textContent = y;
    var mNames = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
    var html = '<div class="cal-year-grid">';
    mNames.forEach(function(mName, i) {
      var prefix = y + '-' + String(i + 1).padStart(2, '0');
      var schedCount = schedArr.filter(function(d) { return d.startsWith(prefix); }).length;
      var gameCount = gameArr.filter(function(d) { return d.startsWith(prefix); }).length;
      html += '<div class="cal-month-card" onclick="_calDate.setMonth(' + i + ');setCalView(\'month\',document.querySelector(\'.cal-view-btn\'))">' + mName + '<span class="month-count">' + (schedCount ? schedCount + ' geplant ' : '') + (gameCount ? gameCount + ' gespielt' : '') + '</span></div>';
    });
    html += '</div>';
    $('calendarGrid').innerHTML = html;
    return;
  }

  var y2 = _calDate.getFullYear(), m2 = _calDate.getMonth();
  var monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  $('calTitle').textContent = monthNames[m2] + ' ' + y2;

  var firstDay = new Date(y2, m2, 1).getDay();
  var startDay = (firstDay + 6) % 7;
  var daysInMonth = new Date(y2, m2 + 1, 0).getDate();

  var html2 = '<div class="cal-grid">';
  ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach(function(dn) { html2 += '<div class="cal-header-cell">' + dn + '</div>'; });

  var prevDays = new Date(y2, m2, 0).getDate();
  for (var i = startDay - 1; i >= 0; i--) html2 += '<div class="cal-cell other-month">' + (prevDays - i) + '</div>';

  for (var d = 1; d <= daysInMonth; d++) {
    var ds = y2 + '-' + String(m2 + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    var cls = 'cal-cell';
    if (ds === today) cls += ' today';
    if (sched[ds]) cls += ' scheduled';
    if (gameDates[ds]) cls += ' has-games';
    html2 += '<div class="' + cls + '">' + d + '</div>';
  }

  var totalCells = startDay + daysInMonth;
  var remaining = (7 - totalCells % 7) % 7;
  for (var r = 1; r <= remaining; r++) html2 += '<div class="cal-cell other-month">' + r + '</div>';

  html2 += '</div>';
  $('calendarGrid').innerHTML = html2;
}

// ── Global Search ──
function globalSearchHandler(val) {
  var dd = $('searchDropdown');
  if (!val || val.length < 2) { dd.classList.remove('open'); return; }
  var q = val.toLowerCase();
  var results = [];
  loadSavedPlayers().forEach(function(p) {
    if ((p.first + ' ' + p.last).toLowerCase().indexOf(q) >= 0) {
      results.push({ label: '👤 ' + p.first + ' ' + p.last, sub: 'Liga: ' + (p.liga || 'herren'), action: "showPage('spieler',document.querySelectorAll('.nav-item')[3])" });
    }
  });
  loadSavedVenues().forEach(function(v) {
    if (v.name.toLowerCase().indexOf(q) >= 0 || (v.address || '').toLowerCase().indexOf(q) >= 0) {
      results.push({ label: '📍 ' + v.name, sub: v.address, action: "showPage('verwaltung',document.querySelectorAll('.nav-item')[1]);showSubPage('sub-spielorte',document.querySelectorAll('.sub-tab')[1])" });
    }
  });
  var allGames = loadAllGames();
  var matchedDates = {};
  allGames.forEach(function(g) {
    if ((g.firstName + ' ' + g.lastName).toLowerCase().indexOf(q) >= 0 || (g.venue || '').toLowerCase().indexOf(q) >= 0) {
      if (!matchedDates[g.date]) {
        matchedDates[g.date] = true;
        results.push({ label: '📅 ' + fmtDE(g.date), sub: g.venue, action: "showPage('spieltage',document.querySelectorAll('.nav-item')[4])" });
      }
    }
  });
  if (!results.length) { dd.classList.remove('open'); return; }
  dd.innerHTML = results.slice(0, 10).map(function(r) {
    return '<div class="search-item" onmousedown="' + r.action + '"><strong>' + r.label + '</strong><br><span style="font-size:0.7rem;color:#9ca3af">' + (r.sub || '') + '</span></div>';
  }).join('');
  dd.classList.add('open');
}

// ── Update All ──
function updateAll() {
  renderSavedPlayersList();
  renderSavedVenuesList();
  renderScheduledDates();
  renderPayments();
  renderErstattung();
  updateSaisonStats();
  updateAllzeitStats();
  updatePastMatchdays();
  renderAllEntries();
  renderCalendar();
}

// ── Init ──
initDemoData();
$('matchDate').value = fmt(new Date());
updateAll();
updateNextMatchday();
