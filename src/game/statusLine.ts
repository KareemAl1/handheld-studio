import type { GameSummary } from './session';

/**
 * The line above the score. While a run is going and there is a best to chase,
 * it counts down to it, then says when you have passed it.
 */
export function statusLine({ phase, score, best, newBest }: GameSummary, ready: boolean): string {
  if (!ready) return 'Framing the screen…';
  if (phase === 'ready') return 'Ready when you are.';
  if (phase === 'paused') return 'Paused. Resume when you’re ready.';
  if (phase === 'over') return newBest ? 'New best! Another run?' : 'Game over. Another run?';
  if (best <= 0) return 'Collect signals. Dodge obstacles.';
  if (score > best) return 'Past your best. Keep going.';
  if (score === best) return 'Tied with your best. One more!';
  const left = best - score + 1;
  return `${left} more to beat your best.`;
}
