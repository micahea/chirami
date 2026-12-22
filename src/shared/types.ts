export interface Thought {
  id: string;
  text: string;
  /** The page being peeked at when it was parked, if any. */
  url?: string;
  pageTitle?: string;
  createdAt: number;
  /** Bumped by "Keep", so kept thoughts go to the back and their fade restarts. */
  touchedAt: number;
}

export interface Settings {
  /** Minutes before the peek window asks if you're done. 0 turns it off. */
  cueMinutes: number;
  /** Days before an untouched thought fades out of the list. */
  fadeDays: number;
}

export interface Origin {
  tabId: number;
  windowId: number;
  label: string;
}

export interface Peek {
  tabId: number;
  windowId: number;
  text: string;
  startedAt: number;
  origin: Origin;
}

export interface PaletteState {
  /** Tab showing the overlay, or the fallback window's own tab. */
  hostTabId: number;
  fallbackWindowId?: number;
  origin: Origin;
}

export type Message =
  | { type: 'palette-ready' }
  | { type: 'palette-close' }
  | { type: 'palette-peek'; text: string }
  | { type: 'palette-park'; text: string }
  | { type: 'peek-done' }
  | { type: 'peek-later' }
  | { type: 'peek-tab' }
  | { type: 'return' }
  | { type: 'return-dismiss' }
  | { type: 'open-thought'; id: string };
