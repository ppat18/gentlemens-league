// Gentlemen's League – rendert Startseite aus data/data.json
const $ = id => document.getElementById(id);
const av = m => m.avatar ? `assets/avatars/${m.avatar}.webp` : 'assets/avatars/unknown.svg';
const esc = s => String(s).replace(/�/g, '').trim().replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const names = list => list.map(x => x.m.nick).join(' & ');

// Alle mit dem Maximalwert (Gleichstand = mehrere Gewinner)
function leaders(list, fn, dir = 1) {
  const vals = list.map(x => ({ ...x, v: fn(x) })).filter(x => x.v !== null);
  if (!vals.length) return [];
  const best = dir > 0 ? Math.max(...vals.map(x => x.v)) : Math.min(...vals.map(x => x.v));
  return vals.filter(x => x.v === best);
}

// --- Archiv-Einstellungen ---
// Erste Saison, die im Archiv / in der Hall of Fame zählt
const FIRST_SEASON = '2016/17';
// Manuelle Korrekturen, falls die berechnete Tabelle nicht der echten entspricht,
// z. B. { '2021/22': { champion: 'kai', last: 'favo' } }  (Avatar-Namen)
const HISTORY_OVERRIDES = {};
// FPL-Spieler weltweit je Saison (Endstand, Quelle: allaboutfpl.com) – für "Top X %"
const SEASON_PLAYERS = {
  '2010/11': 2.35e6, '2011/12': 2.78e6, '2012/13': 2.61e6, '2013/14': 3.22e6, '2014/15': 3.5e6,
  '2015/16': 3.73e6, '2016/17': 4.5e6, '2017/18': 5.19e6, '2018/19': 6.32e6, '2019/20': 7.63e6,
  '2020/21': 8.15e6, '2021/22': 9.17e6, '2022/23': 11.45e6, '2023/24': 10.91e6, '2024/25': 11.5e6,
  '2025/26': 13.1e6,
};
// Weltrang als "Top X %" (nur wenn Rang bekannt)
function topPct(rank, season) {
  const total = SEASON_PLAYERS[season];
  if (!rank || !total) return '';
  const p = rank / total * 100;
  const s = p < 1 ? p.toLocaleString('de-AT', { maximumFractionDigits: 2 })
    : p < 10 ? p.toLocaleString('de-AT', { maximumFractionDigits: 1 }) : Math.round(p);
  return `Top ${s} %`;
}

// --- Reiter ---
// Unterseiten mit Adresse: #manager/<FPL-ID> (squad.js) und #spieler/<Spieler-ID> (spieler.js)
function showPage() {
  const [page, arg] = (location.hash || '#start').slice(1).split('/');
  const exists = document.getElementById('page-' + page) ? page : 'start';
  document.querySelectorAll('.page').forEach(p => p.hidden = p.id !== 'page-' + exists);
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.page === exists));
  window.scrollTo(0, 0);
  if (arg) document.dispatchEvent(new CustomEvent('route', { detail: { page: exists, arg: decodeURIComponent(arg) } }));
}
// zählt Seitenwechsel innerhalb der Seite – „Zurück“ nutzt dann den Browser-Verlauf
addEventListener('hashchange', () => { window.glNavDepth = (window.glNavDepth || 0) + 1; showPage(); });
showPage();

Promise.all([
  fetch('data/data.json', { cache: 'no-cache' }).then(r => r.json()),
  fetch('data/history.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { seasons: {} }).catch(() => ({ seasons: {} })),
  fetch('data/competitions.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
]).then(([d, hist, comp]) => { window.LEAGUE = d; render(d); renderComps(d, comp, hist); renderHistory(d, hist); renderCupWinners(d, hist); renderPreview(d, hist, comp); renderBingo(d); if (window.renderBowling) renderBowling(d); renderBirthday(d); if (window.renderCalendar) renderCalendar(); });

// --- Hall of Fame: Sieger von Cup & Champions League (frühere Saisonen aus history.json + laufende automatisch) ---
function renderCupWinners(d, hist) {
  const box = $('cupwins');
  if (!box) return;
  const cups = { ...(hist.cups || {}) }, cls = { ...(hist.cl || {}) };
  const live = window.COMP_WINNERS;
  if (live?.season) { if (live.cup) cups[live.season] = live.cup; if (live.cl) cls[live.season] = live.cl; }
  const seasons = [...new Set([...Object.keys(cups), ...Object.keys(cls)])].sort().reverse();
  if (!seasons.length) { box.closest('section').previousElementSibling?.remove(); box.closest('section').remove(); return; }
  const byAv = Object.fromEntries(d.managers.map(m => [m.avatar, m]));
  const cell = a => { const m = byAv[a]; return m ? `<div class="who"><img class="av" src="${av(m)}" alt=""><div>${esc(m.nick)}</div></div>` : (a ? esc(a) : '–'); };
  const short = s => s.replace(/^20(\d\d)\/(\d\d)$/, '$1/$2');
  box.innerHTML = seasons.map(s => `<tr><td class="rank" style="width:auto">${short(s)}</td><td>${cell(cups[s])}</td><td>${cell(cls[s])}</td></tr>`).join('');

  // Titelsammler: Pokale je Manager
  const count = {};
  for (const a of Object.values(cups)) (count[a] ||= { cup: 0, cl: 0 }).cup++;
  for (const a of Object.values(cls)) (count[a] ||= { cup: 0, cl: 0 }).cl++;
  $('cupcount').innerHTML = Object.entries(count).sort((a, b) => (b[1].cup + b[1].cl) - (a[1].cup + a[1].cl))
    .map(([a, c]) => `<span class="tr-pill">${byAv[a] ? `<img class="av" src="${av(byAv[a])}" alt="" style="width:20px;height:20px">` : ''}<small>${esc(byAv[a]?.nick || a)}: ${c.cup ? `🥊×${c.cup}` : ''}${c.cup && c.cl ? ' ' : ''}${c.cl ? `⭐×${c.cl}` : ''}</small></span>`).join('');
}

function render(d) {
  const GW = d.lastGW;
  const ms = [...d.managers].sort((a, b) => a.rank - b.rank);
  const gwOf = (m, gw = GW) => m.gws.find(g => g.gw === gw);
  const first = ms[0], last = ms[ms.length - 1];

  // Läuft gerade eine Gameweek? (letzter Kader noch nicht beendet) → Live-Punkte in der Tabelle
  const liveOf = m => { const s = (m.squads || [])[(m.squads || []).length - 1]; return s && !s.finished && s.points != null ? s : null; };
  const liveS = ms.map(liveOf).find(Boolean);
  const liveGW = liveS ? liveS.gw : null;
  // Alle Spiele der GW vorbei, FPL hat die Runde aber noch nicht abgeschlossen → kein LIVE mehr, „Endstand folgt“
  const gwOver = !!liveGW && d.current?.gw === liveGW && d.current.fixtures.length > 0 && d.current.fixtures.every(f => f.done);
  $('gw').innerHTML = liveGW ? (gwOver ? `<span class="hide-m">Gameweek</span><span class="show-m">GW</span> ${liveGW} · Endstand folgt` : `<span class="hide-m">Gameweek</span><span class="show-m">GW</span> ${liveGW} <span class="live-tag">LIVE</span>`) : `Gameweek ${GW}`;
  $('gw').classList.toggle('is-live', !!liveGW);
  // Laufen gerade wirklich Spiele? (Anstoß bis 2 h danach, noch nicht beendet) → GW-Punkte blinken rot
  const gamesLive = () => {
    const fx = d.current && d.current.gw === liveGW ? d.current.fixtures : [];
    const now = Date.now();
    return fx.some(x => { const ko = new Date(x.kickoff).getTime(); return !x.done && now >= ko && now <= ko + 120 * 60000; });
  };
  const markLive = () => document.body.classList.toggle('games-live', !!liveGW && gamesLive());
  markLive();
  clearInterval(window.__liveTimer); window.__liveTimer = setInterval(markLive, 60000);
  // Spalte mit den Punkten der letzten GW – immer sichtbar (auch am Handy); sobald die neue GW Live-Daten hat, zeigt sie diese
  $('gw-col').textContent = `GW ${liveGW || GW}`;
  $('gw-col').classList.toggle('live', !!liveGW);
  $('gw-title').textContent = `Gameweek ${GW} – Auszeichnungen`;
  $('updated').innerHTML = (liveGW ? (gwOver ? `<span class="show-m">GW ${liveGW} beendet – offizieller Endstand von FPL folgt · </span>` : `<span class="show-m"><span class="live-tag">LIVE</span> GW ${liveGW} läuft · </span>`) : '') + `Stand nach Gameweek ${GW}${d.provisionalGW === GW ? ' (vorläufig – FPL bestätigt noch)' : ''} · aktualisiert ${new Date(d.updated).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' })} Uhr (österr. Zeit)`;

  // --- Hero ---
  $('hero').innerHTML = `
    <div class="hcard leader">
      <div class="crown">👑</div><br>
      <img class="av" src="${av(first)}" alt="${esc(first.nick)}">
      <span class="tag">Gott der Liga</span>
      <div class="name">${esc(first.nick)}</div>
      <div class="pts">${esc(first.team)} · ${first.total} Punkte · ${first.total === ms[1].total ? `punktgleich mit ${esc(ms[1].nick)}` : `+${first.total - ms[1].total} Vorsprung`}</div>
    </div>
    <div class="hcard lantern stinker">
      <div class="lamp">💩</div><br>
      <img class="av" src="${av(last)}" alt="${esc(last.nick)}">
      <span class="tag">Stinker der Liga</span>
      <div class="name">${esc(last.nick)}</div>
      <div class="pts">${esc(last.team)} · ${last.total} Punkte · ${first.total - last.total} hinter Platz 1</div>
    </div>`;

  // --- Auszeichnungen der letzten GW ---
  const cur = ms.map(m => ({ m, g: gwOf(m) })).filter(x => x.g);
  const prevRank = m => gwOf(m, GW - 1)?.leagueRank;
  const allT = cur.flatMap(x => x.g.transfersIn.map(t => ({ m: x.m, t, diff: t.inPts - t.outPts })));
  const awards = [];
  const add = (t, list, d, bad) => list.length && awards.push({ t, list, d, bad });

  const win = leaders(cur, x => gwp(x.g));
  add('🥇 Rundensieger', win, `${win[0]?.v} Punkte`);
  const lose = leaders(cur, x => x.g.points ?? gwp(x.g), -1); // Stinker nach Nettopunkten inkl. Hits (Patrick 1.12.2026)
  add('💩 Stinker der Woche', lose, `nur ${lose[0]?.v} Punkte`, 1);
  const bench = leaders(cur, x => x.g.bench);
  add('🪑 Pechvogel', bench, `${bench[0]?.v} Punkte auf der Bank`, 1);

  const caps = new Set(cur.map(x => x.g.captain));
  if (caps.size > 1) {
    const cb = leaders(cur, x => x.g.captainPts);
    add('©️ Kapitäns-Genie', cb, `${[...new Set(cb.map(x => x.g.captain))].join(" / ")} (C) · ${cb[0].v} Punkte`);
    const cw = leaders(cur, x => x.g.captainPts, -1);
    add('🤦 Kapitäns-Flop', cw, `${[...new Set(cw.map(x => x.g.captain))].join(" / ")} (C) · ${cw[0].v} Punkte`, 1);
  }
  if (allT.length) {
    const flop = leaders(allT, x => x.diff, -1);
    if (flop[0].v < 0) add('💸 Transfer-Flop', flop,
      `${[...new Set(flop.map(x => `${x.t.out} raus (${x.t.outPts}) → ${x.t.in} rein (${x.t.inPts})`))].join(" · ")}`, 1);
    const hit = leaders(allT, x => x.diff);
    if (hit[0].v > 0) add('🎯 Transfer-Volltreffer', hit,
      `${[...new Set(hit.map(x => `${x.t.in} (${x.t.inPts}) statt ${x.t.out} (${x.t.outPts})`))].join(" · ")}`);
  }
  const cards = leaders(cur, x => x.g.red * 3 + x.g.yellow);
  if (cards[0]?.v > 0) add('🟥 Treter der Woche', cards,
    `${cards[0].g.red ? cards[0].g.red + '× Rot, ' : ''}${cards[0].g.yellow}× Gelb`, 1);
  const hits = leaders(cur, x => x.g.hits);
  if (hits[0]?.v > 0) add('🔪 Hit-König', hits, `−${hits[0].v} Punkte für Zusatztransfers`, 1);
  // Hätte er nur nichts getan: Vorwochen-Elf hätte mehr geholt
  const lazy = leaders(cur, x => x.g.lazyPts != null ? x.g.lazyPts - x.g.points : null);
  if (lazy[0]?.v > 0) add('🛋️ Hätte er nur nichts getan', lazy, `Ohne seine Transfers ${lazy[0].g.lazyPts} statt ${lazy[0].g.points} Punkte (−${lazy[0].v})`, 1);
  const climb = leaders(cur, x => prevRank(x.m) ? prevRank(x.m) - x.g.leagueRank : null);
  if (climb[0]?.v > 0) add('🚀 Aufsteiger', climb, `+${climb[0].v} Plätze in der Tabelle`);
  const fall = leaders(cur, x => prevRank(x.m) ? prevRank(x.m) - x.g.leagueRank : null, -1);
  if (fall[0]?.v < 0) add('📉 Absteiger', fall, `${fall[0].v} Plätze in der Tabelle`, 1);
  // Form der letzten 3 Runden
  const formGWs = [GW - 2, GW - 1, GW].filter(g => g >= 1);
  const form = cur.map(x => ({ ...x, f: formGWs.reduce((a, g) => a + (gwp(gwOf(x.m, g) || {}) || 0), 0) }));
  const hot = leaders(form, x => x.f);
  add('🔥 In Topform', hot, `${hot[0]?.v} Punkte in den letzten ${formGWs.length} Runden`);
  const cold = leaders(form, x => x.f, -1);
  add('🥶 Formtief', cold, `nur ${cold[0]?.v} Punkte in den letzten ${formGWs.length} Runden`, 1);
  const chips = cur.filter(x => x.g.chip);
  const chipName = { wildcard: 'Wildcard', freehit: 'Free Hit', bboost: 'Bench Boost', '3xc': 'Triple Captain' };
  chips.forEach(x => add('🃏 Chip gespielt', [x], `${chipName[x.g.chip] || x.g.chip} · ${gwp(x.g)} Punkte`));

  $('awards').innerHTML = awards.map(a => {
    const m = a.list[0].m;
    const more = a.list.length > 1 ? ` <small>+${a.list.length - 1}</small>` : '';
    return `<div class="award ${a.bad ? 'bad' : ''}">
      <img class="av" src="${av(m)}" alt="${esc(m.nick)}">
      <div><div class="t">${a.t}</div><div class="n">${esc(names(a.list))}</div><div class="d">${esc(a.d)}</div></div>
    </div>`;
  }).join('');

  // GW-Spalte wie bei FPL: Punkte vor Abzug der Hits, darunter klein der Abzug (z. B. 58 / −4)
  // Laufende GW: Spielstatus je Verein (spielt gerade / noch nicht gespielt) für die Startelf jedes Managers
  const curFx = liveGW && d.current && d.current.gw === liveGW ? d.current.fixtures : [];
  const teamState = code => {
    const own = curFx.filter(f => f.h === code || f.a === code);
    if (!own.length) return null;
    const now = Date.now();
    if (own.some(f => !f.done && now >= new Date(f.kickoff).getTime())) return 'playing';
    return own.some(f => !f.done) && !own.some(f => f.done) ? 'todo' : null;
  };
  const xiState = m => {
    const l = liveOf(m), out = { playing: 0, todo: 0 };
    if (!l || !curFx.length) return out;
    for (const p of l.picks) if (p[2] > 0) { const st = teamState(d.players[p[0]]?.[3]); if (st) out[st]++; }
    return out;
  };
  const gwCell = m => {
    const l = liveGW ? liveOf(m) : null, g = liveGW ? null : gwOf(m);
    const gross = l ? l.points : g?.gross, hits = (l || g)?.hits || 0;
    if (gross == null) return '–';
    const todo = l ? xiState(m).todo : 0;
    const sub = [hits ? `<span title="Minuspunkte durch Transfers">−${hits}</span>` : '', todo ? `<span class="todo" title="Spieler in der Startelf, die noch nicht gespielt haben">⏳${todo}</span>` : ''].filter(Boolean).join(' ');
    return sub ? `${gross}<small class="hit">${sub}</small>` : `${gross}`;
  };

  // --- Tabelle ---
  $('rows').innerHTML = ms.map(m => {
    const r = m.rank, diff = (m.lastRank || r) - r;
    const mv = diff > 0 ? `<span class="mv up">▲${diff}</span>` : diff < 0 ? `<span class="mv down">▼${-diff}</span>` : `<span class="mv same">–</span>`;
    const cls = r === 1 ? 'first' : r === ms.length ? 'last' : '';
    return `<tr class="${cls}">
      <td class="rank">${r}${mv}</td>
      <td><div class="who"><img class="av" src="${av(m)}" alt=""><div>${esc(m.nick)}${r === 1 ? ' 👑' : ''}${r === ms.length ? ' 💩' : ''}<small>${esc(m.team)}</small></div></div></td>
      <td class="num gwp ${liveGW ? 'live' : ''} ${liveGW && xiState(m).playing ? 'playing' : ''}">${gwCell(m)}</td>
      <td class="num total">${m.total}${first.total > m.total ? `<small class="gap" title="Rückstand auf Platz 1">−${first.total - m.total}</small>` : ''}</td>
    </tr>`;
  }).join('');

  // --- Spieltags-Bericht, Glück-o-Meter, Teamwert (extras.js) ---
  renderReport(ms, GW);
  renderRankChart(ms);
  renderLuck(ms);
  renderValue(ms, GW);
  renderChips(ms);

  // --- Saison-Auszeichnungen ---
  renderSeasonAwards(ms, GW);

  // --- Nächste Gameweek ---
  renderCaptains(d, ms, gwOver ? null : liveGW);
  renderTransfers(d, ms, gwOver ? null : liveGW, teamState);
  if (typeof renderDeadlineDay === "function") renderDeadlineDay(d, ms, gwOver ? null : liveGW);
  renderNext(d.next);

  // --- Saison-Statistik ---
  const gws = [...new Set(ms.flatMap(m => m.gws.map(g => g.gw)))];
  const winsOf = {}, lastOf = {};
  for (const gw of gws) {
    const row = ms.map(m => ({ m, g: gwOf(m, gw) })).filter(x => x.g);
    leaders(row, x => gwp(x.g)).forEach(x => winsOf[x.m.id] = (winsOf[x.m.id] || 0) + 1);
    leaders(row, x => gwp(x.g), -1).forEach(x => lastOf[x.m.id] = (lastOf[x.m.id] || 0) + 1);
  }
  const sum = (m, k) => m.gws.reduce((a, g) => a + (g[k] || 0), 0);
  const rows = ms.map(m => ({
    m, cells: [
      winsOf[m.id] || 0, lastOf[m.id] || 0, Math.max(...m.gws.map(gwp)),
      sum(m, 'bench'), sum(m, 'captainPts'), sum(m, 'transfers'), sum(m, 'hits'),
      sum(m, 'yellow'), sum(m, 'red'), sum(m, 'goals'), sum(m, 'assists'), sum(m, 'cleanSheets'), sum(m, 'lateFor'), sum(m, 'lateAgainst'),
    ]
  }));
  // Bei welchen Spalten ist "hoch" gut (1) oder schlecht (-1)?
  const good = [1, -1, 1, -1, 1, 0, -1, -1, -1, 1, 1, 1, 1, -1];
  const colMax = good.map((_, i) => Math.max(...rows.map(r => r.cells[i])));
  // Sortieren per Tipp auf die Spaltenüberschrift: zuerst höchster Wert oben, nochmal tippen = umgekehrt,
  // "Manager" = zurück zur Tabellenreihenfolge
  const ths = [...$('stats').closest('table').querySelectorAll('thead th')];
  let sortCol = -1, sortDir = -1;
  ths.forEach((th, j) => {
    th.classList.add('sortable');
    th.onclick = () => {
      const i = j - 1;
      if (i < 0) sortCol = -1;
      else if (sortCol === i) sortDir = -sortDir;
      else { sortCol = i; sortDir = -1; }
      ths.forEach((t, k) => {
        t.classList.toggle('sorted', sortCol >= 0 && k - 1 === sortCol);
        t.classList.toggle('asc', sortCol >= 0 && k - 1 === sortCol && sortDir > 0);
      });
      drawStats();
    };
  });
  const drawStats = () => {
    const list = sortCol < 0 ? rows : [...rows].sort((x, y) => (x.cells[sortCol] - y.cells[sortCol]) * sortDir || rows.indexOf(x) - rows.indexOf(y));
    $('stats').innerHTML = list.map(r => `<tr>
    <td><div class="who"><img class="av" src="${av(r.m)}" alt=""><div>${esc(r.m.nick)}</div></div></td>
    ${r.cells.map((v, i) => {
      const hl = v > 0 && v === colMax[i] && good[i] ? (good[i] > 0 ? 'best' : 'worst') : '';
      return `<td class="num ${hl}">${i === 6 && v ? '−' + v : v}</td>`;
    }).join('')}
  </tr>`).join('');
  };
  drawStats();
}

// Kapitäne der laufenden Runde – nur sichtbar, solange die Gameweek läuft (Deadline bis Rundenende)
function renderCaptains(d, ms, liveGW) {
  const el = $('caps');
  if (!el) return;
  if (!liveGW) { el.hidden = true; el.innerHTML = ''; return; }
  const tz = { timeZone: 'Europe/Vienna' };
  const fx = d.current && d.current.gw === liveGW ? d.current.fixtures : [];
  const groups = {};
  for (const m of ms) {
    const s = (m.squads || []).find(x => x.gw === liveGW);
    const c = s && s.picks.find(p => p[3] === 1);
    if (!c) continue;
    const g = groups[c[0]] ||= { id: c[0], pts: c[4], min: c[5], who: [] };
    g.who.push({ m, tc: s.chip === '3xc', mult: c[2] > 1 ? c[2] : (s.chip === '3xc' ? 3 : 2) });
  }
  const status = code => {
    const now = Date.now();
    const own = fx.filter(f => f.h === code || f.a === code);
    if (!own.length) return { txt: fx.length ? 'keine Partie' : '', live: false };
    if (own.some(f => !f.done && now >= new Date(f.kickoff).getTime())) return { txt: '<span class="live-tag">LIVE</span>', live: true };
    const next = own.filter(f => !f.done && new Date(f.kickoff) > now).sort((x, y) => new Date(x.kickoff) - new Date(y.kickoff))[0];
    if (next) return { txt: 'Anstoß ' + new Date(next.kickoff).toLocaleString('de-AT', { ...tz, weekday: 'short', hour: '2-digit', minute: '2-digit' }), live: false };
    return { txt: 'fertig', live: false };
  };
  const list = Object.values(groups).sort((x, y) => y.who.length - x.who.length || y.pts - x.pts);
  const nm = id => (d.players[id] || ['?'])[0];
  const n = list.reduce((a, g) => a + g.who.length, 0);
  // frecher Überblick: Herde oder geteilte Liga, Einzelgänger, bester Kapitän bisher
  const sum = [];
  if (list.length === 1 && n > 1) sum.push(`🐑 Herdentrieb: <b>alle ${n} Manager</b> haben <b>${esc(nm(list[0].id))}</b> als Kapitän`);
  else if (list.length > 1 && list[0].who.length / n >= 0.6) sum.push(`🐑 <b>${list[0].who.length} von ${n}</b> laufen der Herde nach: <b>${esc(nm(list[0].id))}</b>`);
  else if (list.length > 2) sum.push(`🎲 Liga gespalten – <b>${list.length} verschiedene Kapitäne</b>`);
  const wolves = list.length > 1 ? list.filter(g => g.who.length === 1) : [];
  if (wolves.length) sum.push(`🦄 Einzelgänger: ${wolves.map(g => `<b>${esc(g.who[0].m.nick)}</b> (${esc(nm(g.id))})`).join(', ')}`);
  if (list.length > 1 && list.some(g => g.pts > 0)) {
    const best = [...list].sort((x, y) => y.pts - x.pts)[0];
    sum.push(`👑 Bester Riecher bisher: <b>${esc(nm(best.id))}</b> – ${best.pts} Punkte`);
  }
  if (list.some(g => g.who.some(x => x.tc))) sum.push(`3️⃣ Triple Captain: ${list.flatMap(g => g.who.filter(x => x.tc).map(x => `<b>${esc(x.m.nick)}</b>`)).join(', ')}`);
  el.innerHTML = `<h2>©️ Kapitäne der Gameweek ${liveGW}</h2>
    ${sum.length ? `<div class="caps-sum">${sum.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
    <div class="caps">${list.map(g => {
      const p = d.players[g.id] || ['?', 0, '', 0];
      const st = status(p[3]);
      return `<div class="cap ${st.live ? 'live' : ''}">
        <div class="cap-top">
          <img class="badge" src="assets/badges/${p[3]}.png" alt="" onerror="this.style.visibility='hidden'">
          <div class="cap-name"><a href="#spieler/${g.id}" title="Alle Infos zu ${esc(p[0])}"><b>${esc(p[0])}</b></a><small>${st.txt}</small>
            <div class="cap-x">${g.who.length} von ${n} Managern · als Kapitän ${g.pts * 2} Punkte${g.who.some(x => x.tc) ? ` · Triple Captain ${g.pts * 3}` : ''}</div></div>
          <div class="cap-pts">${g.pts}<small>Punkte live</small></div>
        </div>
        <div class="cap-who">${g.who.map(x => `<span><img class="av" src="${av(x.m)}" alt="">${esc(x.m.nick)}${x.tc ? ' <i class="tc" title="Triple Captain">3×</i>' : ''}<b class="cp" title="Kapitänspunkte">${g.pts * x.mult}</b></span>`).join('')}</div>
      </div>`;
    }).join('')}</div>
    <p class="foot">Große Zahl = Live-Punkte des Spielers; neben jedem Manager = was ihm der Kapitän bringt (×2, Triple Captain ×3). Spieler antippen für alle Infos. Der Block verschwindet, sobald die Gameweek abgeschlossen ist.</p>`;
  el.hidden = false;
}

// Transfers der laufenden Gameweek: erscheint mit dem Start der GW, verschwindet, wenn sie vorbei ist (wie die Kapitäne).
// Je Manager: raus ➜ rein mit Live-Punkten und Bilanz (Punkte der Neuen − Punkte der Verkauften − Hit).
// Bis 10 Manager ist alles aufgeklappt, in größeren Ligen tippt man einen Manager an.
function renderTransfers(d, ms, liveGW, teamState) {
  const el = $('trans');
  if (!el) return;
  if (!liveGW) { el.hidden = true; el.innerHTML = ''; return; }
  const p = id => d.players[id] || ['?', 0, '', 0];
  const CHIP = { wildcard: '♻️ Wildcard', freehit: '🎯 Free Hit' };
  const rows = ms.map(m => {
    const s = (m.squads || []).find(x => x.gw === liveGW);
    if (!s || !s.tr) return null;
    const delta = s.tr.reduce((a, t) => a + t[2] - t[3], 0);
    return { m, tr: s.tr, chip: CHIP[s.chip] || '', hits: s.hits || 0, bal: delta - (s.hits || 0) };
  }).filter(Boolean);
  if (!rows.length) { el.hidden = true; el.innerHTML = ''; return; }
  const moved = rows.filter(r => r.tr.length), still = rows.filter(r => !r.tr.length);
  // Spielstand eines Spielers: spielt gerade / noch nicht gespielt
  const state = (id, min) => {
    const st = teamState(p(id)[3]);
    return st === 'playing' ? ' <span class="tr-live" title="spielt gerade">●</span>'
      : st === 'todo' && !min ? ' <span class="tr-todo" title="hat noch nicht gespielt">⏳</span>' : '';
  };
  const pl = (id, pts, min, cls) => `<span class="tr-p ${cls}"><a href="#spieler/${id}">${esc(p(id)[0])}</a><b>${pts}</b>${state(id, min)}</span>`;
  const sgn = v => v > 0 ? '+' + v : v < 0 ? '−' + -v : '±0';
  // Überblick: Anzahl, Hits, meistgekauft/-verkauft, bester & schlechtester Transfer bisher
  const all = moved.flatMap(r => r.tr.map(t => ({ r, t, d: t[2] - t[3] })));
  const sum = [];
  const hitN = moved.filter(r => r.hits).length, hitPts = moved.reduce((a, r) => a + r.hits, 0);
  if (all.length) sum.push(`🔁 <b>${all.length} Transfer${all.length === 1 ? '' : 's'}</b> von ${moved.length} Manager${moved.length === 1 ? '' : 'n'}${hitN ? ` · 🔪 ${hitN}× Hit (−${hitPts})` : ''}`);
  const top = idx => {
    const c = {};
    for (const x of all) c[x.t[idx]] = (c[x.t[idx]] || 0) + 1;
    const [id, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [];
    return n > 1 ? { id, n } : null;
  };
  const tin = top(0), tout = top(1);
  if (tin) sum.push(`🔥 Meistgekauft: <b>${esc(p(tin.id)[0])}</b> (${tin.n}×)`);
  if (tout) sum.push(`🗑️ Meistverkauft: <b>${esc(p(tout.id)[0])}</b> (${tout.n}×)`);
  if (all.some(x => x.t[4] || x.t[5])) {
    const sorted = [...all].sort((a, b) => b.d - a.d), best = sorted[0], worst = sorted[sorted.length - 1];
    if (best.d > 0) sum.push(`💡 Bester Transfer bisher: <b>${esc(best.r.m.nick)}</b> – ${esc(p(best.t[0])[0])} statt ${esc(p(best.t[1])[0])} (${sgn(best.d)})`);
    if (worst.d < 0) sum.push(`🤦 Flop bisher: <b>${esc(worst.r.m.nick)}</b> – ${esc(p(worst.t[0])[0])} statt ${esc(p(worst.t[1])[0])} (${sgn(worst.d)})`);
  }
  const open = ms.length <= 10 ? ' open' : '';
  moved.sort((a, b) => b.tr.length - a.tr.length || b.bal - a.bal);
  el.innerHTML = `<h2>🔁 Transfers der Gameweek ${liveGW}</h2>
    ${sum.length ? `<div class="caps-sum">${sum.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
    <div class="trs">${moved.map(r => `<details class="tr-m"${open}>
      <summary><img class="av" src="${av(r.m)}" alt=""><span class="tr-who"><b>${esc(r.m.nick)}</b>
        <small>${r.tr.length} Transfer${r.tr.length === 1 ? '' : 's'}${r.hits ? ` · <span class="tr-hit">−${r.hits} Hit</span>` : ''}${r.chip ? ` · ${r.chip}` : ''}</small></span>
        <span class="tr-bal ${r.bal > 0 ? 'pos' : r.bal < 0 ? 'neg' : ''}" title="Punkte der Neuen − Punkte der Verkauften${r.hits ? ' − Hit' : ''}">${sgn(r.bal)}</span></summary>
      <div class="tr-list">${r.tr.map(t => `<div class="tr-row">${pl(t[1], t[3], t[5], 'out')}<span class="tr-arr">➜</span>${pl(t[0], t[2], t[4], 'in')}</div>`).join('')}</div>
    </details>`).join('')}</div>
    ${still.length ? `<p class="tr-none">🔒 Keine Transfers: ${still.map(r => esc(r.m.nick)).join(', ')}</p>` : ''}
    <p class="foot">Links verkauft (rot), rechts gekauft (grün), jeweils mit den Live-Punkten dieser Gameweek. ● spielt gerade · ⏳ noch nicht gespielt. Bilanz = Punkte der Neuen − Punkte der Verkauften − Hit.${open ? '' : ' Manager antippen zum Aufklappen.'} Der Block verschwindet, sobald die Gameweek abgeschlossen ist.</p>`;
  el.hidden = false;
}

function renderNext(n) {
  if (!n) { $('next-title')?.remove(); return; } // #next bleibt für den Spielkalender
  if ($('next-title')) $('next-title').textContent = `Vorschau Gameweek ${n.gw}`;
  const tz = { timeZone: 'Europe/Vienna' };
  const dl = new Date(n.deadline);
  const days = Math.ceil((dl - Date.now()) / 864e5);
  const cd = days > 1 ? `noch ${days} Tage` : days === 1 ? 'morgen!' : dl > Date.now() ? 'heute!' : 'läuft';
  const badge = t => `<img src="assets/badges/${t.code}.png" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const dot = x => `<i class="fdr fdr${x}" title="Schwierigkeit ${x}/5"></i>`;

  const byDay = {};
  for (const f of n.fixtures) {
    const k = f.kickoff ? new Date(f.kickoff).toLocaleDateString('de-AT', { ...tz, weekday: 'long', day: 'numeric', month: 'long' }) : 'Termin offen';
    (byDay[k] ||= []).push(f);
  }
  $('next').innerHTML = `
    <div class="deadline">
      <div>⏰ Transfer-Deadline<br><b>${dl.toLocaleString('de-AT', { ...tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} Uhr</b></div>
      <span class="cd">${cd}</span>
    </div>
    ${Object.entries(byDay).map(([day, list]) => `
      <div class="fx-day">${day}</div>
      <div class="fx-list">${list.map(f => `
        <div class="fx"><div class="fx-row">
          <div class="tm">${badge(f.home)}<span class="full">${esc(f.home.name)}</span><span class="short">${esc(f.home.short)}</span>${dot(f.homeDiff)}</div>
          <div class="time">${f.kickoff ? new Date(f.kickoff).toLocaleTimeString('de-AT', { ...tz, hour: '2-digit', minute: '2-digit' }) : '–'}</div>
          <div class="tm a">${dot(f.awayDiff)}<span class="full">${esc(f.away.name)}</span><span class="short">${esc(f.away.short)}</span>${badge(f.away)}</div>
        </div></div>`).join('')}
      </div>`).join('')}
    <p class="fx-note">Punkte = FPL-Schwierigkeit für die jeweilige Mannschaft: 🟢 leicht · ⚪ mittel · 🟠 schwer · 🔴 sehr schwer. Zeiten in österreichischer Zeit.</p>`;
}

// --- Archiv & Hall of Fame ---
function renderHistory(d, hist) {
  const ms = d.managers;
  const byAvatar = Object.fromEntries(ms.map(m => [m.avatar, m]));
  const manual = hist.seasons || {};
  // Ehemalige Mitglieder (nur in echten Tabellen) – je Name ein Eintrag
  const former = {};
  const who = r => r.who ? byAvatar[r.who] : (former[r.name] ||= { id: 'x-' + r.name, nick: r.name, avatar: null, former: true, past: [] });
  const seasons = [...new Set([...ms.flatMap(m => m.past.map(p => p.season)), ...Object.keys(manual)])]
    .filter(s => s >= FIRST_SEASON).sort().reverse();

  const tables = seasons.map(season => {
    let rows, real = false;
    if (manual[season]) {
      // Echte Tabelle: Reihenfolge wie im Screenshot
      rows = manual[season].map(r => ({ m: who(r), team: r.team, p: { points: r.points } })).filter(x => x.m);
      real = true;
    } else {
      rows = ms.map(m => ({ m, p: m.past.find(p => p.season === season) }))
        .filter(x => x.p).sort((a, b) => b.p.points - a.p.points);
    }
    const o = HISTORY_OVERRIDES[season] || {};
    const champ = byAvatar[o.champion] || rows[0].m;
    const last = byAvatar[o.last] || rows[rows.length - 1].m;
    return { season, rows, champ, last, real };
  });
  const people = [...ms, ...Object.values(former)];
  const pts = v => v == null ? '–' : v.toLocaleString('de-AT');
  const short = s => s.replace(/^20(\d\d)\/(\d\d)$/, '$1/$2');

  // Archiv
  $('archive').innerHTML = tables.map(t => `
    <div class="season">
      <h3>${t.season} <small>${t.rows.length} Manager · ${t.real ? '✔ echte Tabelle' : 'berechnet'}</small></h3>
      <table>${t.rows.map((x, i) => `
        <tr class="${x.m === t.champ ? 'champ' : x.m === t.last ? 'lastp' : ''}">
          <td class="rank">${i + 1}</td>
          <td><div class="who"><img class="av" src="${av(x.m)}" alt=""><div>${esc(x.m.nick)}${x.m === t.champ ? ' 🏆' : ''}${x.m === t.last ? ' 💩' : ''}${x.team ? `<small>${esc(x.team)}</small>` : ''}</div></div></td>
          <td class="num total">${pts(x.p.points)}${(r => r ? `<small class="pct" title="Weltrang ${r.toLocaleString('de-AT')}">${topPct(r, t.season)}</small>` : '')(x.p.overallRank || x.m.past?.find(p => p.season === t.season)?.overallRank)}</td>
        </tr>`).join('')}
      </table>
    </div>`).join('');

  // Titel & Stinker-Saisonen zählen (heutige + ehemalige Mitglieder)
  const stat = people.map(m => {
    const places = tables.map(t => t.rows.findIndex(x => x.m === m) + 1).filter(Boolean);
    return {
      m,
      titles: tables.filter(t => t.champ === m).map(t => t.season),
      lanterns: tables.filter(t => t.last === m).map(t => t.season),
      avg: places.length ? places.reduce((a, b) => a + b, 0) / places.length : null,
      n: places.length,
    };
  });
  const hof = [...stat].sort((a, b) => b.titles.length - a.titles.length || (a.avg ?? 99) - (b.avg ?? 99));
  const kings = hof.filter(x => x.titles.length && x.titles.length === hof[0].titles.length);

  $('king').innerHTML = kings.map(k => `
    <div class="king">
      <div class="crown">👑</div><br>
      <img class="av" src="${av(k.m)}" alt="${esc(k.m.nick)}">
      <span class="tag">${kings.length > 1 ? 'Rekordmeister (geteilt)' : 'Rekordmeister'}</span>
      <div class="name">${esc(k.m.nick)}</div>
      <div class="cups">${'🏆'.repeat(k.titles.length)}</div>
      <div class="seasons">${k.titles.length} Titel · ${k.titles.map(short).join(', ')}</div>
    </div>`).join('');

  $('hof').innerHTML = hof.map(x => `<tr class="${kings.includes(x) ? 'first' : ''}">
    <td><div class="who"><img class="av" src="${av(x.m)}" alt=""><div>${esc(x.m.nick)}<small>${x.m.former ? 'ehemalig · ' : ''}${x.n} Saison${x.n === 1 ? '' : 'en'} im Archiv</small></div></div></td>
    <td class="num total">${x.titles.length}</td>
    <td class="trophies">${x.titles.length ? x.titles.map(s => `<span class="tr-pill">🏆<small>${short(s)}</small></span>`).join('') : '–'}</td>
    <td class="num hide-m">${x.avg ? x.avg.toFixed(1) : '–'}</td>
  </tr>`).join('');

  const hos = [...stat].filter(x => x.lanterns.length).sort((a, b) => b.lanterns.length - a.lanterns.length);
  $('hos').innerHTML = hos.map((x, i) => `<tr class="${i === 0 ? 'last' : ''}">
    <td><div class="who"><img class="av" src="${av(x.m)}" alt=""><div>${esc(x.m.nick)}</div></div></td>
    <td class="num total">${x.lanterns.length}</td>
    <td class="trophies">${x.lanterns.map(s => `<span class="tr-pill shame">💩<small>${short(s)}</small></span>`).join('')}</td>
  </tr>`).join('');

  // Rekorde
  const all = tables.flatMap(t => t.rows.map((x, i) => ({ ...x, season: t.season, place: i + 1 }))).filter(x => x.p.points != null);
  const card = (t, x, desc, bad) => `<div class="award ${bad ? 'bad' : ''}">
    <img class="av" src="${av(x.m)}" alt=""><div><div class="t">${t}</div><div class="n">${esc(x.m.nick)}</div><div class="d">${desc}</div></div></div>`;
  const best = all.reduce((a, b) => b.p.points > a.p.points ? b : a);
  const worst = all.reduce((a, b) => b.p.points < a.p.points ? b : a);
  const gaps = tables.filter(t => t.rows.length > 1 && t.rows[0].p.points != null && t.rows[1].p.points != null)
    .map(t => ({ t, gap: t.rows[0].p.points - t.rows[1].p.points }));
  const tight = gaps.reduce((a, b) => b.gap < a.gap ? b : a);
  const wide = gaps.reduce((a, b) => b.gap > a.gap ? b : a);
  const withRank = ms.flatMap(m => m.past.filter(p => p.overallRank).map(p => ({ m, p })));
  const topRank = withRank.reduce((a, b) => b.p.overallRank < a.p.overallRank ? b : a);
  const veteran = ms.reduce((a, b) => b.past.length > a.past.length ? b : a);
  $('records').innerHTML = [
    card('🚀 Beste Saison', best, `${best.p.points.toLocaleString('de-AT')} Punkte · ${best.season}`),
    card('🌍 Bester Weltrang', topRank, `Platz ${topRank.p.overallRank.toLocaleString('de-AT')} weltweit · ${topRank.p.season}`),
    card('📏 Größter Vorsprung', wide.t.rows[0], `+${wide.gap} Punkte vor ${esc(wide.t.rows[1].m.nick)} · ${wide.t.season}`),
    card('😬 Knappster Titel', tight.t.rows[0], `nur ${tight.gap} Punkte vor ${esc(tight.t.rows[1].m.nick)} · ${tight.t.season}`),
    card('🧓 Dienstältester', { m: veteran }, `spielt FPL seit ${veteran.past[0].season} · ${veteran.past.length} Saisonen`),
    card('🥶 Schwächste Saison', worst, `${worst.p.points.toLocaleString('de-AT')} Punkte · ${worst.season}`, 1),
  ].join('');

  const realList = tables.filter(t => t.real).map(t => short(t.season)).reverse().join(', ');
  $('hof-note').textContent = `Gezählt ab Saison ${FIRST_SEASON}. Echte Endtabellen: ${realList || 'keine'}. Alle anderen Saisonen sind aus den Gesamtpunkten der heutigen Mitglieder berechnet – wer damals mit einem anderen Account spielte oder nicht mehr dabei ist, fehlt dort.`;
}

// --- Auszeichnungen über die ganze Saison ---
function renderSeasonAwards(ms, GW) {
  const sum = (m, k) => m.gws.reduce((a, g) => a + (g[k] || 0), 0);
  const all = ms.map(m => ({ m }));
  const gwList = [...new Set(ms.flatMap(m => m.gws.map(g => g.gw)))];
  const count = (m, dir) => gwList.filter(gw => {
    const row = ms.map(x => ({ m: x, g: x.gws.find(g => g.gw === gw) })).filter(x => x.g);
    return leaders(row, x => dir < 0 ? (x.g.points ?? gwp(x.g)) : gwp(x.g), dir).some(x => x.m === m);
  }).length;
  const awards = [];
  const add = (t, list, d, bad) => list.length && list[0].v !== 0 && awards.push({ t, list, d, bad });
  const n = x => x.toLocaleString('de-AT');

  let l = leaders(all, x => count(x.m, 1));
  add('🥇 Rundensieg-König', l, `${l[0].v}× Rundensieger`);
  l = leaders(all, x => count(x.m, -1));
  add('💩 Serien-Stinker', l, `${l[0].v}× Stinker der Woche`, 1);

  const games = ms.flatMap(m => m.gws.map(g => ({ m, g })));
  l = leaders(games, x => gwp(x.g));
  add('🚀 Höhenflug', l, `${l[0].v} Punkte in GW ${l[0].g.gw}`);
  l = leaders(games, x => gwp(x.g), -1);
  add('🕳️ Tiefpunkt', l, `nur ${l[0].v} Punkte in GW ${l[0].g.gw}`, 1);

  l = leaders(all, x => sum(x.m, 'bench'));
  add('🪑 Bank-Weltmeister', l, `${n(l[0].v)} Punkte auf der Bank verschenkt`, 1);
  l = leaders(all, x => sum(x.m, 'captainPts'));
  add('©️ Kapitäns-Genie', l, `${l[0].v} Kapitänspunkte`);
  l = leaders(all, x => sum(x.m, 'captainPts'), -1);
  add('🤦 Kapitäns-Flop', l, `nur ${l[0].v} Kapitänspunkte`, 1);

  const trans = ms.flatMap(m => m.gws.flatMap(g => g.transfersIn.map(t => ({ m, t, gw: g.gw }))));
  if (trans.length) {
    l = leaders(trans, x => x.t.inPts - x.t.outPts, -1);
    if (l[0].v < 0) add('💸 Transfer-Flop', l, `GW ${l[0].gw}: ${l[0].t.out} raus (${l[0].t.outPts}) → ${l[0].t.in} (${l[0].t.inPts})`, 1);
    l = leaders(trans, x => x.t.inPts - x.t.outPts);
    if (l[0].v > 0) add('🎯 Transfer-Volltreffer', l, `GW ${l[0].gw}: ${l[0].t.in} (${l[0].t.inPts}) statt ${l[0].t.out} (${l[0].t.outPts})`);
  }
  l = leaders(all, x => sum(x.m, 'transfers'));
  add('🔁 Transfer-Junkie', l, `${l[0].v} Transfers`);
  l = leaders(all, x => sum(x.m, 'hits'));
  add('🔪 Hit-König', l, `−${l[0].v} Punkte für Zusatztransfers`, 1);
  l = leaders(all, x => x.m.gws.reduce((a, g) => a + (g.lazyPts != null ? g.lazyPts - g.points : 0), 0));
  add('🛋️ Aktionismus-Opfer', l, `${l[0].v} Punkte verschenkt durch Transfers (inkl. Minuspunkte) – ohne Transfers wäre es besser gewesen`, 1);
  l = leaders(all, x => sum(x.m, 'red') * 3 + sum(x.m, 'yellow'));
  add('🟥 Treter der Saison', l, `${sum(l[0].m, 'red')}× Rot, ${sum(l[0].m, 'yellow')}× Gelb`, 1);
  const knocksOf = m => m.gws.reduce((a, g) => a + (g.knocks || []).length, 0), injOf = m => m.gws.reduce((a, g) => a + (g.injured || []).length, 0);
  l = leaders(all, x => knocksOf(x.m) * 2 + injOf(x.m) / 2);
  add('🤕 Stammkunde beim Physio', l, [knocksOf(l[0].m) && `${knocksOf(l[0].m)}× Startelf-Spieler früh verletzt raus`, injOf(l[0].m) && `${injOf(l[0].m)} Verletzte zur Deadline`].filter(Boolean).join(', '), 1);
  l = leaders(all, x => sum(x.m, 'goals'));
  add('⚽ Torfabrik', l, `${l[0].v} Tore der Startelf`);

  $('season-title').textContent = `Saison-Auszeichnungen (GW 1–${GW})`;
  $('season-awards').innerHTML = awards.map(a => {
    const m = a.list[0].m;
    const more = a.list.length > 1 ? ` <small>(geteilt)</small>` : '';
    return `<div class="award ${a.bad ? 'bad' : ''}">
      <img class="av" src="${av(m)}" alt="${esc(m.nick)}">
      <div><div class="t">${a.t}</div><div class="n">${esc([...new Set(a.list.map(x => x.m.nick))].join(' & '))}${more}</div><div class="d">${esc(a.d)}</div></div>
    </div>`;
  }).join('');
}
