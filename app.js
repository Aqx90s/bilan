import { CONTRACTS, SUITS, addRound, newDozen, recordWin, dozenWinner, fillOther, capotMarkable, toggleCapot, endMatch, tisaDelta, applyDelta, other, validSums, newMatch, totals, undo, winner, tisas } from './logic.js';
import { STRINGS } from './strings.js';

const KEY = 'belote-mr-v1';
const $ = (id) => document.getElementById(id);
const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
let lang = saved?.lang || 'ar';
// kreek setting: on by default at 26
let dzTo = saved?.dzTo ?? 12; // wins needed to take the dozen (players may agree on another count)
let kreekOn = saved?.kreekOn ?? true, kreekVal = saved?.kreekVal ?? 26;
const kreek = () => (kreekOn ? kreekVal : 0);
let state = saved?.state || newMatch(kreek());
let mode = saved?.mode ?? null; // null = first run, ask
let dz = saved?.dz || newDozen();
let tisaType = saved?.tisaType ?? 'p2m2', tisaCont = saved?.tisaCont ?? true;
// hundred: after a tisa, add its points only (true) or end the hundred (false); asked on the first tisa
let centPts = saved?.centPts ?? true, centAsked = saved?.centAsked ?? false;
let tisaPass = saved?.tisaPass ?? true; // تيسة passes unnoticed: no tisa rules, no tisa button
let tisaAsked = saved?.tisaAsked ?? false; // dozen: ask the tisa rules on the first tisa
// 2PP and the 50 rule: on by default; the 50 rule only applies with no kreek (السوداء)
// 2PP and الفراج are off until the players turn them on (dbbOn3/c50On2: new keys reset everyone to off once)
let qkOn = saved?.qkOn ?? false, fillOn = saved?.fillOn ?? false; // shortcuts: 16/26 buttons, أكمل 16/26 row
let dbbOn = saved?.dbbOn3 ?? false, c50On = saved?.c50On2 ?? false;
const black = () => kreek() === 0;
const dbbFlag = () => dbbOn; // 2PP: the players decide (also in the dozen, also with kreek)
const fresh = () => newMatch(kreek(), dbbFlag(), c50On && black());
let prev = null; // last finished hundred in the dozen, for undo
if (!saved?.state) state = fresh();
else if (saved.dbbOn3 === undefined) state = { ...state, dbb: false, c50: false }; // the switch to off also applies to the hundred in play
const WHOLE = [16, 25, 26, 32, 35, 52]; // scores that are usually the whole round (the other side 0): the cursor stays
let contract = null, typing = false, lastField = 'nous', msg = '', ov = false; // ov: overview (pinch) mode
const t = () => STRINGS[lang];
const persist = () => localStorage.setItem(KEY, JSON.stringify({ lang, state, kreekOn, kreekVal, mode, dz, tisaType, tisaCont, dbbOn3: dbbOn, c50On2: c50On, tisaAsked, centPts, centAsked, dzTo, qkOn, fillOn, tisaPass }));
const num = (el) => (el.value === '' ? NaN : Number(el.value));

// On save: if only one score is typed, fill the other from the contract's total.
// returns 'ok' | 'ask' (contract unknown) | 'bad'
function fillEmpty(c) {
  const n = $('nous'), e = $('eux');
  if ((n.value === '') === (e.value === '')) return 'ok';
  const [from, to] = n.value === '' ? [e, n] : [n, e];
  const v = fillOther(num(from), c, false);
  if (v === undefined) return 'ask';
  if (v === null) return 'bad';
  to.value = v;
  return 'ok';
}

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const QUAD = '<svg class="qd" aria-hidden="true"><use href="#s-quad"/></svg>', SANT = QUAD.replace('s-quad', 's-santou'); // contract cards from brand/app-ui.html
const COI = '<svg class="ci x2" aria-hidden="true"><use href="#s-coinche"/></svg>';
const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>';
const isSuit = (c) => c === 'suit' || SUITS.includes(c);

// the ruled sheet: one row per round with the RUNNING totals; the last row of the current hundred is the big one.
// Dozen: finished hundreds stay above (dz.hist), each closed by a pen line and the dozen score after it.
const PEN = '<svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path d="M196 8 Q100 10 4 4"/></svg>';
// newest column = the far end of the sheet (RTL: scrollLeft runs 0 → negative)
let tgt = null; // index of the hundred opened from the overview; null = newest column
const toEnd = () => {
  const sh = $('sheet'), el = tgt != null && $('sin').children[tgt];
  // entry mode scrolls up/down: the current hundred gets the whole sheet height (room to write), older ones are above
  const live = $('sin').querySelector('.live');
  if (live) live.style.minHeight = ov ? '' : sh.clientHeight - 8 + 'px';
  if (el) sh.scrollTop += el.getBoundingClientRect().top - sh.getBoundingClientRect().top;
  else sh.scrollTop = sh.scrollHeight; // bottom: a short current hundred fills the sheet, a long one shows its newest rows
};
// overview: biggest zoom (≤ .6, ≥ .25) at which all columns fit the sheet width
function fitOv() {
  if (!ov) return;
  const sh = $('sheet'); let z = 0.6;
  for (; z > 0.25; z -= 0.025) { app.style.setProperty('--z', z); if (sh.scrollWidth <= sh.clientWidth + 1) break; }
  app.style.setProperty('--z', Math.max(z, 0.25));
}
function renderSheet(s, w, pend, dzw) {
  const tag = (r) => {
    if (r.capot) return `<div class="tag"><span class="kb">${esc(s.capotTag)}</span></div>`;
    const inner = (r.contract ? (isSuit(r.contract) ? QUAD.replace('aria-hidden="true"', `aria-label="${esc(s.tribes)}"`) : SANT.replace('aria-hidden="true"', `aria-label="${esc(s.santou)}"`)) : '') + (r.coinche ? COI : '');
    return inner ? `<div class="tag">${inner}</div>` : '<div></div>';
  };
  // rows of one hundred `st`; live = the current one (big last row, tap for capot)
  const rowsOf = (st, live) => {
    const out = [], n = st.rounds.length, off = st.kreek > 0 ? 1 : 0;
    const row = (t, mid, cur, i) => {
      const tap = live && i != null && capotMarkable(st.rounds[i]);
      const v = (k) => `<div><span class="n${t[k] ? '' : ' z'}">${t[k]}</span></div>`;
      return `<div class="r${cur ? ' cur' : live ? '' : ' past'}${tap ? ' tap' : ''}"${tap ? ` data-i="${i}" role="button" tabindex="0" aria-label="${esc(s.tapCapot)}"` : ''}>${v('nous')}${mid}${v('eux')}</div>`;
    };
    // each row = the points that round brought (the kreek row = the starting points)
    let p = totals({ ...st, rounds: [] });
    if (off) out.push(row(p, '<div></div>', false));
    st.rounds.forEach((r, i) => { const c = totals({ ...st, rounds: st.rounds.slice(0, i + 1) }); out.push(row({ nous: c.nous - p.nous, eux: c.eux - p.eux }, tag(r), false, i)); p = c; });
    return [out, off];
  };
  const dzm = mode === 'dozen', hist = dzm ? dz.hist || [] : [];
  const hn = (i) => dzm ? `<div class="hn">${esc(s.hundredN(i + 1))}</div>` : '';
  const wc = (team) => team === 'nous' ? ' wA' : team === 'eux' ? ' wB' : '';
  const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  // red rows: one per تيسة, then what is left of the change (the hundred's +1, or the −1 of choice a)
  const tisaRows = (list, dA, dB) => {
    const drow = (a, b, tag) => `<div class="r dl"><div><span class="n" dir="ltr">${sg(a)}</span></div><div class="tag">${esc(tag)}</div><div><span class="n" dir="ltr">${sg(b)}</span></div></div>`;
    let ra = dA, rb = dB, dr = '';
    for (const x of list) { const d = tisaDelta(x.type, null), a = x.team === 'nous' ? d.maker : d.other, b = x.team === 'nous' ? d.other : d.maker; ra -= a; rb -= b; dr += drow(a, b, s.tisa); }
    if (ra || rb) dr += drow(ra, rb, list.length ? s.hundredT : s.tisa); // older saves kept no tisa detail: the whole change
    return dr;
  };
  let html = hist.map((h, i) => {
    const [rows] = rowsOf(h, false), p = i ? hist[i - 1].tally : { nous: 0, eux: 0 }, ft = totals(h);
    const dA = h.tally.nous - p.nous, dB = h.tally.eux - p.eux;
    // a تيسة changed the dozen: one red row per tisa between two pen lines, then the hundred's own +1 (or the −1 of choice a)
    const plain = !tisas(h).length && dA + dB === 1 && (h.winner === 'nous' ? dA : dB) === 1; // tisas that cancel out still show
    const dl = plain ? '' : tisaRows(tisas(h), dA, dB) + `<div class="hsep" aria-hidden="true">${PEN}</div>`;
    return `<section class="past${wc(h.winner)}">${hn(i)}${rows.join('')}<div class="r ft"><div><span class="n">${ft.nous}</span></div><div></div><div><span class="n">${ft.eux}</span></div></div><div class="hsep" aria-hidden="true">${PEN}</div>${dl}</section>`; // the pen line closes the hundred, right above the next one
  }).join('');
  const [rows, off] = rowsOf(state, true), n = state.rounds.length;
  if (pend) {
    for (const x of [...tisas(state)].reverse()) rows.splice(Math.min(x.at + off, rows.length), 0, `<div class="note tisa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 19L19 5"/></svg>${esc(w ? s.tisaFor(s[x.team]) : s.tisaPending(s[x.team]))}</div>`);
  }
  // dozen won: big text under the winner's column, pen line under it (an empty next hundred is not shown)
  const dzb = dzw ? `<div class="win dzwin"><div class="wt"><div>${dzw === 'nous' ? `<b>${esc(s.dzWins(s[dzw]))}</b>` : ''}</div><div></div><div>${dzw === 'eux' ? `<b>${esc(s.dzWins(s[dzw]))}</b>` : ''}</div></div>${PEN}</div>` : '';
  if (dzw && !n) { tgt = null; $('sin').innerHTML = html + `<section class="live${wc(dzw)}">${dzb}</section>`; if (!ov) requestAnimationFrame(toEnd); else fitOv(); return; }
  html += `<section class="live${wc(w)}">${hn(dz.n || hist.length)}${rows.join('')}`;
  // won hundred: its tisa rows sit with its rounds, above the total, between pen lines
  if (w && mode === 'dozen' && tisas(state).length && !needP7(w)) { const c = credit(w); html += `<div class="hsep" aria-hidden="true">${PEN}</div>` + tisaRows(tisas(state), c.nous - dz.nous, c.eux - dz.eux) + `<div class="hsep" aria-hidden="true">${PEN}</div>`; }
  // the hundred's total: a grey box a little under the rounds (no pen line), in sheet ink
  const tt = totals(state);
  html += `<div class="sumw"><div class="sum" aria-label="${esc(s.total)}"><div><b>${tt.nous}</b></div><span>${esc(s.total)}</span><div><b>${tt.eux}</b></div></div></div>`;
  // pen line across both columns, then who won under the winner's own column
  if (w) { const b = `<b>${esc(s.wins(w))}</b>`; html += `<div class="win">${PEN}<div class="wt"><div>${w === 'nous' ? b : ''}</div><div></div><div>${w === 'eux' ? b : ''}</div></div></div>`; }
  if (w && mode === 'dozen' && !dzw) html += hn((dz.n || hist.length) + 1); // the next hundred starts under the line
  html += dzb + '</section>';
  tgt = null; $('sin').innerHTML = html;
  $('sin').querySelectorAll('.r.tap').forEach((el) => { el.onclick = () => askCapot(Number(el.dataset.i)); el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); askCapot(Number(el.dataset.i)); } }; });
  if (!ov) requestAnimationFrame(toEnd); else fitOv();
}

function render() {
  const s = t();
  document.documentElement.lang = lang;
  document.documentElement.dir = s.dir;
  const tot = totals(state), w = winner(state);
  $('lblNous').textContent = $('inNousL').textContent = s.nous;
  $('lblEux').textContent = $('inEuxL').textContent = s.eux;
  // contract chips: shown only while a score is being typed (or one is picked); a pick applies to this round only
  $('cbtns').setAttribute('aria-label', s.contract);
  $('cbtns').replaceChildren(...CONTRACTS.map((c) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip q';
    b.setAttribute('aria-pressed', c === contract);
    b.innerHTML = c === 'suit' ? QUAD + esc(s.fill(16)) : SANT + esc(s.fill(26)); // the label says it completes the score
    b.onpointerdown = (e) => e.preventDefault(); // keep the field focused (keyboard stays open)
    b.onclick = () => { if ($('nous').value === '' && $('eux').value === '') { contract = contract === c ? null : c; return render(); } document.activeElement.blur(); save(c); }; // with a score typed, the pick saves at once
    return b;
  }));
  // تيسة؟: a 25 / 35 / 32 / 52 against nothing may be a tisa; the field it is typed in tells whose
  const tq = tisaCand();
  if (tq) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip tq'; b.textContent = s.tisaQ;
    b.onpointerdown = (e) => e.preventDefault();
    b.onclick = () => { document.activeElement.blur(); tisaQ(tq.team, tq.v); };
    if (fillOn) $('cbtns').insertBefore(b, $('cbtns').lastChild); else $('cbtns').replaceChildren(b);
  }
  $('cbtns').hidden = !typing || (!fillOn && !tq);
  $('save').textContent = s.save; $('save').disabled = false; // after a win, a typed round starts the next hundred
  const tie = !w && tot.nous >= 100 && tot.nous === tot.eux;
  const pend = tisas(state).length > 0; // shown after the win too
  const note = msg || (tie ? s.tie : '');
  $('msg').innerHTML = note ? WARN : ''; $('msg').append(note);
  const shown = shownDz();
  const dzw = mode === 'dozen' && dozenWinner(shown, dzTo);
  $('ovBack').textContent = s.ovBack; $('sheet').setAttribute('aria-label', s.ovAria);
  $('modeBtn').textContent = mode === 'dozen' ? s.modeDzT(dzTo) : s.modeCentT; // the dozen win is written on the sheet
  $('dzA').hidden = $('dzB').hidden = mode !== 'dozen';
  $('dzA').textContent = shown.nous; $('dzB').textContent = shown.eux; $('modeBtn').setAttribute('aria-label', (mode === 'dozen' ? s.dzAria(shown.nous, shown.eux) + ' — ' : '') + s.modeQ);
  renderSheet(s, w, pend, dzw);
  $('newc').textContent = s.newHundred;
  $('undoT').textContent = s.undo; $('tisa').textContent = s.tisa;
  $('tisa').disabled = false; // several تيسة may come in one hundred
  $('kabta').textContent = s.kabta; $('kabta').disabled = false; // after a win, a كبطة starts the next hundred
  renderDeal(s, w);
  $('newm').textContent = dzw ? s.newDozen : mode === 'dozen' && w ? s.nextMatch : w && mode !== 'dozen' ? s.newHundred : s.newMatch;
  // finished hundred (المية mode, or the dozen is won): the sheet stays; the dock keeps only undo + start again
  document.querySelector('.app').classList.toggle('over', (!!w && mode !== 'dozen') || !!dzw); // dozen keeps its usual buttons after a won hundred
  document.querySelector('.app').classList.toggle('dzover', !!dzw); // fields stay after a won hundred: typing starts the next one
  $('modeL').textContent = s.modeL; $('dzReset').textContent = s.dzReset; $('dzReset').hidden = mode !== 'dozen';
  $('mode').replaceChildren(new Option(s.modeCent, 'cent', false, mode !== 'dozen'), new Option(s.modeDozen(dzTo), 'dozen', false, mode === 'dozen'));
  $('setT').textContent = s.settings; $('langL').textContent = s.language; $('setClose').textContent = s.close; $('setX').setAttribute('aria-label', s.close);
  $('pickT').textContent = s.tisaPick; $('pickCancel').textContent = s.cancel; $('dealCancel').textContent = s.cancel;
  $('askT').textContent = s.askContract; $('askSuit').innerHTML = QUAD + esc(s.tribes) + '<small>16</small>'; $('askSan').innerHTML = SANT + esc(s.santou) + '<small>26</small>'; $('askCancel').textContent = s.cancel;
  $('pickNous').innerHTML = esc(s.nous) + `<small>${tot.nous}</small>`; $('pickEux').innerHTML = esc(s.eux) + `<small>${tot.eux}</small>`;
  $('kreekL').textContent = s.kreek; $('kreekOn').checked = kreekOn; $('kreekVal').value = kreekVal; $('kreekVal').hidden = !kreekOn; // value field only when kreek is on
  $('tisaTypeL').textContent = s.tisaTypeL; $('tisaRow').hidden = mode !== 'dozen' || tisaPass;
  $('tisaPassL').textContent = s.tisaPass; $('tisaPass').checked = tisaPass; $('tisaContL').closest('.rw').hidden = tisaPass;
  $('dzToL').textContent = s.dzToL; $('dzTo').value = dzTo; $('dzToRow').hidden = mode !== 'dozen';
  $('tisaType').replaceChildren(new Option(s.p2m2, 'p2m2', false, tisaType === 'p2m2'), new Option(s.p7, 'p7', false, tisaType === 'p7'));
  $('tisaCont').checked = mode === 'dozen' ? tisaCont : centPts;
  $('scSetT').textContent = s.scSet; $('qkL').textContent = s.qkL; $('qkOn').checked = qkOn; $('fillL').textContent = s.fillL; $('fillOn').checked = fillOn;
  document.querySelector('.app').classList.toggle('noqk', !qkOn);
  $('dbbL').textContent = s.dbb; $('dbbH').textContent = s.dbbH; $('dbbOn').checked = dbbOn;
  $('c50L').textContent = s.c50; $('c50H').textContent = s.c50H; $('c50On').checked = c50On;
  $('tisaContL').textContent = s.tisaContS; $('tisaContH').textContent = mode === 'dozen' ? s.tisaContDozen : s.tisaContCent; $('tisaTypeH').textContent = s.tisaTypeH;
  $('gameSetT').textContent = s.gameSet; $('appSetT').textContent = s.appSet; $('themeL').textContent = s.themeL; $('palL').textContent = s.palL;
  document.querySelectorAll('#set .hq').forEach((b) => b.setAttribute('aria-label', s.helpA));
  const look = JSON.parse(localStorage.getItem('belote-look') || '{}');
  $('theme').replaceChildren(...[['auto', s.thAuto], ['day', s.thDay], ['night', s.thNight]].map(([v, l]) => new Option(l, v, false, (look.theme || 'auto') === v)));
  $('pal').replaceChildren(...[['p2', s.palP2], ['p1', s.palP1]].map(([v, l]) => new Option(l, v, false, (look.pal || 'p2') === v)));
  $('lang').replaceChildren(...Object.entries(STRINGS).map(([k, v]) => new Option(v.name, k, false, k === lang)));
  persist();
}

for (const id of ['nous', 'eux']) {
  $(id).addEventListener('focus', () => { lastField = id; if (!typing) { typing = true; render(); } });
  $(id).addEventListener('blur', () => setTimeout(() => { if (!['nous', 'eux'].includes(document.activeElement?.id)) { typing = false; render(); } }, 0));
  // a round is at most two digits (some keyboards ignore maxlength, so trim here too)
  $(id).addEventListener('input', () => { const el = $(id), v = el.value.replace(/\D/g, '').slice(0, 2); if (el.value !== v) el.value = v; msg = ''; $('msg').textContent = ''; if (!!tisaCand() !== !!$('cbtns').querySelector('.tq')) render();
    const o = $(id === 'nous' ? 'eux' : 'nous'); if (v.length === 2 && o.value === '' && !WHOLE.includes(+v)) o.focus(); }); // two digits in the first field: go on to the other one (not for a score that takes the whole round)
  // keyboard Done = add the round (asks the contract when needed)
  // each field sits in its own <form> so Android shows Done (not Next); Done submits it
  $(id).addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); $(id).blur(); save(contract); }); // no <form>: Chrome shows its autofill bar (keys, cards, places) for form fields
}
// Tap a coinche round (32 / 52 against 0) to mark or unmark it as a كبطة (for الفراج).
function askCapot(i) {
  const s = t(), was = !!state.rounds[i].capot;
  $('cfT').textContent = s.capotQ; $('cfMsg').textContent = s.capotNote;
  $('cfYes').textContent = s.capotYes; $('cfNo').textContent = s.capotNo;
  $('cfYes').onclick = () => { $('cf').close(); if (!was) { state = toggleCapot(state, i); render(); } };
  $('cfNo').onclick = () => { $('cf').close(); if (was) { state = toggleCapot(state, i); render(); } };
  $('cf').showModal();
}
function save(c) {
  if (winner(state) && $('nous').value === '' && $('eux').value === '') return; // nothing typed: stay on the win
  if (!nextIfWon()) return;
  const vs = [$('nous').value, $('eux').value].map((v) => (v === '' ? 0 : +v)), hi = Math.max(...vs);
  if (Math.min(...vs) === 0 && (hi === 25 || hi === 35)) { // 25 / 35 against 0 is always a كبطة: saved with its stamp, no button
    const o = addRound(state, { nous: vs[0], eux: vs[1], contract: hi === 25 ? 'suit' : 'santou', capot: true });
    if (!o.error) return done(o.state, { nous: $('nous'), eux: $('eux') });
  }
  if (!c && [$('nous').value, $('eux').value].sort().join() === ',16') c = 'suit'; // a lone 16 is always القبائل: no question, the other side gets 0
  const f = fillEmpty(c);
  if (f === 'ask') return $('ask').showModal();
  if (f === 'bad') { msg = c ? t().sumMsg(num($($('nous').value === '' ? 'eux' : 'nous')), validSums(c, false)) : t().fillBoth; return render(); }
  const r = { nous: num($('nous')), eux: num($('eux')) };
  const coinche = r.nous + r.eux === 32 || r.nous + r.eux === 52; // the total tells a coinche
  const o = addRound(state, { ...r, contract: c, coinche });
  if (o.error) { msg = o.error === 'capot' ? t().capotMsg(o.sum) : o.error === 'sum' ? t().sumMsg(o.sum, o.valid) : ''; return render(); }
  done(o.state, { nous: $('nous'), eux: $('eux') });
}
// quick buttons beside each field: 16 = القبائل, 26 = صان/تو, saved at once for that team (undo is there)
document.querySelectorAll('.qk button').forEach((b) => b.onclick = () => {
  if (!nextIfWon()) return;
  const team = b.parentElement.dataset.t, p = +b.textContent;
  const o = addRound(state, { nous: team === 'nous' ? p : 0, eux: team === 'eux' ? p : 0, contract: p === 16 ? 'suit' : 'santou' });
  if (!o.error) done(o.state, { [team]: b });
});
function done(st, src = {}) {
  // where each typed number starts its flight: the field (its value) or the button tapped
  const from = {};
  for (const k of ['nous', 'eux']) { const x = src[k]; if (!x) continue; const el = x.el || x, v = x.v ?? (el.tagName === 'INPUT' ? el.value : el.textContent.trim()); if (v !== '' && el.offsetParent) from[k] = { r: el.getBoundingClientRect(), v, c: getComputedStyle(el).color }; }
  state = st; msg = ''; contract = null; $('nous').value = $('eux').value = ''; // the next round may be another contract: unselect it
  render();
  fly(from);
  const w = winner(state);
  if (mode === 'dozen' && w && needP7(w)) askP7(p7Maker(w)); // the dozen changes as soon as the hundred ends
}
// the number flies from where it was typed to its row on the sheet, changing colour (and value, if doubled) on the way
function fly(from) {
  if (!Object.keys(from).length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { // after toEnd scrolled the sheet
    const rows = $('sin').querySelectorAll('.live .r:not(.dl)'), row = rows[rows.length - 1];
    if (!row) return;
    const cells = row.querySelectorAll(':scope > div');
    for (const [k, f] of Object.entries(from)) {
      const tg = cells[k === 'nous' ? 0 : 2]?.querySelector('.n'); if (!tg) continue;
      const tr = tg.getBoundingClientRect(), cs = getComputedStyle(tg);
      const e = document.createElement('span'); e.className = 'fly'; e.textContent = f.v;
      Object.assign(e.style, { left: f.r.left + f.r.width / 2 + 'px', top: f.r.top + f.r.height / 2 + 'px', color: f.c });
      document.body.appendChild(e);
      tg.style.visibility = 'hidden';
      const dx = tr.left + tr.width / 2 - (f.r.left + f.r.width / 2), dy = tr.top + tr.height / 2 - (f.r.top + f.r.height / 2);
      const a = e.animate([
        { transform: 'translate(-50%,-50%) scale(1.2)', color: f.c },
        { transform: `translate(calc(-50% + ${dx * 0.5}px),calc(-50% + ${dy * 0.5 - 60}px)) scale(1.5)`, color: 'var(--red)', offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${parseFloat(cs.fontSize) / 30})`, color: cs.color },
      ], { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)' });
      setTimeout(() => { e.textContent = tg.textContent; }, 325); // the number turns into what the sheet records
      a.onfinish = a.oncancel = () => { e.remove(); tg.style.visibility = ''; };
    }
  }));
}

// كبطة button: tap 1 = which team took it (can be changed), tap 2 = the contract, which saves the round.
const CAPOTS = [['suit', false, 25], ['santou', false, 35], ['suit', true, 32], ['santou', true, 52]];
function kbTeam(team) {
  const s = t();
  [...$('kbTeams').children].forEach((b) => b.classList.toggle('on', b.dataset.team === team));
  $('kbT2').textContent = s.kbOpt; $('kbT2').hidden = $('kbOpts').hidden = false;
  $('kbOpts').replaceChildren(...CAPOTS.map(([c, co, p]) => {
    const b = document.createElement('button');
    b.innerHTML = `<b>${p}</b><small>${c === 'suit' ? s.tribes : s[c]}${co ? ' × 2' : ''}</small>`;
    b.onclick = () => {
      $('kb').close();
      if (!nextIfWon()) return;
      const o = addRound(state, { nous: team === 'nous' ? p : 0, eux: team === 'eux' ? p : 0, contract: c, coinche: co, capot: true });
      if (!o.error) done(o.state, { [team]: { el: $('kabta'), v: String(p) } });
    };
    return b;
  }));
}
$('kabta').onclick = () => {
  const s = t();
  $('kbT').textContent = s.kbQ; $('kbCancel').textContent = s.cancel;
  $('kbTeams').replaceChildren(...['nous', 'eux'].map((team) => Object.assign(document.createElement('button'), { type: 'button', className: 'big', textContent: s[team], onclick: () => kbTeam(team) })));
  [...$('kbTeams').children].forEach((b, i) => (b.dataset.team = ['nous', 'eux'][i]));
  $('kbT2').hidden = $('kbOpts').hidden = true;
  $('kb').showModal();
};
$('kbCancel').onclick = () => $('kb').close();
$('save').onclick = () => save(contract);
$('askSuit').onclick = () => { $('ask').close(); save('suit'); };
$('askSan').onclick = () => { $('ask').close(); save('santou'); };
$('askCancel').onclick = () => $('ask').close();
// undo at the start of a new hundred goes back into the previous one
$('undo').onclick = () => {
  if (mode === 'dozen' && prev && !state.rounds.length && !tisas(state).length) { ({ state, dz } = prev); prev = null; state = undo(state); msg = ''; return render(); }
  state = undo(state); render();
};
// dozen won: start a new dozen, or switch to the hundred
const restart = (m) => { mode = m; dz = newDozen(); prev = null; state = fresh(); render(); };
$('newc').onclick = () => restart('cent');
$('newm').onclick = (e) => {
  if (mode === 'dozen' && dozenWinner(shownDz(), dzTo)) return restart('dozen');
  // dozen: a finished hundred goes to the winner's tally, one tap
  const w = winner(state);
  if (mode === 'dozen' && w && !dozenWinner(dz, dzTo)) return advance();
  // finished: start at once; mid-game: confirm in a centred dialog
  if (w || !state.rounds.length) { state = w ? after(w) : fresh(); return render(); }
  const s = t();
  $('cfT').textContent = s.newMatch + (s.dir === 'rtl' ? '؟' : '?'); $('cfMsg').textContent = s.confirmNew;
  $('cfYes').textContent = s.yesNew; $('cfNo').textContent = s.cancel;
  $('cfYes').onclick = () => { $('cf').close(); state = fresh(); render(); };
  $('cfNo').onclick = () => $('cf').close();
  $('cf').showModal();
};
// a round entered after a won hundred starts the next hundred first (the win text goes away)
function nextIfWon() {
  const w = winner(state);
  if (!w) return true;
  if (mode !== 'dozen') { state = after(w); return true; }
  if (dozenWinner(dz, dzTo) || needP7(w)) { advance(); return false; } // p7 asks first
  advance(); return !dozenWinner(dz, dzTo);
}
// what the won hundred adds to the dozen; p7 lost by its maker needs the scorer's choice first
// the dozen as shown: a won hundred counts at once
const shownDz = () => { const w = winner(state); return mode === 'dozen' && w && !dozenWinner(dz, dzTo) && !needP7(w) ? credit(w) : dz; };
// every تيسة adds its own +2/−2 (or +7), then the hundred's winner gets +1 (rule 16أ/16د, several tisas add up)
const p7Maker = (w) => tisas(state).find((x) => x.type === 'p7' && x.team !== w)?.team;
const needP7 = (w) => !!p7Maker(w) && !state.p7c;
const credit = (w) => {
  const d = tisas(state).reduce((a, x) => applyDelta(a, x.team, tisaDelta(x.type, null)), dz);
  return state.p7c === 'a' && p7Maker(w) ? applyDelta(d, p7Maker(w), { maker: -1, other: 0 }) : recordWin(d, w); // choice a: +6 / +0
};
// a تيسة that stops the hundred: it and any earlier ones count (no +1), and all are kept for the sheet
function stopTisa(st, team) {
  st = { ...st, tisa: [...tisas(st), { team, type: tisaType, at: st.rounds.length }] };
  prev = { state, dz };
  dz = hundredDone(tisas(st).reduce((a, x) => applyDelta(a, x.team, tisaDelta(x.type, null)), dz), st, team);
  state = after(team);
}
// dozen: credit the finished hundred and start the next one
function advance() {
  const w = winner(state);
  if (dozenWinner(dz, dzTo)) return render();
  if (needP7(w)) return askP7(p7Maker(w)); // scorer chooses +6/+0 or +7/+1
  prev = { state, dz };
  dz = hundredDone(credit(w), state, w);
  state = after(w); msg = t().wins(w); render();
}
$('tisa').onclick = () => (mode === 'dozen' && !tisaAsked ? askTisaRules() : $('pick').showModal());
// first tisa in the dozen: rule, then continue or stop; saved to settings
function askTisaRules(then = () => $('pick').showModal()) {
  const s = t(), d = $('intro');
  $('introK').hidden = true; $('introNote').textContent = s.tisaNote;
  $('introT').textContent = s.tisaTypeQ; $('introA').textContent = s.p2m2; $('introB').textContent = s.p7;
  const step2 = (type) => {
    tisaType = type;
    $('introT').textContent = s.tisaContQ; $('introA').textContent = s.yesCont; $('introB').textContent = s.noStop;
    const fin = (cont) => { tisaCont = cont; tisaAsked = true; d.close(); render(); then(); };
    $('introA').onclick = () => fin(true); $('introB').onclick = () => fin(false);
  };
  $('introA').onclick = () => step2('p2m2'); $('introB').onclick = () => step2('p7');
  d.showModal();
}
function tisaBy(team) {
  $('pick').close();
  if (mode !== 'dozen') return centTisa(team);
  if (!nextIfWon()) return; // a tisa after a won hundred belongs to the next one
  if (!tisaCont) stopTisa(state, team);
  else state = { ...state, tisa: [...tisas(state), { team, type: tisaType, at: state.rounds.length }] };
  render();
}
// hundred: first time ask the agreement; then end the hundred, or add the tisa's points
// hundred: the tisa agreement (add the points / end the hundred), asked once
function askCentRules(then) {
  const s = t(), d = $('intro');
  $('introK').hidden = true; $('introNote').textContent = s.tisaNote;
  $('introT').textContent = s.centQ; $('introA').textContent = s.centPtsA; $('introB').textContent = s.centEndB;
  const fin = (pts) => { centPts = pts; centAsked = true; d.close(); render(); then(); };
  $('introA').onclick = () => fin(true); $('introB').onclick = () => fin(false);
  d.showModal();
}
// a typed 25 / 35 / 32 / 52 against nothing: {team, v} of the field it is in, else null
function tisaCand() {
  if (tisaPass) return null;
  const a = $('nous').value, b = $('eux').value, z = (x) => x === '' || +x === 0;
  for (const [team, v, o] of [['nous', a, b], ['eux', b, a]]) if ([25, 35, 32, 52].includes(+v) && z(o)) return { team, v: +v };
  return null;
}
// تيسة؟ tapped: the team that typed the number made the tisa; the agreed rules apply
function tisaQ(team, v) {
  const dzm = mode === 'dozen';
  if (dzm ? !tisaAsked : !centAsked) return (dzm ? askTisaRules : askCentRules)(() => tisaQ(team, v));
  if (!nextIfWon()) return;
  const r = { nous: team === 'nous' ? v : 0, eux: team === 'eux' ? v : 0, contract: v === 25 || v === 32 ? 'suit' : 'santou', coinche: v === 32 || v === 52 };
  const o = addRound(state, r); if (o.error) return; // the typed number stays on the sheet in every case
  if (dzm ? tisaCont : centPts) // the hundred goes on (dozen: the tisa waits for its end)
    return done(dzm ? { ...o.state, tisa: [...tisas(o.state), { team, type: tisaType, at: o.state.rounds.length, r: 1 }] } : o.state, { [team]: $(team) });
  $('nous').value = $('eux').value = '';
  if (dzm) stopTisa(o.state, team);
  else state = endMatch(o.state, team);
  render();
}
function centTisa(team) {
  if (!nextIfWon()) return; // a tisa after a won hundred belongs to the next one
  const s = t(), d = $('intro');
  if (!centAsked) return askCentRules(() => centTisa(team));
  if (!centPts) { state = endMatch(state, team); return render(); }
  $('ptsT').textContent = s.ptsQ(s[team]);
  const opts = [['suit', false, 25], ['santou', false, 35], ['suit', true, 32], ['santou', true, 52]];
  $('ptsB').replaceChildren(...opts.map(([c, co, p]) => {
    const b = document.createElement('button');
    b.textContent = `${s[c]}${co ? ' + ' + s.coinche : ''}: ${p}`;
    b.onclick = () => {
      $('pts').close();
      const o = addRound(state, { nous: team === 'nous' ? p : 0, eux: team === 'eux' ? p : 0, contract: c, coinche: co });
      if (!o.error) state = o.state;
      render();
    };
    return b;
  }));
  $('ptsCancel').textContent = s.cancel; $('ptsCancel').onclick = () => $('pts').close();
  $('pts').showModal();
}
$('pickNous').onclick = () => tisaBy('nous');
$('pickEux').onclick = () => tisaBy('eux');
function askP7(maker) {
  const s = t(), m = s[maker], o = s[other(maker)];
  $('p7T').textContent = s.p7Q(m); $('p7A').textContent = s.p7A(m, o); $('p7B').textContent = s.p7B(m, o);
  const pick = (c) => { state = { ...state, p7c: c }; $('p7').close(); render(); }; // the tally shows it at once
  $('p7A').onclick = () => pick('a'); $('p7B').onclick = () => pick('b');
  $('p7').showModal();
}
$('pickCancel').onclick = () => $('pick').close();
$('gear').onclick = () => $('set').showModal();
$('setClose').onclick = $('setX').onclick = () => $('set').close();
$('lang').onchange = (e) => { lang = e.target.value; render(); };
// Dealer compass. App seats: 0 bottom (you, نحن), 1 right (هومه), 2 top (نحن), 3 left (هومه).
// The deal passes to the right after every round: bottom -> right -> top -> left (same order as brand/compass.js).
// state.deal = seat that dealt round 1; state.after = winner of the last hundred (they choose the dealer).
const SEATS = ['bottom', 'right', 'top', 'left'];
const SEAT_TEAM = ['nous', 'eux', 'nous', 'eux'];
const hundredDone = (d, st, w) => ({ ...d, n: (d.n || 0) + 1, hist: [...(d.hist || []), { rounds: st.rounds, kreek: st.kreek, dbb: st.dbb, c50: st.c50, ended: st.ended, tisa: st.tisa, winner: w, tally: { nous: d.nous, eux: d.eux } }] }); // hundreds played in this dozen (the title shows the next number)
// after a hundred the deal passes right, skipping a player of the losing team; tap the compass to change it
const after = (w) => { const c = curSeat(); return { ...fresh(), after: w, deal: c == null ? null : SEAT_TEAM[c] === w ? c : (c + 1) % 4 }; };
const curSeat = () => (state.deal != null ? (((state.deal + state.rounds.length) % 4) + 4) % 4 : null);
function renderDeal(s, w) {
  const cur = curSeat(), btn = $('dealBtn'), key = cur == null ? '' : SEATS[cur];
  const label = `<b>${esc(cur == null ? s.dealAsk : s.deals)}</b>`; // the compass shows who; no seat name
  btn.setAttribute('aria-label', cur == null ? s.dealAsk : `${s.deals}: ${s.seats[cur]}`);
  btn.disabled = !!w;
  if (btn.dataset.seat === key && btn.firstChild) return void (btn.lastChild.innerHTML = label);
  const svg = btn.querySelector('.compass');
  if (svg && key && btn.dataset.seat) { stepCompass(svg, 52, key); btn.lastChild.innerHTML = label; }
  else btn.innerHTML = compass(52, key || undefined) + `<span>${label}</span>`;
  btn.dataset.seat = key;
}
// choose the dealer's seat now (also fixes a mistake mid-hundred)
const setDealer = (seat) => { state = { ...state, deal: (((seat - state.rounds.length) % 4) + 4) % 4 }; $('dealD').close(); render(); };
function askDealer() {
  const s = t(), n = state.rounds.length, win = state.after && !n;
  $('dealT').textContent = win ? s.dealWinQ : s.dealFirstQ; $('dealP').textContent = win ? s.dealWin(s[state.after]) : s.dealFirstP;
  $('dealSeats').replaceChildren(...[0, 1, 2, 3].filter((seat) => !win || SEAT_TEAM[seat] === state.after).map((seat) => {
    const b = document.createElement('button');
    b.type = 'button'; b.innerHTML = compass(56, SEATS[seat]) + esc(s.seats[seat]) + `<small>${esc(s[SEAT_TEAM[seat]])}</small>`;
    b.onclick = () => setDealer(seat);
    return b;
  }));
  $('dealD').showModal();
}
// tap the compass: the deal moves to the next player on the right; with no dealer yet, ask who deals
$('dealBtn').onclick = () => (state.deal == null ? askDealer() : (state = { ...state, deal: state.deal + 1 }, render()));
$('dealCancel').onclick = () => $('dealD').close();
// tap outside a sheet = close it (the first-run intro must be answered)
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => {
  const r = d.getBoundingClientRect();
  if (e.target === d && d.id !== 'intro' && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
});

// kreek change applies to the current match too
const setKreek = () => { state = { ...state, kreek: kreek(), dbb: dbbFlag(), c50: c50On && black() }; render(); };
$('kreekOn').onchange = (e) => { kreekOn = e.target.checked; setKreek(); };
$('dzTo').onchange = (e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v > 0 && v < 100) dzTo = v; render(); };
$('kreekVal').onchange = (e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 0 && v < 100) kreekVal = v; setKreek(); };

// Two-choice question in the centred dialog.
function choose(title, note, yes, no, onYes, onNo) {
  $('cfT').textContent = title; $('cfMsg').textContent = note;
  $('cfYes').textContent = yes; $('cfNo').textContent = no;
  $('cfYes').onclick = () => { $('cf').close(); onYes(); };
  $('cfNo').onclick = () => { $('cf').close(); onNo(); };
  $('cf').showModal();
}
// Switching hundred <-> dozen is a big change: ask about the old dozen, then the unfinished hundred.
// header mode button: choose المية or الدزينة (same questions as in settings)
$('modeBtn').onclick = () => {
  const s = t(), go = (m) => () => { if (m !== mode) { $('mode').value = m; $('mode').onchange({ target: { value: m } }); } };
  choose(s.modeQ, '', s.modeDozen(dzTo), s.modeCent, go('dozen'), go('cent'));
};
$('mode').onchange = (e) => {
  mode = e.target.value; prev = null; $('set').close();
  const s = t(), line = (a) => `${s.nous} ${a.nous} - ${a.eux} ${s.eux}`;
  const hundred = () => {
    if (!state.rounds.length) return setKreek();
    if (winner(state)) { state = fresh(); return render(); } // a finished hundred is not carried over
    const keep = mode === 'dozen' ? s.curInDozen : s.curKeep;
    choose(s.curQ, line(totals(state)), keep, s.curNew, setKreek, () => { state = fresh(); render(); });
  };
  if (mode === 'dozen' && (dz.nous || dz.eux)) return choose(s.dzPrevQ, line(dz), s.dzKeep, s.dzNew, hundred, () => { dz = newDozen(); hundred(); });
  hundred();
};
$('tisaType').onchange = (e) => { tisaType = e.target.value; render(); };
$('tisaCont').onchange = (e) => { if (mode === 'dozen') tisaCont = e.target.checked; else centPts = e.target.checked; render(); };
// settings: ? shows the short explanation under the name; look = theme + palette (read by applyLook in index.html)
document.querySelectorAll('#set .hq').forEach((b) => { b.onclick = (e) => { e.preventDefault(); const h = b.nextElementSibling; h.hidden = !h.hidden; }; });
for (const k of ['theme', 'pal']) $(k).onchange = (e) => { const L = JSON.parse(localStorage.getItem('belote-look') || '{}'); L[k] = e.target.value; localStorage.setItem('belote-look', JSON.stringify(L)); applyLook(); };
$('tisaPass').onchange = (e) => { tisaPass = e.target.checked; render(); if (!tisaPass) (mode === 'dozen' ? askTisaRules : askCentRules)(() => {}); }; // tisa rules on: ask them now
$('qkOn').onchange = (e) => { qkOn = e.target.checked; render(); };
$('fillOn').onchange = (e) => { fillOn = e.target.checked; if (!fillOn) contract = null; render(); };
$('dbbOn').onchange = (e) => { dbbOn = e.target.checked; setKreek(); };
$('c50On').onchange = (e) => { c50On = e.target.checked; setKreek(); };
$('dzReset').onclick = () => { dz = newDozen(); $('set').close(); render(); };

// first run: ask the mode, then kreek; remembered until changed in settings
function intro(step) {
  const s = t(), d = $('intro');
  $('introNote').textContent = s.introNote;
  if (step === 1) {
    $('introT').textContent = s.modeQ; $('introA').textContent = s.modeDozen(dzTo); $('introB').textContent = s.modeCent;
    $('introA').onclick = () => { mode = 'dozen'; intro(2); };
    $('introB').onclick = () => { mode = 'cent'; intro(2); };
  } else {
    $('introT').textContent = s.kreekQ; $('introA').textContent = s.withKreek(kreekVal); $('introB').textContent = s.noKreek;
    const done = (on) => { kreekOn = on; if (!state.rounds.length) state = fresh(); d.close(); render(); };
    // with kreek: show its value (default 26), editable, then start
    $('introA').onclick = () => {
      $('introK').hidden = false; $('introValL').textContent = s.kreekValL;
      $('introVal').value = kreekVal; $('introGo').textContent = s.start; $('introVal').focus();
    };
    const go = (e) => {
      e?.preventDefault();
      const v = Number($('introVal').value);
      if (Number.isInteger(v) && v > 0 && v < 100) kreekVal = v;
      done(true);
    };
    $('introGo').onclick = go; $('introF').onsubmit = go;
    $('introB').onclick = () => done(false);
  }
  d.addEventListener('cancel', (ev) => ev.preventDefault()); // must answer
  if (!d.open) d.showModal();
}

// Overview: pinch in on the sheet = see all hundreds (sheet smaller, dock slides away); pinch out / tap / back = entry mode
const app = document.querySelector('.app'), dock = document.querySelector('.dock');
function setOv(on, idx = null) {
  if (on === ov) return;
  ov = on; tgt = on ? null : idx; lastToggle = performance.now();
  const h = dock.scrollHeight;
  app.style.setProperty('--dh', h + 'px'); void app.offsetHeight;
  app.classList.toggle('ov', on); dock.inert = on; $('ovBack').hidden = !on;
  if (on) document.activeElement?.blur();
  app.style.setProperty('--dh', on ? '0px' : h + 'px');
  if (!on) setTimeout(() => !ov && app.style.removeProperty('--dh'), 320);
  if (on) { $('sheet').scrollLeft = 0; fitOv(); setTimeout(fitOv, 320); } else { requestAnimationFrame(toEnd); setTimeout(() => !ov && toEnd(), 320); }
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) $('sin').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'cubic-bezier(0.22,1,0.36,1)' });
}
let lastToggle = 0;
{
  const sh = $('sheet'), dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  let d0 = 0, lp = 0, p0 = null, last = null, held = false; // held: overview shown only while the finger stays down
  const stopLp = () => { clearTimeout(lp); lp = 0; };
  sh.addEventListener('touchstart', (e) => {
    d0 = e.touches.length === 2 ? dist(e) : 0; stopLp();
    if (e.touches.length !== 1) { p0 = null; return; }
    const t = e.touches[0]; p0 = { x: t.clientX, y: t.clientY, ov, tap: !!e.target.closest('.r.tap') };
    if (!ov) lp = setTimeout(() => { lp = 0; p0 = null; held = true; setOv(true); }, 450); // press and hold = overview until released
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (p0 && e.touches.length === 1 && Math.hypot(e.touches[0].clientX - p0.x, e.touches[0].clientY - p0.y) > 10) { stopLp(); p0 = null; }
    if (!d0 || e.touches.length !== 2) return;
    const r = dist(e) / d0;
    if (r < 0.8 && !ov) { setOv(true); d0 = 0; } else if (r > 1.25 && ov) { setOv(false); d0 = 0; }
  }, { passive: true });
  const release = () => { if (held) { held = false; setOv(false); } };
  sh.addEventListener('touchend', (e) => {
    stopLp();
    if (held && !e.touches.length) return release();
    if (!p0 || e.touches.length) return;
    const now = performance.now(), q = p0; p0 = null;
    // double-tap toggles (entry → overview; in overview the first tap already left it, so only count taps that began in entry)
    if (last && now - last.t < 300 && !last.ov && !q.ov && !q.tap && Math.hypot(q.x - last.x, q.y - last.y) < 30) { last = null; setOv(true); }
    else last = { t: now, x: q.x, y: q.y, ov: q.ov };
  }, { passive: true });
  sh.addEventListener('touchcancel', () => { stopLp(); p0 = null; release(); }, { passive: true });
  sh.addEventListener('contextmenu', (e) => e.preventDefault());
  // overview: tap a hundred = open it in entry mode; tap empty paper = back to the current hundred
  sh.addEventListener('click', (e) => {
    if (performance.now() - lastToggle < 500) { e.stopPropagation(); e.preventDefault(); return; } // the click that ends a long-press / double-tap
    if (!ov) return;
    e.stopPropagation(); e.preventDefault();
    const sec = e.target.closest('.sin>section');
    setOv(false, sec ? [...$('sin').children].indexOf(sec) : null);
  }, true);
  $('ovBack').onclick = () => setOv(false);
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault()); // iOS pinch-zoom
}

new ResizeObserver(() => { if (ov) fitOv(); else toEnd(); }).observe($('sheet'));
render();
if (!mode) intro(1);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
