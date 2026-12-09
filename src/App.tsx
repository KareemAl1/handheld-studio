import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { Configurator } from './components/Configurator';
import { SceneBoundary } from './components/SceneBoundary';
import { DetailViews } from './components/DetailViews';
import type { AssemblyPart } from './scene/assembly';
import { DEFAULT_CONFIG, isShellColor, surpriseConfig, validateConfig } from './config/config';
import type { ConfigAction, ShellColor } from './config/config';
import { createHistory, describeStep, historyReducer } from './config/history';
import type { CameraCommand, ViewName, ViewRequest } from './scene/CameraControls';
import { GameSession } from './game/session';
import { useGameLoop } from './game/useGameLoop';
import { GamePanel } from './components/GamePanel';
import { getInitialBuild } from './config/persistence';
import { documentTitle, faviconHref } from './config/favicon';
import { BuildActions } from './components/BuildActions';
import type { ExportImage } from './scene/ExportBridge';

const StudioScene = lazy(() => import('./scene/StudioScene').catch((cause: unknown) => {
  const error = new Error('The 3D viewer module could not load.', { cause });
  error.name = 'ViewerModuleError';
  throw error;
}));
const VIEWS: { id: ViewName; label: string }[] = [
  { id: 'studio', label: 'Studio' }, { id: 'front', label: 'Front' }, { id: 'back', label: 'Back' },
];

export default function App() {
  const [initialBuild] = useState(() => getInitialBuild(window.location.search, () => window.localStorage));
  const [history, dispatchHistory] = useReducer(historyReducer, initialBuild.config, createHistory);
  const currentConfig = history.present;
  const dispatch = useCallback((action: ConfigAction) => dispatchHistory({ type: 'apply', action }), []);
  const canUndo = history.past.length > 0;
  const undo = useCallback(() => dispatchHistory({ type: 'undo' }), []);
  const canRedo = history.future.length > 0;
  const redo = useCallback(() => dispatchHistory({ type: 'redo' }), []);
  const undoLabel = canUndo ? describeStep(history.present, history.past[history.past.length - 1]) : '';
  const redoLabel = canRedo ? describeStep(history.present, history.future[0]) : '';
  // A hot refresh can preserve an older schema in React's in-memory state.
  const config = useMemo(() => validateConfig(currentConfig) ?? DEFAULT_CONFIG, [currentConfig]);
  // The browser tab wears your build: its icon takes your colors and its title names the shell.
  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = faviconHref(config);
    document.title = documentTitle(config);
  }, [config]);
  const [view, setView] = useState<ViewRequest>({ name: 'studio', revision: 0 });
  const [activeView, setActiveView] = useState<ViewName | null>('studio');
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [assembly, setAssembly] = useState(0);
  const [detail, setDetail] = useState<AssemblyPart | null>(null);
  const [game] = useState(() => new GameSession({ getStorage: () => window.localStorage }));
  const [playing, setPlaying] = useState(false);
  const [playReady, setPlayReady] = useState(false);
  const gameSummary = useGameLoop(game, playing);
  const [exporter, setExporter] = useState<ExportImage | null>(null);
  const onExportReady = useCallback((handler: ExportImage | null) => setExporter(() => handler), []);
  const selectShell = useCallback((shell: ShellColor) => dispatch({ type: 'select-shell', shell }), []);
  const chooseView = useCallback((name: ViewName) => {
    setDetail(null);
    setActiveView(name);
    setView((previous) => ({ name, revision: previous.revision + 1 }));
  }, []);
  const resetBuild = () => { dispatch({ type: 'reset' }); setAssembly(0); chooseView('studio'); };
  const zoom = (name: CameraCommand) => {
    if (name === 'fit') { setDetail(null); setActiveView(null); }
    setView((previous) => ({ name, revision: previous.revision + 1 }));
  };
  const explode = () => { setAssembly(1); setDetail(null); setActiveView(null); zoom('exploded'); };
  const selectDetail = (part: AssemblyPart, keyboard: boolean) => {
    setDetail(part); setActiveView(null);
    if (part === 'board') setAssembly(1);
    zoom(part);
    if (keyboard) document.querySelector('canvas')?.focus({ preventScroll: true });
    document.querySelector('.viewer')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  const retry = async () => {
    const { useGLTF } = await import('@react-three/drei');
    useGLTF.clear('/models/hs-01.glb');
    setReady(false);
    setAttempt((count) => count + 1);
  };
  const onReady = useCallback(() => setReady(true), []);
  const onOrbit = useCallback(() => setActiveView(null), []);
  const onPlayReady = useCallback(() => setPlayReady(true), []);
  const exitPlay = useCallback(() => {
    game.reset(); setPlaying(false); setPlayReady(false); chooseView('studio');
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.play-launch button')?.focus({preventScroll:true}));
  }, [game, chooseView]);
  const enterPlay = () => {
    game.reset(); setPlaying(true); setPlayReady(false); setAssembly(0); setDetail(null); setActiveView(null); zoom('play');
    document.querySelector('canvas')?.focus({preventScroll:true});
  };
  useEffect(() => {
    // Run after the play layout is committed. Starting/resuming from a button
    // below the fold must bring the entire screen back into view.
    if (playing && (gameSummary.phase === 'ready' || gameSummary.phase === 'running')) {
      document.querySelector('.viewer')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [playing, gameSummary.phase]);
  // On phones, a short buzz when a run ends so a crash is felt as well as seen.
  useEffect(() => {
    if (!playing || gameSummary.phase !== 'over') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(gameSummary.newBest ? [30, 60, 30] : 60);
  }, [playing, gameSummary.phase, gameSummary.newBest]);
  useEffect(() => {
    if (!playing) return;
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input,textarea,select,[contenteditable=true]')) return;
      if (event.key === 'Escape') { event.preventDefault(); exitPlay(); return; }
      if (!playReady) return;
      const direction = event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a' ? -1 : event.key === 'ArrowRight' || event.key.toLowerCase() === 'd' ? 1 : 0;
      if (direction) { event.preventDefault(); game.dispatch({type:'move',direction}); }
      if ((event.key === 'Enter' || event.key === ' ') && !target.closest('button,a')) {
        event.preventDefault();
        if (event.repeat) return;
        const phase = game.getState().phase;
        game.dispatch({type:phase === 'ready'?'start':phase === 'over'?'restart':phase === 'paused'?'resume':'pause'});
      }
    };
    window.addEventListener('keydown',key);
    return () => window.removeEventListener('keydown',key);
  }, [playing, playReady, game, exitPlay]);

  // Ctrl+Z or Cmd+Z steps the build back, and Shift+Ctrl+Z or Ctrl+Y steps it forward,
  // except while playing or typing.
  useEffect(() => {
    if (playing) return;
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const letter = event.key.toLowerCase();
      const isUndo = letter === 'z' && !event.shiftKey;
      const isRedo = (letter === 'z' && event.shiftKey) || (letter === 'y' && !event.shiftKey);
      if (!isUndo && !isRedo) return;
      const target = event.target as HTMLElement;
      if (target.closest('textarea,[contenteditable=true],input:not([type=radio]):not([type=range])')) return;
      event.preventDefault();
      if (isUndo) undo(); else redo();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [playing, undo, redo]);

  useEffect(() => {
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      void Promise.resolve(context.registerTool({
        name: 'configure_handheld_shell',
        description: 'Select the shell color of the visible HS–01 build. Changes only this page’s current configuration.',
        inputSchema: { type: 'object', properties: { shell: { type: 'string', enum: ['chalk', 'graphite', 'ember'] } }, required: ['shell'], additionalProperties: false },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        async execute(input: unknown) {
          if (!input || typeof input !== 'object' || Object.keys(input).length !== 1 || !('shell' in input) || !isShellColor(input.shell)) throw new TypeError('Choose chalk, graphite, or ember.');
          selectShell(input.shell);
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          return { shell: input.shell, version: 1 };
        },
      }, { signal: lifecycle.signal })).catch(() => { /* Optional browser capability. */ });
    } catch { /* Unsupported experimental API must not affect the configurator. */ }
    return () => lifecycle.abort();
  }, [selectShell]);

  return <div className="studio-app" data-shell={config.shell}>
    <a className="skip-link" href="#customize">Skip to customization</a>
    <header className="site-header">
      <a className="brand" href="/" aria-label="Handheld Studio home">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
        <span>handheld<span className="brand-second">studio</span></span>
      </a>
      <div className="header-note"><span className="small-cross" aria-hidden="true">+</span> INDEPENDENT OBJECTS OF PLAY</div>
      <span className="project-index">VOL. 001 <span>—</span> 2026</span>
    </header>

    <main>
      <div className="workbench-title">
        <div><p className="eyebrow">THE HANDHELD STUDIO</p><h1>Make it <span className="hero-highlight">yours<span className="hero-period">.</span></span></h1></div>
        <p className="title-note">A familiar object.<br />A new point of view.</p>
      </div>
      <div className={`workbench${playing ? ' is-playing' : ''}`}>
        <section className="viewer" aria-label="Interactive HS–01 device viewer">
          <div className="viewer-topline"><span><span className="orange-square" /> HS–01</span><span>164 × 88 × 19 MM</span></div>
          <div className="scene-wrap" data-testid="device-viewer" data-ready={ready}>
            <SceneBoundary key={attempt} onRetry={retry}>
              <Suspense fallback={<div className="loading-state" role="status"><span className="loading-orbit" />Preparing your handheld…</div>}>
                <StudioScene config={config} view={view} assembly={assembly} onReady={onReady} onOrbit={onOrbit} playing={playing} game={game} onPlayReady={onPlayReady} onExportReady={onExportReady} />
              </Suspense>
            </SceneBoundary>
          </div>
          {!playing && <><div className="viewer-toolbar">
            <div className="zoom-controls" role="group" aria-label="Viewer zoom">
              <button aria-label="Zoom out" onClick={() => zoom('zoom-out')}>−</button>
              <button onClick={() => zoom('fit')}>Fit</button>
              <button aria-label="Zoom in" onClick={() => zoom('zoom-in')}>+</button>
            </div>
            <div className="view-controls" role="group" aria-label="Device camera view">
              {VIEWS.map(({ id, label }) => <button key={id} aria-pressed={activeView === id} onClick={() => chooseView(id)}>{label}</button>)}
            </div>
          </div>
          <p className="viewer-help">Drag to rotate · Scroll or pinch to zoom</p>
          <div className="assembly-panel">
            <div className="assembly-heading"><span><span className="orange-square" /> Inside the HS–01</span><div className="assembly-actions"><button onClick={explode} aria-pressed={assembly === 1}>Explode</button><button onClick={() => { setAssembly(0); chooseView('studio'); }}>Assemble</button></div></div>
            <label className="assembly-slider"><span>Assembly</span><input type="range" min="0" max="100" step="1" value={Math.round(assembly*100)} onChange={(event) => setAssembly(Number(event.target.value)/100)} aria-valuetext={`${Math.round(assembly*100)} percent exploded`} /><output>{Math.round(assembly*100)}%</output></label>
          </div>
          <div className="play-launch"><div><span className="eyebrow">MADE FOR A LITTLE PLAY</span><p>An original game. Right on your handheld.</p></div><button onClick={enterPlay} disabled={!ready}>Play Signal Run <span aria-hidden="true">↗</span></button></div></>}
          {playing && <GamePanel session={game} summary={gameSummary} ready={playReady} onExit={exitPlay} />}
        </section>
        <div id="customize"><Configurator config={config} onShell={selectShell} onButtons={(buttons) => dispatch({ type: 'select-buttons', buttons })} onFinish={(finish) => dispatch({ type: 'select-finish', finish })} onReset={resetBuild} onSurprise={() => dispatch({ type: 'restore', value: surpriseConfig(config) })} onUndo={undo} canUndo={canUndo} onRedo={redo} canRedo={canRedo} undoLabel={undoLabel} redoLabel={redoLabel} /></div>
      </div>
      <div className="workbench-caption"><span><span className="caption-symbol" aria-hidden="true">↳</span> Designed to be held. Made to be personal.</span><span>ORIGINAL HARDWARE CONCEPT / HS–01</span></div>
      <BuildActions config={config} initialMessage={initialBuild.message} onRestore={value => dispatch({type:'restore',value})} exporter={exporter} />
      {!playing && <DetailViews selected={detail} onSelect={selectDetail} />}
    </main>
    <footer className="site-footer"><span>An independent design study</span><span className="footer-wordmark">GOOD THINGS. SMALL FORM.</span></footer>
  </div>;
}
