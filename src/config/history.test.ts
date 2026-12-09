import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config';
import { createHistory, describeStep, HISTORY_LIMIT, historyReducer } from './history';

describe('build history', () => {
  it('steps back through real changes in order', () => {
    let state = createHistory(DEFAULT_CONFIG);
    state = historyReducer(state, { type: 'apply', action: { type: 'select-shell', shell: 'ember' } });
    state = historyReducer(state, { type: 'apply', action: { type: 'select-buttons', buttons: 'signal' } });
    expect(state.present).toMatchObject({ shell: 'ember', buttons: 'signal' });
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toMatchObject({ shell: 'ember', buttons: 'charcoal' });
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toEqual(DEFAULT_CONFIG);
    expect(historyReducer(state, { type: 'undo' })).toBe(state);
  });

  it('brings back the whole build after a reset or a restore', () => {
    let state = createHistory({ version: 2, shell: 'graphite', buttons: 'ivory', finish: 'translucent' });
    state = historyReducer(state, { type: 'apply', action: { type: 'reset' } });
    expect(state.present).toEqual(DEFAULT_CONFIG);
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toEqual({ version: 2, shell: 'graphite', buttons: 'ivory', finish: 'translucent' });
  });

  it('ignores picks that change nothing and invalid restores', () => {
    const state = createHistory(DEFAULT_CONFIG);
    expect(historyReducer(state, { type: 'apply', action: { type: 'select-shell', shell: 'chalk' } })).toBe(state);
    expect(historyReducer(state, { type: 'apply', action: { type: 'restore', value: { nope: true } } })).toBe(state);
    expect(historyReducer(state, { type: 'apply', action: { type: 'reset' } })).toBe(state);
  });

  it(`keeps only the last ${HISTORY_LIMIT} builds`, () => {
    let state = createHistory(DEFAULT_CONFIG);
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      state = historyReducer(state, { type: 'apply', action: { type: 'select-shell', shell: i % 2 ? 'chalk' : 'ember' } });
    }
    expect(state.past).toHaveLength(HISTORY_LIMIT);
  });

  it('redoes what Undo stepped back from until a new change is made', () => {
    let state = createHistory(DEFAULT_CONFIG);
    state = historyReducer(state, { type: 'apply', action: { type: 'select-shell', shell: 'ember' } });
    state = historyReducer(state, { type: 'apply', action: { type: 'select-finish', finish: 'translucent' } });
    state = historyReducer(state, { type: 'undo' });
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toEqual(DEFAULT_CONFIG);
    state = historyReducer(state, { type: 'redo' });
    expect(state.present).toMatchObject({ shell: 'ember', finish: DEFAULT_CONFIG.finish });
    state = historyReducer(state, { type: 'redo' });
    expect(state.present).toMatchObject({ shell: 'ember', finish: 'translucent' });
    expect(historyReducer(state, { type: 'redo' })).toBe(state);
    state = historyReducer(state, { type: 'undo' });
    state = historyReducer(state, { type: 'apply', action: { type: 'select-buttons', buttons: 'signal' } });
    expect(state.future).toHaveLength(0);
  });

  it('names the part a step changes', () => {
    expect(describeStep(DEFAULT_CONFIG, { ...DEFAULT_CONFIG, shell: 'ember' })).toBe('shell Ember');
    expect(describeStep(DEFAULT_CONFIG, { ...DEFAULT_CONFIG, finish: 'translucent' })).toBe('finish Translucent');
    expect(describeStep(DEFAULT_CONFIG, { ...DEFAULT_CONFIG, shell: 'graphite', buttons: 'ivory' })).toBe('whole build');
    expect(describeStep(DEFAULT_CONFIG, DEFAULT_CONFIG)).toBe('');
  });
});
