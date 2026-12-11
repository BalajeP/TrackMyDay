import { endOfMonth, format, differenceInCalendarDays } from 'date-fns';

export type VanishMode = 'month_end' | '1d' | '2d' | '1w';

export interface VanishOption {
  id: VanishMode;
  label: string;
  shortLabel: string;
  desc: string;
}

export const VANISH_OPTIONS: VanishOption[] = [
  { id: 'month_end', label: 'Month End', shortLabel: 'Month End', desc: 'Auto-vanishes at month end (Default)' },
  { id: '1d', label: '1 Day', shortLabel: '1d', desc: 'Vanishes after 24 hours' },
  { id: '2d', label: '2 Days', shortLabel: '2d', desc: 'Vanishes after 48 hours' },
  { id: '1w', label: '1 Week', shortLabel: '1w', desc: 'Vanishes after 7 days (or month end)' },
];

export type ChatContentPayload =
  | { kind: 'text'; text: string }
  | { kind: 'image'; dataUrl: string; caption?: string }
  | { kind: 'gif'; url: string; caption?: string; label?: string };

export function serializeChatContent(payload: ChatContentPayload): string {
  if (payload.kind === 'text') {
    return payload.text;
  }
  return JSON.stringify(payload);
}

export function parseChatContent(decryptedText: string): ChatContentPayload {
  const trimmed = (decryptedText || '').trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.kind === 'image' && typeof parsed.dataUrl === 'string') {
        return {
          kind: 'image',
          dataUrl: parsed.dataUrl,
          caption: typeof parsed.caption === 'string' ? parsed.caption : undefined,
        };
      }
      if (parsed && parsed.kind === 'gif' && typeof parsed.url === 'string') {
        return {
          kind: 'gif',
          url: parsed.url,
          caption: typeof parsed.caption === 'string' ? parsed.caption : undefined,
          label: typeof parsed.label === 'string' ? parsed.label : undefined,
        };
      }
      if (parsed && parsed.kind === 'text' && typeof parsed.text === 'string') {
        return { kind: 'text', text: parsed.text };
      }
    } catch {
      // Fall back to plain text
    }
  }
  return { kind: 'text', text: decryptedText };
}

export function getEndOfCurrentMonth(now = new Date()): Date {
  return endOfMonth(now);
}

export function computeMessageExpiryIso(mode: VanishMode, now = new Date()): string {
  const monthEndMs = getEndOfCurrentMonth(now).getTime();
  let targetMs = monthEndMs;

  if (mode === '1d') {
    targetMs = now.getTime() + 24 * 60 * 60 * 1000;
  } else if (mode === '2d') {
    targetMs = now.getTime() + 48 * 60 * 60 * 1000;
  } else if (mode === '1w') {
    targetMs = now.getTime() + 7 * 24 * 60 * 60 * 1000;
  }

  // Enforce strict database month-end vanish ceiling
  const clampedMs = Math.min(targetMs, monthEndMs);
  return new Date(clampedMs).toISOString();
}

export function getMonthEndCountdownInfo(now = new Date()): {
  endDateLabel: string;
  monthLabel: string;
  daysRemaining: number;
} {
  const monthEnd = getEndOfCurrentMonth(now);
  const daysRemaining = Math.max(0, differenceInCalendarDays(monthEnd, now));
  return {
    endDateLabel: format(monthEnd, 'MMM d'),
    monthLabel: format(monthEnd, 'MMMM yyyy'),
    daysRemaining,
  };
}

export function formatExpiryRemaining(expiresAt?: string | null, vanishMode?: VanishMode): string {
  if (!expiresAt) {
    return vanishMode === '1d'
      ? '1d'
      : vanishMode === '2d'
      ? '2d'
      : vanishMode === '1w'
      ? '1w'
      : 'Month End';
  }
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (isNaN(diffMs)) return 'Month End';
  if (diffMs <= 0) return 'Expiring';
  const totalHours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (totalHours < 24) return `${totalHours}h left`;
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (days <= 7) return `${days}d left`;
  return `Until ${format(new Date(expiresAt), 'MMM d')}`;
}

export function isMessageExpired(expiresAt?: string | null, createdAt?: string): boolean {
  const now = new Date();
  if (createdAt) {
    const created = new Date(createdAt);
    if (
      !isNaN(created.getTime()) &&
      (created.getFullYear() !== now.getFullYear() || created.getMonth() !== now.getMonth())
    ) {
      return true;
    }
  }
  if (expiresAt) {
    const expMs = new Date(expiresAt).getTime();
    if (!isNaN(expMs) && expMs <= now.getTime()) {
      return true;
    }
  }
  return false;
}

export async function prepareChatImageFile(file: File): Promise<{
  kind: 'image' | 'gif';
  dataUrl: string;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image or GIF file.');
  }

  // Keep animated GIFs intact cleanly without flattening to Canvas
  if (file.type === 'image/gif') {
    if (file.size > 1.2 * 1024 * 1024) {
      throw new Error('GIF file is too large (max 1.2 MB).');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read GIF file.'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
    return { kind: 'gif', dataUrl };
  }

  // Compress standard photos cleanly (max 880px, JPEG 0.78) so E2EE payloads stay fast
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  const compressed = await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.onload = () => {
      const maxDim = 880;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.src = rawDataUrl;
  });

  return { kind: 'image', dataUrl: compressed };
}

// Built-in animated reaction GIFs/stickers (zero broken external CDN links, works offline/HTTP/HTTPS)
function makeAnimatedStickerDataUrl(
  emoji: string,
  title: string,
  bgFrom: string,
  bgTo: string,
  animType: 'bounce' | 'pulse' | 'wiggle' | 'spin-pop'
): string {
  const animMarkup =
    animType === 'bounce'
      ? '<animateTransform attributeName="transform" type="translate" values="0,4;0,-8;0,4" dur="1.1s" repeatCount="indefinite"/>'
      : animType === 'pulse'
      ? '<animateTransform attributeName="transform" type="scale" values="1;1.18;1" dur="0.9s" repeatCount="indefinite"/>'
      : animType === 'wiggle'
      ? '<animateTransform attributeName="transform" type="rotate" values="-10 0 0;10 0 0;-10 0 0" dur="0.8s" repeatCount="indefinite"/>'
      : '<animateTransform attributeName="transform" type="rotate" values="-6 0 0;6 0 0;-6 0 0" dur="1.2s" repeatCount="indefinite"/>';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120" width="180" height="120">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgFrom}"/>
        <stop offset="100%" stop-color="${bgTo}"/>
      </linearGradient>
    </defs>
    <rect width="180" height="120" rx="18" fill="url(#g)"/>
    <circle cx="28" cy="24" r="4" fill="#ffffff" opacity="0.55">
      <animate attributeName="opacity" values="0.2;0.8;0.2" dur="1.4s" repeatCount="indefinite"/>
    </circle>
    <circle cx="152" cy="30" r="3" fill="#ffffff" opacity="0.6">
      <animate attributeName="opacity" values="0.8;0.2;0.8" dur="1.2s" repeatCount="indefinite"/>
    </circle>
    <g transform="translate(90 54)">
      <g>
        ${animMarkup}
        <text x="0" y="0" font-size="42" text-anchor="middle" dominant-baseline="central">${emoji}</text>
      </g>
    </g>
    <text x="90" y="99" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle" letter-spacing="0.6">${title}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface CuratedGifItem {
  id: string;
  label: string;
  url: string;
}

export const CURATED_CHAT_GIFS: CuratedGifItem[] = [
  {
    id: 'party',
    label: 'Party Time!',
    url: makeAnimatedStickerDataUrl('🎉', 'PARTY!', '#6366f1', '#ec4899', 'wiggle'),
  },
  {
    id: 'love',
    label: 'Sending Love',
    url: makeAnimatedStickerDataUrl('❤️', 'LOVE YOU', '#f43f5e', '#fb7185', 'pulse'),
  },
  {
    id: 'haha',
    label: 'So Funny',
    url: makeAnimatedStickerDataUrl('😂', 'HAHAHA', '#f59e0b', '#f97316', 'bounce'),
  },
  {
    id: 'thumbs',
    label: 'Super / Done',
    url: makeAnimatedStickerDataUrl('👍', 'AWESOME!', '#10b981', '#0d9488', 'bounce'),
  },
  {
    id: 'fire',
    label: 'On Fire',
    url: makeAnimatedStickerDataUrl('🔥', 'ON FIRE!', '#ea580c', '#dc2626', 'pulse'),
  },
  {
    id: 'clap',
    label: 'Congrats',
    url: makeAnimatedStickerDataUrl('👏', 'BRAVO!', '#8b5cf6', '#6366f1', 'wiggle'),
  },
  {
    id: 'cool',
    label: 'Cool',
    url: makeAnimatedStickerDataUrl('😎', 'SO COOL', '#0284c7', '#2563eb', 'spin-pop'),
  },
  {
    id: 'sparkle',
    label: 'Cheers',
    url: makeAnimatedStickerDataUrl('🥳', 'CHEERS!', '#059669', '#0ea5e9', 'bounce'),
  },
];
