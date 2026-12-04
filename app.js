import { CONTRACTS, SUITS, addRound, newDozen, recordWin, dozenWinner, fillOther, capotMarkable, toggleCapot, endMatch, tisaDelta, applyDelta, other, validSums, newMatch, totals, undo, winner } from './logic.js';
import { STRINGS } from './strings.js';

const KEY = 'belote-mr-v1';
const $ = (id) => document.getElementById(id);
const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
let lang = saved?.lang || 'ar';
// kreek setting: on by default at 26
let kreekOn = saved?.kreekOn ?? true, kreekVal = saved?.kreekVal ?? 26;
const kreek = () => (kreekOn ? kreekVal : 0);
let state = saved?.state || newMatch(kreek());
let mode = saved?.mode ?? null; // null = first run, ask
let dz = saved?.dz || newDozen();
let tisaType = saved?.tisaType ?? 'p2m2', tisaCont = saved?.tisaCont ?? true;
// hundred: after a tisa, add its points only (true) or end the hundred (false); asked on the first tisa
let centPts = saved?.centPts ?? true, centAsked = saved?.centAsked ?? false;
let tisaAsked = saved?.tisaAsked ?? false; // dozen: ask the tisa rules on the first tisa
// DBB and the 50 rule: on by default, only apply with no kreek (السوداء)
// dbbOn2: the old default was off, start everyone on the new default
let dbbOn = saved?.dbbOn2 ?? true, c50On = saved?.c50On ?? true;
const black = () => kreek() === 0;
// DBB: always possible in the dozen; in the hundred only without kreek
const dbbFlag = () => dbbOn && (mode === 'dozen' || black());
const fresh = () => newMatch(kreek(), dbbFlag(), c50On && black());
let prev = null; // last finished hundred in the dozen, for undo
if (!saved?.state) state = fresh();
let contract = null, msg = '';
const t = () => STRINGS[lang];
const persist = () => localStorage.setItem(KEY, JSON.stringify({ lang, state, kreekOn, kreekVal, mode, dz, tisaType, tisaCont, dbbOn2: dbbOn, c50On, tisaAsked, centPts, centAsked }));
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

function render() {
  const s = t();
  document.documentElement.lang = lang;
  document.documentElement.dir = s.dir;
  const tot = totals(state), w = winner(state);
  $('scoreNous').textContent = tot.nous; $('scoreEux').textContent = tot.eux;
  $('lblNous').textContent = $('inNousL').textContent = s.nous;
  $('lblEux').textContent = $('inEuxL').textContent = s.eux;
  $('ctLabel').textContent = s.contract;
  $('cbtns').replaceChildren(...CONTRACTS.map((c) => {
    const b = document.createElement('button');
    b.textContent = s[c];
    b.className = 'chip' + (c === contract ? ' on' : '');
    b.onclick = () => { contract = contract === c ? null : c; render(); }; // tap again = no contract
    return b;
  }));
  $('save').textContent = s.save; $('save').disabled = !!w;
  $('msg').textContent = msg;
  const tie = !w && tot.nous >= 100 && tot.nous === tot.eux;
  const pend = !w && state.tisa;
  $('banner').textContent = w ? s.wins(w) : tie ? s.tie : pend ? s.tisaPending(s[state.tisa.team]) : '';
  $('banner').hidden = !(w || tie || pend);
  const dzw = mode === 'dozen' && dozenWinner(dz);
  $('dzLine').hidden = mode !== 'dozen';
  $('dzLine').textContent = dzw ? s.dzWins(s[dzw]) : `${s.dozen}: ${s.nous} ${dz.nous} - ${dz.eux} ${s.eux}`;
  $('undo').textContent = s.undo; $('tisa').textContent = s.tisa;
  $('tisa').disabled = !!w || !!state.tisa;
  $('kabta').textContent = s.kabta; $('kabta').disabled = !!w;
  renderDeal(s, w);
  $('newm').textContent = mode === 'dozen' && w && !dzw ? s.nextMatch : s.newMatch;
  $('modeL').textContent = s.modeL; $('dzReset').textContent = s.dzReset; $('dzReset').hidden = mode !== 'dozen';
  $('mode').replaceChildren(new Option(s.modeCent, 'cent', false, mode !== 'dozen'), new Option(s.modeDozen, 'dozen', false, mode === 'dozen'));
  $('histT').textContent = s.rounds;
  $('hist').replaceChildren(...(state.rounds.length ? state.rounds.map((r, i) => {
    const li = document.createElement('li');
    const tag = [r.contract && s[r.contract], r.coinche && s.coinche, r.capot && s.capotTag].filter(Boolean).join(' + ');
    li.textContent = `${s.round} ${i + 1}: ${s.nous} ${r.nous} - ${r.eux} ${s.eux}${tag ? ` (${tag})` : ''}`;
    if (capotMarkable(r)) { li.className = 'tap'; li.onclick = () => askCapot(i); } // shortcut: dotted underline until the redesign shows it better
    return li;
  }) : [Object.assign(document.createElement('li'), { textContent: s.noRounds })]));
  $('setT').textContent = s.settings; $('langL').textContent = s.language; $('setClose').textContent = s.close;
  $('pickT').textContent = s.tisaPick; $('pickCancel').textContent = s.cancel;
  $('askT').textContent = s.askContract; $('askSuit').textContent = s.suit; $('askSan').textContent = s.santou; $('askCancel').textContent = s.cancel;
  $('pickNous').textContent = s.nous; $('pickEux').textContent = s.eux;
  $('kreekL').textContent = s.kreek; $('kreekOn').checked = kreekOn; $('kreekVal').value = kreekVal; $('kreekVal').hidden = !kreekOn; // value field only when kreek is on
  $('tisaTypeL').textContent = s.tisaTypeL; $('tisaTypeL').hidden = $('tisaType').hidden = mode !== 'dozen';
  $('tisaType').replaceChildren(new Option(s.p2m2, 'p2m2', false, tisaType === 'p2m2'), new Option(s.p7, 'p7', false, tisaType === 'p7'));
  $('tisaContL').textContent = mode === 'dozen' ? s.tisaContDozen : s.tisaContCent; $('tisaCont').checked = mode === 'dozen' ? tisaCont : centPts;
  $('dbbL').textContent = s.dbb + s.dbbNote2; $('dbbOn').checked = dbbOn;
  $('c50L').textContent = s.c50 + s.dbbNote; $('c50On').checked = c50On;
  $('lang').replaceChildren(...Object.entries(STRINGS).map(([k, v]) => new Option(v.name, k, false, k === lang)));
  persist();
}

for (const id of ['nous', 'eux']) {
  $(id).addEventListener('input', () => { msg = ''; $('msg').textContent = ''; });
  // keyboard Done = add the round (asks the contract when needed)
  // each field sits in its own <form> so Android shows Done (not Next); Done submits it
  $(id).form.addEventListener('submit', (e) => { e.preventDefault(); $(id).blur(); save(contract); });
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
  const f = winner(state) ? 'ok' : fillEmpty(c);
  if (f === 'ask') return $('ask').showModal();
  if (f === 'bad') { msg = c ? t().sumMsg(num($($('nous').value === '' ? 'eux' : 'nous')), validSums(c, false)) : t().fillBoth; return render(); }
  const r = { nous: num($('nous')), eux: num($('eux')) };
  const coinche = r.nous + r.eux === 32 || r.nous + r.eux === 52; // the total tells a coinche
  const o = addRound(state, { ...r, contract: c, coinche });
  if (o.error) { msg = o.error === 'capot' ? t().capotMsg(o.sum) : o.error === 'sum' ? t().sumMsg(o.sum, o.valid) : ''; return render(); }
  done(o.state);
}
function done(st) {
  state = st; msg = ''; $('nous').value = $('eux').value = '';
  if (mode === 'dozen' && winner(state)) return advance(); // dozen moves on at once
  render();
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
      const o = addRound(state, { nous: team === 'nous' ? p : 0, eux: team === 'eux' ? p : 0, contract: c, coinche: co, capot: true });
      if (!o.error) done(o.state);
    };
    return b;
  }));
}
$('kabta').onclick = () => {
  const s = t();
  $('kbT').textContent = s.kbQ; $('kbCancel').textContent = s.cancel;
  $('kbTeams').replaceChildren(...['nous', 'eux'].map((team) => Object.assign(document.createElement('button'), { className: 'chip', textContent: s[team], onclick: () => kbTeam(team) })));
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
  if (mode === 'dozen' && prev && !state.rounds.length && !state.tisa) { ({ state, dz } = prev); prev = null; state = undo(state); msg = ''; return render(); }
  state = undo(state); render();
};
$('newm').onclick = (e) => {
  // dozen: a finished hundred goes to the winner's tally, one tap
  const w = winner(state);
  if (mode === 'dozen' && w && !dozenWinner(dz)) return advance();
  // finished: start at once; mid-game: confirm in a centred dialog
  if (w || !state.rounds.length) { state = w ? after(w) : fresh(); return render(); }
  const s = t();
  $('cfT').textContent = s.newMatch + (s.dir === 'rtl' ? '؟' : '?'); $('cfMsg').textContent = s.confirmNew;
  $('cfYes').textContent = s.yesNew; $('cfNo').textContent = s.cancel;
  $('cfYes').onclick = () => { $('cf').close(); state = fresh(); render(); };
  $('cfNo').onclick = () => $('cf').close();
  $('cf').showModal();
};
// dozen: credit the finished hundred and start the next one
function advance() {
  const w = winner(state), ts = state.tisa;
  if (dozenWinner(dz)) return render();
  if (ts && w !== ts.team && ts.type === 'p7') return askP7(ts.team); // scorer chooses +6/+0 or +7/+1
  prev = { state, dz };
  dz = ts ? applyDelta(dz, ts.team, tisaDelta(ts.type, w === ts.team)) : recordWin(dz, w);
  state = after(w); msg = t().wins(w); render();
}
$('tisa').onclick = () => (mode === 'dozen' && !tisaAsked ? askTisaRules() : $('pick').showModal());
// first tisa in the dozen: rule, then continue or stop; saved to settings
function askTisaRules() {
  const s = t(), d = $('intro');
  $('introK').hidden = true; $('introNote').textContent = s.tisaNote;
  $('introT').textContent = s.tisaTypeQ; $('introA').textContent = s.p2m2; $('introB').textContent = s.p7;
  const step2 = (type) => {
    tisaType = type;
    $('introT').textContent = s.tisaContQ; $('introA').textContent = s.yesCont; $('introB').textContent = s.noStop;
    const fin = (cont) => { tisaCont = cont; tisaAsked = true; d.close(); render(); $('pick').showModal(); };
    $('introA').onclick = () => fin(true); $('introB').onclick = () => fin(false);
  };
  $('introA').onclick = () => step2('p2m2'); $('introB').onclick = () => step2('p7');
  d.showModal();
}
function tisaBy(team) {
  $('pick').close();
  if (mode !== 'dozen') return centTisa(team);
  if (!tisaCont) { prev = { state, dz }; dz = applyDelta(dz, team, tisaDelta(tisaType, null)); state = after(team); }
  else state = { ...state, tisa: { team, type: tisaType, at: state.rounds.length } };
  render();
}
// hundred: first time ask the agreement; then end the hundred, or add the tisa's points
function centTisa(team) {
  const s = t(), d = $('intro');
  if (!centAsked) {
    $('introK').hidden = true; $('introNote').textContent = s.tisaNote;
    $('introT').textContent = s.centQ; $('introA').textContent = s.centPtsA; $('introB').textContent = s.centEndB;
    const fin = (pts) => { centPts = pts; centAsked = true; d.close(); centTisa(team); };
    $('introA').onclick = () => fin(true); $('introB').onclick = () => fin(false);
    return d.showModal();
  }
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
  const pick = (c) => { prev = { state, dz }; dz = applyDelta(dz, maker, tisaDelta('p7', false, c)); state = after(other(maker)); $('p7').close(); render(); };
  $('p7A').onclick = () => pick('a'); $('p7B').onclick = () => pick('b');
  $('p7').showModal();
}
$('pickCancel').onclick = () => $('pick').close();
$('gear').onclick = () => $('set').showModal();
$('setClose').onclick = () => $('set').close();
$('lang').onchange = (e) => { lang = e.target.value; render(); };
// Dealer arrow. Seats on screen: 0 bottom (the scorer, نحن), 1 right (هومه), 2 top (نحن), 3 left (هومه).
// The deal passes to the right after every round: bottom -> right -> top -> left.
// state.deal = seat that dealt round 1; state.after = winner of the last hundred (they choose the dealer).
const SEAT_TEAM = ['nous', 'eux', 'nous', 'eux'];
const after = (w) => ({ ...fresh(), after: w });
function renderDeal(s, w) {
  const set = state.deal != null, n = state.rounds.length;
  const cur = set ? (((state.deal + n) % 4) + 4) % 4 : null;
  const choosing = !set && state.after && !n; // the winners pick which of them deals
  for (const b of $('deal').querySelectorAll('button[data-seat]')) {
    const seat = Number(b.dataset.seat);
    b.textContent = s[SEAT_TEAM[seat]];
    b.className = seat === cur ? 'on' : choosing && SEAT_TEAM[seat] === state.after ? 'pick' : '';
    b.disabled = !!w || (choosing && SEAT_TEAM[seat] !== state.after);
  }
  // keep turning the same way: one quarter turn per round
  $('arrow').style.transform = `rotate(${set ? -90 * (state.deal + n) : 0}deg)`;
  $('arrow').className = set ? '' : 'off';
  $('dealMsg').textContent = w ? '' : set ? s.dealNow : choosing ? s.dealWin(s[state.after]) : s.dealQ;
}
// tap the arrow: the deal moves to the next player on the right (a skipped or swapped deal)
$('arrow').onclick = () => { state = { ...state, deal: state.deal == null ? -state.rounds.length : state.deal + 1 }; render(); };
for (const b of $('deal').querySelectorAll('button[data-seat]')) {
  // tap a seat: that player deals now (also fixes a mistake mid-hundred)
  b.onclick = () => { state = { ...state, deal: (((Number(b.dataset.seat) - state.rounds.length) % 4) + 4) % 4 }; render(); };
}

// kreek change applies to the current match too
const setKreek = () => { state = { ...state, kreek: kreek(), dbb: dbbFlag(), c50: c50On && black() }; render(); };
$('kreekOn').onchange = (e) => { kreekOn = e.target.checked; setKreek(); };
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
$('dbbOn').onchange = (e) => { dbbOn = e.target.checked; setKreek(); };
$('c50On').onchange = (e) => { c50On = e.target.checked; setKreek(); };
$('dzReset').onclick = () => { dz = newDozen(); $('set').close(); render(); };

// first run: ask the mode, then kreek; remembered until changed in settings
function intro(step) {
  const s = t(), d = $('intro');
  $('introNote').textContent = s.introNote;
  if (step === 1) {
    $('introT').textContent = s.modeQ; $('introA').textContent = s.modeDozen; $('introB').textContent = s.modeCent;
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

render();
if (!mode) intro(1);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
