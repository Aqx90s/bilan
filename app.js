import { CONTRACTS, SUITS, addRound, newDozen, recordWin, dozenWinner, fillOther, mashaWin, validSums, newMatch, totals, undo, winner } from './logic.js';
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
let contract = null, coinche = false, msg = '';
const t = () => STRINGS[lang];
const persist = () => localStorage.setItem(KEY, JSON.stringify({ lang, state, kreekOn, kreekVal, mode, dz }));
const num = (el) => (el.value === '' ? NaN : Number(el.value));

// On save: if only one score is typed, fill the other from the contract's total.
// returns 'ok' | 'ask' (contract unknown) | 'bad'
function fillEmpty(c) {
  const n = $('nous'), e = $('eux');
  if ((n.value === '') === (e.value === '')) return 'ok';
  const [from, to] = n.value === '' ? [e, n] : [n, e];
  const v = fillOther(num(from), c, coinche);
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
  $('coinche').textContent = s.coinche;
  $('coinche').className = 'chip' + (coinche ? ' on' : '');
  $('save').textContent = s.save; $('save').disabled = !!w;
  $('msg').textContent = msg;
  const tie = !w && tot.nous >= 100 && tot.nous === tot.eux;
  $('banner').textContent = w ? s.wins(s[w]) : tie ? s.tie : '';
  $('banner').hidden = !(w || tie);
  const dzw = mode === 'dozen' && dozenWinner(dz);
  $('dzLine').hidden = mode !== 'dozen';
  $('dzLine').textContent = dzw ? s.dzWins(s[dzw]) : `${s.dozen}: ${s.nous} ${dz.nous} - ${dz.eux} ${s.eux}`;
  $('undo').textContent = s.undo; $('masha').textContent = s.masha;
  $('newm').textContent = mode === 'dozen' && w && !dzw ? s.nextMatch : s.newMatch;
  $('modeL').textContent = s.modeL; $('dzReset').textContent = s.dzReset; $('dzReset').hidden = mode !== 'dozen';
  $('mode').replaceChildren(new Option(s.modeCent, 'cent', false, mode !== 'dozen'), new Option(s.modeDozen, 'dozen', false, mode === 'dozen'));
  $('histT').textContent = s.rounds;
  $('hist').replaceChildren(...(state.rounds.length ? state.rounds.map((r, i) => {
    const li = document.createElement('li');
    const tag = [r.contract && s[r.contract], r.coinche && s.coinche].filter(Boolean).join(' + ');
    li.textContent = `${s.round} ${i + 1}: ${s.nous} ${r.nous} - ${r.eux} ${s.eux}${tag ? ` (${tag})` : ''}`;
    return li;
  }) : [Object.assign(document.createElement('li'), { textContent: s.noRounds })]));
  $('setT').textContent = s.settings; $('langL').textContent = s.language; $('setClose').textContent = s.close;
  $('pickT').textContent = s.mashaPick; $('pickCancel').textContent = s.cancel;
  $('askT').textContent = s.askContract; $('askSuit').textContent = s.suit; $('askSan').textContent = s.santou; $('askCancel').textContent = s.cancel;
  $('pickNous').textContent = s.nous; $('pickEux').textContent = s.eux;
  $('kreekL').textContent = s.kreek; $('kreekOn').checked = kreekOn; $('kreekVal').value = kreekVal; $('kreekVal').disabled = !kreekOn;
  $('lang').replaceChildren(...Object.entries(STRINGS).map(([k, v]) => new Option(v.name, k, false, k === lang)));
  persist();
}

for (const id of ['nous', 'eux']) {
  $(id).addEventListener('input', () => { msg = ''; $('msg').textContent = ''; });
}
$('coinche').onclick = () => { coinche = !coinche; render(); };
function save(c) {
  const f = winner(state) ? 'ok' : fillEmpty(c);
  if (f === 'ask') return $('ask').showModal();
  if (f === 'bad') { msg = c ? t().sumMsg(num($($('nous').value === '' ? 'eux' : 'nous')), validSums(c, coinche)) : t().fillBoth; return render(); }
  const o = addRound(state, { nous: num($('nous')), eux: num($('eux')), contract: c, coinche });
  if (o.error) { msg = o.error === 'capot' ? t().capotMsg(o.sum) : o.error === 'sum' ? t().sumMsg(o.sum, o.valid) : ''; return render(); }
  state = o.state; msg = ''; $('nous').value = $('eux').value = ''; render();
}
$('save').onclick = () => save(contract);
$('askSuit').onclick = () => { $('ask').close(); save('suit'); };
$('askSan').onclick = () => { $('ask').close(); save('santou'); };
$('askCancel').onclick = () => $('ask').close();
$('undo').onclick = () => { state = undo(state); render(); };
// second tap confirms (confirm() is blocked in embedded viewers)
let armed = 0;
$('newm').onclick = (e) => {
  // dozen: a finished hundred goes to the winner's tally, one tap
  const w = winner(state);
  if (mode === 'dozen' && w && !dozenWinner(dz)) { dz = recordWin(dz, w); state = newMatch(kreek()); return render(); }
  if (Date.now() - armed < 3000) { armed = 0; state = newMatch(kreek()); render(); return; }
  armed = Date.now(); const b = e.currentTarget, old = b.textContent; b.textContent = t().confirmNew;
  setTimeout(() => { if (armed) { armed = 0; b.textContent = old; } }, 3000);
};
$('masha').onclick = () => $('pick').showModal();
$('pickNous').onclick = () => { state = mashaWin(state, 'nous'); $('pick').close(); render(); };
$('pickEux').onclick = () => { state = mashaWin(state, 'eux'); $('pick').close(); render(); };
$('pickCancel').onclick = () => $('pick').close();
$('gear').onclick = () => $('set').showModal();
$('setClose').onclick = () => $('set').close();
$('lang').onchange = (e) => { lang = e.target.value; render(); };
// kreek change applies to the current match too
const setKreek = () => { state = { ...state, kreek: kreek() }; render(); };
$('kreekOn').onchange = (e) => { kreekOn = e.target.checked; setKreek(); };
$('kreekVal').onchange = (e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 0 && v < 100) kreekVal = v; setKreek(); };

$('mode').onchange = (e) => { mode = e.target.value; render(); };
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
    const done = (on) => { kreekOn = on; if (!state.rounds.length) state = newMatch(kreek()); d.close(); render(); };
    $('introA').onclick = () => done(true);
    $('introB').onclick = () => done(false);
  }
  d.addEventListener('cancel', (ev) => ev.preventDefault()); // must answer
  if (!d.open) d.showModal();
}

render();
if (!mode) intro(1);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
