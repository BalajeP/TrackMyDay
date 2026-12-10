export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const DEFAULT_ACCENT_HEX = '#4f46e5';
export const ACCENT_STORAGE_KEY = 'tmd_accent_color';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'indigo', name: 'Indigo Violet', hex: '#4f46e5' },
  { id: 'blue', name: 'Ocean Blue', hex: '#2563eb' },
  { id: 'emerald', name: 'Emerald Green', hex: '#059669' },
  { id: 'teal', name: 'Teal Breeze', hex: '#0d9488' },
  { id: 'rose', name: 'Rose Crimson', hex: '#e11d48' },
  { id: 'orange', name: 'Sunset Orange', hex: '#ea580c' },
  { id: 'amber', name: 'Amber Gold', hex: '#d97706' },
  { id: 'slate', name: 'Graphite Slate', hex: '#475569' },
];

const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
type ShadeStep = (typeof SHADE_STEPS)[number];

export function normalizeHex(input: string | null | undefined): string {
  const raw = (input || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  return DEFAULT_ACCENT_HEX;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = light - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/**
 * Generates an 11-stop (50-950) Tailwind-compatible palette around any base hex color,
 * preserving readability in both light and dark modes.
 */
export function buildAccentPalette(baseHex: string): Record<ShadeStep, string> {
  const normalized = normalizeHex(baseHex);
  const { h, s, l } = hexToHsl(normalized);
  const isNeutral = s < 12;
  const base600L = clamp(l, 24, 53);

  const satFor = (multiplier: number, floor = 0): number => {
    if (isNeutral) return clamp(Math.round(s * multiplier), 4, 22);
    return clamp(Math.round(s * multiplier), floor, 96);
  };

  return {
    50: hslToHex(h, satFor(0.95, 25), 96),
    100: hslToHex(h, satFor(0.92, 22), 92),
    200: hslToHex(h, satFor(0.88, 20), 84),
    300: hslToHex(h, satFor(0.86, 20), 74),
    400: hslToHex(h, satFor(0.9, 24), 64),
    500: hslToHex(h, satFor(0.96, 28), clamp(base600L + 9, 44, 62)),
    600: hslToHex(h, s, base600L),
    700: hslToHex(h, satFor(0.96, 24), clamp(base600L - 8, 20, 44)),
    800: hslToHex(h, satFor(0.9, 20), clamp(base600L - 15, 16, 36)),
    900: hslToHex(h, satFor(0.84, 18), clamp(base600L - 21, 13, 28)),
    950: hslToHex(h, satFor(0.78, 16), 11),
  };
}

export function getSavedAccentColor(): string {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
    return saved ? normalizeHex(saved) : DEFAULT_ACCENT_HEX;
  } catch {
    return DEFAULT_ACCENT_HEX;
  }
}

export function applyAccentColor(hexInput: string): string {
  const normalized = normalizeHex(hexInput);
  if (typeof document === 'undefined') return normalized;

  const rootStyle = document.documentElement.style;

  if (normalized === DEFAULT_ACCENT_HEX) {
    for (const step of SHADE_STEPS) {
      rootStyle.removeProperty(`--color-indigo-${step}`);
      rootStyle.removeProperty(`--color-violet-${step}`);
    }
  } else {
    const palette = buildAccentPalette(normalized);
    for (const step of SHADE_STEPS) {
      const value = palette[step];
      rootStyle.setProperty(`--color-indigo-${step}`, value);
      rootStyle.setProperty(`--color-violet-${step}`, value);
    }
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', normalized);
  }

  return normalized;
}
