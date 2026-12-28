import { RGBA } from '@opentui/core';

export type TuiColor = RGBA | string;

export const MODAL_MARGIN = 2;
/** OpenCode's dialog adds one row of top padding around the plugin's content. */
export const DIALOG_CHROME = 1;
export const MODAL_MIN = 10;

// Accents are terminal palette slots, so the terminal theme supplies them; the hex values are the fallback.
function ansi(index: number, fallback: string): TuiColor {
  if (typeof RGBA?.fromIndex === 'function') {
    try {
      return RGBA.fromIndex(index, fallback);
    } catch {}
  }
  return fallback;
}

export const ACCENT = {
  love: ansi(1, '#eb6f92'),
  gold: ansi(3, '#f6c177'),
  foam: ansi(4, '#9ccfd8'),
  iris: ansi(5, '#c4a7e7'),
  /** Background of the selected row. */
  surface: ansi(0, '#26233a'),
};

export const palette = (theme: { text: { muted: TuiColor; base: TuiColor } }) => ({
  ...ACCENT,
  muted: theme.text.muted,
  text: theme.text.base,
});
