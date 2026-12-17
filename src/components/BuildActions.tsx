import { useEffect, useRef, useState } from 'react';
import type { Configuration } from '../config/config';
import { serializeConfig } from '../config/config';
import { makeShareUrl, readSavedBuild, SAVED_BUILD_KEY, saveState, writeSavedBuild } from '../config/persistence';
import type { ExportImage } from '../scene/ExportBridge';

// The build kept in this browser, so the panel can say whether the one on screen is saved.
function readKept(): Configuration | null {
  const result = readSavedBuild(() => window.localStorage);
  return result.status === 'saved' ? result.config : null;
}

export function BuildActions({ config, initialMessage, onRestore, exporter }: {
  config: Configuration; initialMessage?: string; onRestore: (config: Configuration) => void; exporter: ExportImage | null;
}) {
  const [message, setMessage] = useState(initialMessage ?? 'Save one build in this browser, or share your exact colors.');
  const [shared, setShared] = useState<{ encoded: string; url: string } | null>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState<Configuration | null>(readKept);
  useEffect(() => {
    // Another tab can save over it; keep this one honest.
    const sync = (event: StorageEvent) => { if (event.key === null || event.key === SAVED_BUILD_KEY) setKept(readKept()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const state = saveState(config, kept);
  const stateText = { none: 'Not saved in this browser yet.', saved: 'This build is saved in this browser.', changed: 'Changed since your last save.' }[state];
  const [exporting, setExporting] = useState(false);
  // Which button just worked. Its arrow trades places with a check for a beat.
  const [done, setDone] = useState<{ id: string; tick: number } | null>(null);
  const flash = (id: string) => setDone(d => ({ id, tick: (d?.tick ?? 0) + 1 }));
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(null), 1400);
    return () => window.clearTimeout(t);
  }, [done]);
  const glyph = (id: string, arrow: string) => done?.id === id
    ? <span key={`ok-${done.tick}`} className="action-glyph action-glyph--done" aria-hidden="true">✓</span>
    : <span key={`arrow-${id}`} className="action-glyph" aria-hidden="true">{arrow}</span>;
  const [download, setDownload] = useState<{ url: string; name: string; encoded: string } | null>(null);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);
  const visibleLink = shared?.encoded === serializeConfig(config) ? shared.url : '';
  const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const clearSharedQuery = () => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  };
  const save = () => {
    const result = writeSavedBuild(config, () => window.localStorage);
    if (result.status === 'saved') { setKept(result.config); clearSharedQuery(); setMessage('Build saved in this browser.'); flash('save'); }
    else setMessage(result.message);
  };
  const restore = () => {
    const result = readSavedBuild(() => window.localStorage);
    if (result.status === 'saved') { setKept(result.config); onRestore(result.config); clearSharedQuery(); setMessage('Saved build restored.'); flash('restore'); }
    else setMessage(result.status === 'empty' ? 'No saved build yet. Choose your colors, then Save build.' : result.message);
  };
  const share = async () => {
    const url = makeShareUrl(config, window.location.href);
    setShared({encoded:serializeConfig(config),url});
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      setMessage('Share link copied.'); flash('share');
    } catch {
      setMessage('Clipboard unavailable. Select and copy the link below.');
      requestAnimationFrame(() => { linkInput.current?.focus(); linkInput.current?.select(); });
    }
  };
  const exportPng = async () => {
    if (!exporter || exporting) return;
    setExporting(true); setMessage('Preparing your product image…');
    try {
      const blob = await exporter(config);
      const url = URL.createObjectURL(blob);
      const name = `hs-01-${config.shell}-${config.finish}-${config.buttons}.png`;
      setDownload({url,name,encoded:serializeConfig(config)});
      const link = document.createElement('a'); link.href = url; link.download = name;
      document.body.append(link); link.click(); link.remove();
      setMessage('PNG ready. Your assembled product image is 1600 × 1200 pixels.'); flash('export');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The PNG could not be created. Please try again.');
    } finally { setExporting(false); }
  };
  return <section className="build-actions" aria-label="Keep and share your build">
    <div className="build-actions-heading"><div><span className="eyebrow">YOUR PERSONAL EDITION</span><h2>Keep this one<span>.</span></h2></div><p>Your colors. Ready for another day.</p></div>
    <div className="build-action-buttons"><button onClick={save} aria-describedby="save-state">Save build {glyph('save', '↓')}</button><button onClick={restore}>Restore saved {glyph('restore', '↶')}</button><button onClick={() => void share()}>Copy share link {glyph('share', '↗')}</button><button onClick={() => void exportPng()} disabled={!exporter || exporting}>{exporting ? 'Rendering PNG…' : 'Export PNG'} {glyph('export', '↓')}</button></div>
    <p className="save-state" id="save-state" data-state={state} data-testid="save-state">{stateText}</p>
    <p className="build-feedback" role="status" aria-live="polite" data-testid="build-feedback"><span key={message} className="build-feedback__text">{message}</span></p>
    {download?.encoded === serializeConfig(config) && <a className="download-png" href={download.url} download={download.name}>Download PNG</a>}
    {visibleLink && <label className="share-link">Share link<input ref={linkInput} aria-label="Share link" type="url" readOnly value={visibleLink} onFocus={event => event.currentTarget.select()} /></label>}
    <p className="local-link-note">{localPreview ? 'Localhost links only work locally until deployment.' : 'Share links open this build on this site. Saved builds stay in this browser.'}</p>
  </section>;
}
