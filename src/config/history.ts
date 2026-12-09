import { BUTTONS, configReducer, FINISHES, SHELLS } from './config';
import type { ConfigAction, Configuration } from './config';

/** How many earlier builds Undo can walk back through. */
export const HISTORY_LIMIT = 20;

export type BuildHistory = Readonly<{ present: Configuration; past: readonly Configuration[]; future: readonly Configuration[] }>;
export type HistoryAction = { type: 'apply'; action: ConfigAction } | { type: 'undo' } | { type: 'redo' };

export function createHistory(present: Configuration): BuildHistory {
  return { present, past: [], future: [] };
}

/**
 * Wraps the build reducer so every real change can be stepped back. Changes that
 * leave the build as it was (picking the color you already have) add nothing.
 */
export function historyReducer(state: BuildHistory, action: HistoryAction): BuildHistory {
  if (action.type === 'undo') {
    if (!state.past.length) return state;
    return { present: state.past[state.past.length - 1], past: state.past.slice(0, -1), future: [state.present, ...state.future] };
  }
  // Redo walks forward again through builds you stepped back from.
  if (action.type === 'redo') {
    if (!state.future.length) return state;
    return { present: state.future[0], past: [...state.past, state.present].slice(-HISTORY_LIMIT), future: state.future.slice(1) };
  }
  const next = configReducer(state.present, action.action);
  if (sameBuild(next, state.present)) return state;
  // A fresh change starts a new branch, so the old redo steps no longer apply.
  return { present: next, past: [...state.past, state.present].slice(-HISTORY_LIMIT), future: [] };
}

function sameBuild(a: Configuration, b: Configuration) {
  return a.shell === b.shell && a.buttons === b.buttons && a.finish === b.finish;
}

/**
 * Names what a step would change, so the Undo and Redo buttons can say
 * "Undo: shell Chalk" instead of a bare "Undo".
 */
export function describeStep(from: Configuration, to: Configuration): string {
  const parts: string[] = [];
  if (from.shell !== to.shell) parts.push(`shell ${SHELLS.find((s) => s.id === to.shell)!.name}`);
  if (from.buttons !== to.buttons) parts.push(`buttons ${BUTTONS.find((b) => b.id === to.buttons)!.name}`);
  if (from.finish !== to.finish) parts.push(`finish ${FINISHES.find((f) => f.id === to.finish)!.name}`);
  return parts.length > 1 ? 'whole build' : parts[0] ?? '';
}
