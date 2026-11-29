import { BUTTONS, SHELLS } from './config';
import type { Configuration } from './config';

// Dark tiles on light shells and light tiles on Graphite, so the mark always reads.
const INK = { chalk: '#292f2b', graphite: '#ece8dc', ember: '#2b1a14' } as const;

/**
 * The tab icon drawn in your build's colors: the shell is the tile, the mark is
 * three keys and one round face button in your button color, so it reads by shape
 * even when the button color is close to the keys. Translucent shells let a
 * little of the tab show through.
 */
export function faviconSvg(config: Configuration): string {
  const shell = SHELLS.find((item) => item.id === config.shell)!;
  const button = BUTTONS.find((item) => item.id === config.buttons)!;
  // A button the same color as the shell would vanish, so it falls back to the ink color.
  const accent = button.hex.toLowerCase() === shell.hex.toLowerCase() ? INK[config.shell] : button.hex;
  const opacity = config.finish === 'translucent' ? '0.78' : '1';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${shell.hex}" fill-opacity="${opacity}"/><g transform="rotate(-8 16 16)"><path d="M7 6h7v9H7zm11 0h7v9h-7zM7 18h7v9H7z" fill="${INK[config.shell]}"/><circle cx="21.5" cy="22.5" r="4.6" fill="${accent}"/></g></svg>`;
}

export function faviconHref(config: Configuration): string {
  return `data:image/svg+xml,${encodeURIComponent(faviconSvg(config))}`;
}

export function documentTitle(config: Configuration): string {
  const shell = SHELLS.find((item) => item.id === config.shell)!;
  return `Handheld Studio — HS–01 / ${shell.name}`;
}
