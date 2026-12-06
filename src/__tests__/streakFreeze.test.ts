import { describe, expect, it } from 'vitest';
import { applyLoginStreakFreeze, FREEZE_WINDOW_MS } from '../engine/streakEngine';

const T0 = new Date('2026-11-20T09:00:00Z');

describe('applyLoginStreakFreeze (24h login protection window)', () => {
  it('first-ever login: nothing consumed, a fresh 24h window starts', () => {
    const r = applyLoginStreakFreeze(undefined, T0, 2);
    expect(r).toMatchObject({ consumedFreezes: 0, remainingFreezes: 2 });
    expect(new Date(r.protectedUntil).getTime() - T0.getTime()).toBe(FREEZE_WINDOW_MS);
  });

  it('returning within 24h: no freeze spent, window simply restarts', () => {
    const previous = new Date(T0.getTime() - 5 * 60 * 60 * 1000).toISOString(); // 5h ago
    const r = applyLoginStreakFreeze(previous, T0, 2);
    expect(r).toMatchObject({ consumedFreezes: 0, remainingFreezes: 2 });
  });

  it('exactly one missed 24h window consumes exactly one freeze', () => {
    const previous = new Date(T0.getTime() - 30 * 60 * 60 * 1000).toISOString(); // 30h ago -> 1 full window elapsed
    const r = applyLoginStreakFreeze(previous, T0, 2);
    expect(r).toMatchObject({ consumedFreezes: 1, remainingFreezes: 1 });
  });

  it('caps consumption at the freezes actually available — it never goes negative', () => {
    const previous = new Date(T0.getTime() - 4 * FREEZE_WINDOW_MS).toISOString(); // 4 full windows missed
    const r = applyLoginStreakFreeze(previous, T0, 1);
    expect(r).toMatchObject({ consumedFreezes: 1, remainingFreezes: 0 });
  });

  it('with zero freezes available, nothing is consumed (the gap is left for the normal streak check to break on)', () => {
    const previous = new Date(T0.getTime() - 2 * FREEZE_WINDOW_MS).toISOString();
    const r = applyLoginStreakFreeze(previous, T0, 0);
    expect(r).toMatchObject({ consumedFreezes: 0, remainingFreezes: 0 });
  });
});
