// The battle card's hooks (BattleCard, BattleEvents, BattleAftermath): a leader's scores, and a change to
// the battle with its armies, saved on the saga.

import type { Army, Battle, BattleLeader } from '../../engine/armyTypes';
import { enteredScores, sheetScores, type LeaderScores } from '../../engine/battlefield';
import { deriveCharacter } from '../../engine/character/derive';
import type { Character, Saga } from '../../engine/types';
import { useGameData, useSagaCharacters } from '../../store/hooks';
import { useStore } from '../../store/store';

/** A leader's scores: from their sheet, or as entered. */
export function useLeaderScores(saga: Saga) {
  const chars = useSagaCharacters(saga.id);
  const data = useGameData(saga);
  return (l: BattleLeader): { scores: LeaderScores; c?: Character } => {
    const c = l.characterId ? chars.find((x) => x.id === l.characterId) : undefined;
    return c ? { scores: sheetScores(deriveCharacter(c, data, saga.houseRules)), c } : { scores: enteredScores(l) };
  };
}

/** Change the battle on the saga, with its armies. */
export function useBattleChange(sagaId: string, battleId: string) {
  const updateSaga = useStore((s) => s.updateSaga);
  return (fn: (b: Battle, armies: Army[], s: Saga) => void) =>
    updateSaga(sagaId, (s) => {
      const b = s.battles?.find((x) => x.id === battleId);
      if (b) fn(b, (s.armies ??= []), s);
    });
}
