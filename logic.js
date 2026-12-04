// Pure scoring logic for Mauritanian Belote. No DOM.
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
  if (contract) return autofill(typed, contract, coinche);
  if (!isInt(typed)) return null;
  return ALONE_ZERO.includes(typed) ? 0 : undefined;
}

// kreek: points both teams start the match with (0 = off)
export const newMatch = (kreek = 0) => ({ rounds: [], masha: null, kreek });

export function totals(state) {
  return state.rounds.reduce(
    (t, r) => ({ nous: t.nous + r.nous, eux: t.eux + r.eux }),
    { nous: state.kreek || 0, eux: state.kreek || 0 }
  );
}

// 'nous' | 'eux' | null. Masha wins at once; else >=100 rules (tie keeps playing).
export function winner(state) {
  if (state.masha) return state.masha;
  const { nous, eux } = totals(state);
  if (nous < TARGET && eux < TARGET) return null;
  if (nous === eux) return null;
  return nous > eux ? 'nous' : 'eux';
}

// Returns {state, error?}; invalid or finished match leaves state unchanged.
export function addRound(state, { nous, eux, contract = null, coinche = false }) {
  if (winner(state)) return { state, error: 'finished' };
  const v = validateRound({ nous, eux, contract, coinche });
  if (!v.ok) return { state, error: v.capotBad ? 'capot' : 'sum', sum: v.sum, valid: v.valid };
  const round = { nous, eux, contract, coinche: !!coinche };
  return { state: { ...state, rounds: [...state.rounds, round] } };
}

export function mashaWin(state, team) {
  return winner(state) ? state : { ...state, masha: team };
}

// Dozen mode: tally of won matches (البلانات), first to 12 wins.
export const newDozen = () => ({ nous: 0, eux: 0 });
export const recordWin = (dz, team) => ({ ...dz, [team]: dz[team] + 1 });
export const dozenWinner = (dz) => (dz.nous >= DOZEN ? 'nous' : dz.eux >= DOZEN ? 'eux' : null);

// Undo: clears مسحة first, otherwise removes the last round.
export function undo(state) {
  if (state.masha) return { ...state, masha: null };
  return { ...state, rounds: state.rounds.slice(0, -1) };
}
