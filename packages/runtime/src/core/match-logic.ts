import type { MatchSpec } from '@ai-game-factory/gdl';

export interface MatchCard {
  uid: number;
  pairIndex: number;
  side: 'a' | 'b';
  text: string;
  flipped: boolean;
  matched: boolean;
}

export interface MatchState {
  mode: 'memory' | 'pairs';
  cards: MatchCard[];
  selectedUids: number[];
  moves: number;
  matchedPairs: number;
  totalPairs: number;
  score: number;
  remainingSeconds: number | null;
  finished: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function createMatchState(spec: MatchSpec, locale = 'en', doShuffle = true): MatchState {
  const rawCards: MatchCard[] = [];
  let uid = 0;

  spec.content.pairs.forEach((pair, pairIndex) => {
    const textA = typeof pair.a === 'string' ? pair.a : (pair.a[locale] ?? Object.values(pair.a)[0] ?? '');
    const textB = typeof pair.b === 'string' ? pair.b : (pair.b[locale] ?? Object.values(pair.b)[0] ?? '');
    rawCards.push({
      uid: uid++,
      pairIndex,
      side: 'a',
      text: textA,
      flipped: spec.mechanic.params.mode === 'pairs',
      matched: false,
    });
    rawCards.push({
      uid: uid++,
      pairIndex,
      side: 'b',
      text: textB,
      flipped: spec.mechanic.params.mode === 'pairs',
      matched: false,
    });
  });

  return {
    mode: spec.mechanic.params.mode,
    cards: doShuffle ? shuffle(rawCards) : rawCards,
    selectedUids: [],
    moves: 0,
    matchedPairs: 0,
    totalPairs: spec.content.pairs.length,
    score: 0,
    remainingSeconds: spec.mechanic.params.timeLimitSeconds ?? null,
    finished: spec.content.pairs.length === 0,
  };
}

export function selectMatchCard(
  state: MatchState,
  spec: MatchSpec,
  uid: number,
): { state: MatchState; matchedNow: boolean; mismatchNow: boolean } {
  if (state.finished) return { state, matchedNow: false, mismatchNow: false };
  const target = state.cards.find((c) => c.uid === uid);
  if (!target || target.matched || state.selectedUids.includes(uid)) {
    return { state, matchedNow: false, mismatchNow: false };
  }

  if (state.selectedUids.length >= 2) {
    return { state, matchedNow: false, mismatchNow: false };
  }

  const nextCards = state.cards.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
  const nextSelected = [...state.selectedUids, uid];

  if (nextSelected.length < 2) {
    return {
      state: { ...state, cards: nextCards, selectedUids: nextSelected },
      matchedNow: false,
      mismatchNow: false,
    };
  }

  const first = nextCards.find((c) => c.uid === nextSelected[0])!;
  const second = nextCards.find((c) => c.uid === nextSelected[1])!;
  const isMatch = first.pairIndex === second.pairIndex && first.side !== second.side;
  const moves = state.moves + 1;

  if (isMatch) {
    const updatedCards = nextCards.map((c) =>
      c.uid === first.uid || c.uid === second.uid ? { ...c, matched: true, flipped: true } : c,
    );
    const matchedPairs = state.matchedPairs + 1;
    const finished = matchedPairs >= state.totalPairs;
    return {
      state: {
        ...state,
        cards: updatedCards,
        selectedUids: [],
        moves,
        matchedPairs,
        score: state.score + spec.scoring.pointsPerCorrect,
        finished,
      },
      matchedNow: true,
      mismatchNow: false,
    };
  }

  return {
    state: {
      ...state,
      cards: nextCards,
      selectedUids: nextSelected,
      moves,
    },
    matchedNow: false,
    mismatchNow: true,
  };
}

export function clearMismatchedSelection(state: MatchState): MatchState {
  if (state.selectedUids.length < 2) return state;
  const nextCards = state.cards.map((c) => {
    if (c.matched) return c;
    return state.mode === 'memory' ? { ...c, flipped: false } : c;
  });
  return {
    ...state,
    cards: nextCards,
    selectedUids: [],
  };
}

