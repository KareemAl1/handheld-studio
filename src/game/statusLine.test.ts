import { describe, expect, it } from 'vitest';
import { statusLine } from './statusLine';
import type { GameSummary } from './session';

const run = (score: number, best: number, extra: Partial<GameSummary> = {}): GameSummary =>
  ({ phase: 'running', score, best, lane: 1, newBest: false, ...extra });

describe('statusLine', () => {
  it('keeps the plain instructions when there is no best yet', () => {
    expect(statusLine(run(0, 0), true)).toBe('Collect signals. Dodge obstacles.');
    expect(statusLine(run(3, 0), true)).toBe('Collect signals. Dodge obstacles.');
  });

  it('counts down to beating the best, then calls the tie and the pass', () => {
    expect(statusLine(run(0, 5), true)).toBe('6 more to beat your best.');
    expect(statusLine(run(4, 5), true)).toBe('2 more to beat your best.');
    expect(statusLine(run(5, 5), true)).toBe('Tied with your best. One more!');
    expect(statusLine(run(6, 5), true)).toBe('Past your best. Keep going.');
  });

  it('keeps the existing lines for every other phase', () => {
    expect(statusLine(run(0, 5), false)).toBe('Framing the screen…');
    expect(statusLine(run(0, 5, { phase: 'ready' }), true)).toBe('Ready when you are.');
    expect(statusLine(run(2, 5, { phase: 'paused' }), true)).toBe('Paused. Resume when you’re ready.');
    expect(statusLine(run(7, 7, { phase: 'over', newBest: true }), true)).toBe('New best! Another run?');
    expect(statusLine(run(2, 7, { phase: 'over' }), true)).toBe('Game over. Another run?');
  });
});
