// Pure scoring logic for بلان (Mauritanian Belote). No DOM.
export const SUITS = ['bik', 'kir', 'karo', 'trf'];
// UI groups: 'suit' = القبائل, 'santou' = صان / تو (old per-suit keys still score right)
export const CONTRACTS = ['suit', 'santou'];
export const ALL_SUMS = [16, 25, 26, 35, 32, 52];
export const TARGET = 100;
export const DOZEN = 12;

const isSuit = (c) => c === 'suit' || SUITS.includes(c);

// Normal round total for a contract (null if no contract).
export function roundTotal(contract, coinche) {
  if (!contract) return null;
  const base = isSuit(contract) ? 16 : 26;
  return coinche ? base * 2 : base;
}
// Capot total (25 / 35); coinche never raises it.
export const capotTotal = (contract) => (isSuit(contract) ? 25 : 35);

export function validSums(contract, coinche) {
  if (!contract) return [...ALL_SUMS];
  if (isSuit(contract)) return coinche ? [32] : [16, 25];
  return coinche ? [52] : [26, 35];
}

const isInt = (n) => Number.isInteger(n) && n >= 0;

// {nous, eux, contract, coinche} -> {ok, sum, valid}
export function validateRound({ nous, eux, contract, coinche }) {
  const valid = validSums(contract, coinche);
  if (!isInt(nous) || !isInt(eux)) return { ok: false, sum: null, valid };
  const sum = nous + eux;
  // 25 / 35 only exist as a capot: one team scored nothing
  const capotBad = (sum === 25 || sum === 35) && nous !== 0 && eux !== 0;
  return { ok: valid.includes(sum) && !capotBad, sum, valid, capotBad };
}

// Value for the other team after typing `typed`; null = don't autofill.
export function autofill(typed, contract, coinche) {
  if (!contract || !isInt(typed)) return null;
  if (!coinche && typed === capotTotal(contract)) return 0;
  const other = roundTotal(contract, coinche) - typed;
  return other >= 0 ? other : null;
}

// One score typed, no contract: these totals mean the other team got nothing.
const ALONE_ZERO = [25, 26, 32, 35, 52];
// Other team's score when only one is typed. undefined = ask the contract; null = impossible.
export function fillOther(typed, contract, coinche) {
  if (typed === 32 || typed === 52) return 0; // a coinche is never split
  if (contract) return autofill(typed, contract, coinche);
  if (!isInt(typed)) return null;
  return ALONE_ZERO.includes(typed) ? 0 : undefined;
}

// kreek: points both teams start the match with (0 = off)
// dbb: a team with 0 in both of the first two rounds loses the hundred at once
// tisa: pending تيسة while the hundred continues (dozen) {team, type, at}
// c50: a capot (25 / 35 against 0) on a team still at 50 or less ends the hundred against it
export const newMatch = (kreek = 0, dbb = false, c50 = false) => ({ rounds: [], ended: null, kreek, dbb, c50, tisa: null });
export const other = (team) => (team === 'nous' ? 'eux' : 'nous');

export function c50Loser(state) {
  if (!state.c50) return null;
  const t = { nous: 0, eux: 0 }; // c50 only runs without kreek
  for (const r of state.rounds) {
    t.nous += r.nous; t.eux += r.eux;
    const sum = r.nous + r.eux, victim = r.nous === 0 ? 'nous' : r.eux === 0 ? 'eux' : null;
    // 25 / 35 is always a capot; a coinche 32 / 52 only when marked (the team took no trick)
    if (victim && (sum === 25 || sum === 35 || r.capot) && t[victim] <= 50) return victim;
  }
  return null;
}

// A coinche 32 / 52 against 0 may be a capot: the scorer marks it by tapping the round.
export const capotMarkable = (r) => (r.nous + r.eux === 32 || r.nous + r.eux === 52) && (r.nous === 0 || r.eux === 0);
export const toggleCapot = (state, i) => ({ ...state, rounds: state.rounds.map((r, j) => (j === i ? { ...r, capot: !r.capot } : r)) });

export function dbbLoser(state) {
  const [a, b] = state.rounds;
  if (!state.dbb || !b) return null;
  return zeroStart(state, 'nous') ? 'nous' : zeroStart(state, 'eux') ? 'eux' : null;
}

// A team with 0 in both of the first two rounds never used its kreek: it loses it.
export const zeroStart = (state, team) => state.rounds.length >= 2 && state.rounds[0][team] === 0 && state.rounds[1][team] === 0;

export function totals(state) {
  const k = (team) => (zeroStart(state, team) ? 0 : state.kreek || 0);
  return state.rounds.reduce(
    (t, r) => ({ nous: t.nous + r.nous, eux: t.eux + r.eux }),
    { nous: k('nous'), eux: k('eux') }
  );
}

// 'nous' | 'eux' | null. An ended hundred (تيسة) or DBB wins at once; else >=100 rules (tie keeps playing).
export function winner(state) {
  const end = state.ended || state.masha; // masha: saved by older versions
  if (end) return end;
  const loser = dbbLoser(state) || c50Loser(state);
  if (loser) return other(loser);
  const { nous, eux } = totals(state);
  if (nous < TARGET && eux < TARGET) return null;
  if (nous === eux) return null;
  return nous > eux ? 'nous' : 'eux';
}

// Returns {state, error?}; invalid or finished match leaves state unchanged.
export function addRound(state, { nous, eux, contract = null, coinche = false, capot = false }) {
  if (winner(state)) return { state, error: 'finished' };
  const v = validateRound({ nous, eux, contract, coinche });
  if (!v.ok) return { state, error: v.capotBad ? 'capot' : 'sum', sum: v.sum, valid: v.valid };
  const round = { nous, eux, contract, coinche: !!coinche, ...(capot && { capot: true }) };
  return { state: { ...state, rounds: [...state.rounds, round] } };
}

export function endMatch(state, team) {
  return winner(state) ? state : { ...state, ended: team };
}

// Dozen mode: tally of won matches (البلانات), first to 12 wins.
export const newDozen = () => ({ nous: 0, eux: 0 });
export const recordWin = (dz, team) => ({ ...dz, [team]: dz[team] + 1 });

// تيسة in the dozen: change for the maker and the other team.
// type 'p2m2' = plus deux moins deux, 'p7' = plus sept.
// makerWon: null = hundred stopped at once; true/false = result of the continued hundred.
// choice (p7, maker lost): 'a' = +6 / +0, 'b' = +7 / +1.
export function tisaDelta(type, makerWon, choice = 'a') {
  if (type === 'p7') {
    if (makerWon === null) return { maker: 7, other: 0 };
    if (makerWon) return { maker: 8, other: 0 };
    return choice === 'b' ? { maker: 7, other: 1 } : { maker: 6, other: 0 };
  }
  if (makerWon === null) return { maker: 2, other: -2 };
  return makerWon ? { maker: 3, other: -2 } : { maker: 2, other: -1 };
}
export const applyDelta = (dz, maker, d) => ({ ...dz, [maker]: dz[maker] + d.maker, [other(maker)]: dz[other(maker)] + d.other });
export const dozenWinner = (dz, to = DOZEN) => (dz.nous >= to ? 'nous' : dz.eux >= to ? 'eux' : null);

// a hundred may hold several تيسة (array); older saves kept one object
export const tisas = (st) => (Array.isArray(st.tisa) ? st.tisa : st.tisa ? [st.tisa] : []);
// Undo: clears an ended hundred first, then a تيسة marked after the last round, else the last round.
export function undo(state) {
  if (state.ended || state.masha) return { ...state, ended: null, masha: null };
  const ts = tisas(state), last = ts[ts.length - 1];
  // a tisa typed with its round (r) goes back together with that round: one action, one undo
  if (last && last.at === state.rounds.length) return { ...state, tisa: ts.slice(0, -1), rounds: last.r ? state.rounds.slice(0, -1) : state.rounds };
  return { ...state, rounds: state.rounds.slice(0, -1) };
}
