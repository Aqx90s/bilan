import { CONTRACTS, SUITS, addRound, autofill, mashaWin, validSums, newMatch, totals, undo, winner } from './logic.js';
import { STRINGS } from './strings.js';

const KEY = 'belote-mr-v1';
const $ = (id) => document.getElementById(id);
const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
let lang = saved?.lang || 'ar';
let state = saved?.state || newMatch();
let contract = null, coinche = false, msg = '';
const t = () => STRINGS[lang];
const persist = () => localStorage.setItem(KEY, JSON.stringify({ lang, state }));
const num = (el) => (el.value === '' ? NaN : Number(el.value));

// On save: if only one score is typed, fill the other from the contract's total.
function fillEmpty() {
  const n = $('nous'), e = $('eux');
  if ((n.value === '') === (e.value === '')) return true;
  const [from, to] = n.value === '' ? [e, n] : [n, e];
  const v = autofill(num(from), contract, coinche);
  if (v === null) return false;
  to.value = v;
  return true;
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
  $('cbtns').replaceChildren(...[null, ...CONTRACTS].map((c) => {
    const b = document.createElement('button');
    b.textContent = c ? s[c] : s.none;
    b.className = 'chip' + (c === contract ? ' on' : '') + (c && SUITS.includes(c) ? ' suit' : '');
    b.onclick = () => { contract = c; render(); };
    return b;
  }));
  $('tribes').textContent = `${s.tribes}: ${SUITS.map((c) => s[c]).join(' · ')}`;
  $('coinche').textContent = s.coinche;
  $('coinche').className = 'chip' + (coinche ? ' on' : '');
  $('save').textContent = s.save; $('save').disabled = !!w;
  $('msg').textContent = msg;
  const tie = !w && tot.nous >= 100 && tot.nous === tot.eux;
  $('banner').textContent = w ? s.wins(s[w]) : tie ? s.tie : '';
  $('banner').hidden = !(w || tie);
  $('undo').textContent = s.undo; $('masha').textContent = s.masha; $('newm').textContent = s.newMatch;
  $('histT').textContent = s.rounds;
  $('hist').replaceChildren(...(state.rounds.length ? state.rounds.map((r, i) => {
    const li = document.createElement('li');
    const tag = [r.contract && s[r.contract], r.coinche && s.coinche].filter(Boolean).join(' + ');
    li.textContent = `${s.round} ${i + 1}: ${s.nous} ${r.nous} - ${r.eux} ${s.eux}${tag ? ` (${tag})` : ''}`;
    return li;
  }) : [Object.assign(document.createElement('li'), { textContent: s.noRounds })]));
  $('setT').textContent = s.settings; $('langL').textContent = s.language; $('setClose').textContent = s.close;
  $('pickT').textContent = s.mashaPick; $('pickCancel').textContent = s.cancel;
  $('pickNous').textContent = s.nous; $('pickEux').textContent = s.eux;
  $('lang').replaceChildren(...Object.entries(STRINGS).map(([k, v]) => new Option(v.name, k, false, k === lang)));
  persist();
}

for (const id of ['nous', 'eux']) {
  $(id).addEventListener('input', () => { msg = ''; $('msg').textContent = ''; });
}
$('coinche').onclick = () => { coinche = !coinche; render(); };
$('save').onclick = () => {
  if (!winner(state) && !fillEmpty()) { msg = contract ? t().sumMsg(num($($('nous').value === '' ? 'eux' : 'nous')), validSums(contract, coinche)) : t().fillBoth; return render(); }
  const o = addRound(state, { nous: num($('nous')), eux: num($('eux')), contract, coinche });
  if (o.error) { msg = o.error === 'capot' ? t().capotMsg(o.sum) : o.error === 'sum' ? t().sumMsg(o.sum, o.valid) : ''; return render(); }
  state = o.state; msg = ''; $('nous').value = $('eux').value = ''; render();
};
$('undo').onclick = () => { state = undo(state); render(); };
// second tap confirms (confirm() is blocked in embedded viewers)
let armed = 0;
$('newm').onclick = (e) => {
  if (Date.now() - armed < 3000) { armed = 0; state = newMatch(); render(); return; }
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

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
