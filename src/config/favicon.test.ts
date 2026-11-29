import { describe, expect, it } from 'vitest';
import { ALL_BUILDS, BUTTONS, SHELLS } from './config';
import { documentTitle, faviconHref, faviconSvg } from './favicon';

describe('build favicon', () => {
  it('paints the tile in the shell color and the face button in the button color', () => {
    const svg = faviconSvg({ version: 2, shell: 'graphite', buttons: 'signal', finish: 'solid' });
    expect(svg).toContain(`fill="${SHELLS[1].hex}"`);
    expect(svg).toContain(`fill="${BUTTONS[2].hex}"`);
    expect(svg).toContain('fill-opacity="1"');
  });

  it('lets translucent shells show a little through', () => {
    expect(faviconSvg({ version: 2, shell: 'chalk', buttons: 'charcoal', finish: 'translucent' })).toContain('fill-opacity="0.78"');
  });

  it('never hides the face button against a matching shell', () => {
    const svg = faviconSvg({ version: 2, shell: 'ember', buttons: 'signal', finish: 'solid' });
    const fills = [...svg.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map((m) => m[1]);
    expect(fills[0]).not.toBe(fills[2]);
  });

  it('makes a valid data URL and a title for every build', () => {
    for (const build of ALL_BUILDS) {
      expect(faviconHref(build).startsWith('data:image/svg+xml,')).toBe(true);
      expect(decodeURIComponent(faviconHref(build).slice(19))).toBe(faviconSvg(build));
      expect(documentTitle(build)).toMatch(/^Handheld Studio — HS–01 \/ (Chalk|Graphite|Ember)$/);
    }
  });
});
