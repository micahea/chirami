import { hidePalette, showPalette, showPeekBar, showReturnPill, showToast } from './inject';
import { addThought, getSettings, getTask, getThought, removeThought } from './shared/store';
import type { Message, Origin, PaletteState, Peek } from './shared/types';
import { asUrl } from './shared/url';

// The worker can be stopped at any moment, so live state sits in session storage.
interface Session {
  palette?: PaletteState;
  peek?: Peek;
  returns?: Record<number, Origin>;
}
const session = () => chrome.storage.session.get(['palette', 'peek', 'returns']) as Promise<Session>;
const save = (s: Session) => chrome.storage.session.set(s);

const PEEK = { width: 460, height: 660 };

/** Runs a function in a page. False when Chrome doesn't allow it (chrome:// pages, the Web Store). */
async function run<A extends unknown[], R>(tabId: number, func: (...args: A) => R, args: A) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId }, func, args, injectImmediately: true,
    });
    return { ok: true, value: res?.result } as const;
  } catch {
    return { ok: false } as const;
  }
}

async function originFor(tab: chrome.tabs.Tab): Promise<Origin> {
  const label = (await getTask()) || tab.title || 'what you were doing';
  return { tabId: tab.id!, windowId: tab.windowId, label: label.length > 60 ? `${label.slice(0, 59)}…` : label };
}

/* ---------- the thought box ---------- */

let paletteReady: (() => void) | undefined;

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'open-palette') return;
  tab ??= (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (tab?.id) await openPalette(tab);
});

async function openPalette(tab: chrome.tabs.Tab) {
  const { palette, peek } = await session();
  if (palette?.fallbackWindowId) {
    await chrome.windows.remove(palette.fallbackWindowId).catch(() => {});
    await chrome.storage.session.remove('palette');
    if (tab.windowId === palette.fallbackWindowId) return;
  }
  // From inside a peek, "back" still means the work you started from.
  const origin = peek && tab.id === peek.tabId ? peek.origin : await originFor(tab);
  await save({ palette: { hostTabId: tab.id!, origin } });

  const ready = new Promise<boolean>((resolve) => {
    paletteReady = () => resolve(true);
    setTimeout(() => resolve(false), 1500);
  });
  const shown = await run(tab.id!, showPalette, [chrome.runtime.getURL('palette.html')]);
  if (shown.ok && shown.value === 'closed') return void chrome.storage.session.remove('palette');
  if (shown.ok && (await ready)) return;

  // Pages that refuse overlays get the same box in a tiny window instead.
  if (shown.ok) await run(tab.id!, hidePalette, []);
  const win = await chrome.windows.create({
    url: 'palette.html', type: 'popup', width: 560, height: 200, focused: true,
  });
  await save({ palette: { hostTabId: win!.tabs![0].id!, fallbackWindowId: win!.id, origin } });
}

async function closePalette() {
  const { palette } = await session();
  if (!palette) return;
  await chrome.storage.session.remove('palette');
  if (palette.fallbackWindowId) await chrome.windows.remove(palette.fallbackWindowId).catch(() => {});
  else await run(palette.hostTabId, hidePalette, []);
}

/* ---------- the peek window ---------- */

async function openPeek(text: string, origin: Origin, knownUrl?: string) {
  const url = knownUrl ?? asUrl(text);
  const { peek } = await session();
  let tabId: number;

  if (peek && (await chrome.tabs.get(peek.tabId).catch(() => null))) {
    // One window only: a new thought replaces the old one.
    tabId = peek.tabId;
    await save({ peek: { ...peek, text, startedAt: Date.now() } });
    if (url) await chrome.tabs.update(tabId, { url });
    await chrome.windows.update(peek.windowId, { focused: true });
  } else {
    const base = { url: url ?? 'about:blank', type: 'popup' as const, focused: true, ...PEEK };
    const over = await chrome.windows.get(origin.windowId).catch(() => null);
    const spot = over && over.left !== undefined && over.top !== undefined && over.width
      ? { left: Math.max(over.left, over.left + over.width - PEEK.width - 28), top: over.top + 84 }
      : {};
    // Chrome rejects positions that land off screen; let it choose then.
    const win = await chrome.windows.create({ ...base, ...spot }).catch(() => chrome.windows.create(base));
    tabId = win!.tabs![0].id!;
    await save({ peek: { tabId, windowId: win!.id!, text, startedAt: Date.now(), origin } });
  }
  // Uses whichever search engine the person has set in Chrome.
  if (!url) await chrome.search.query({ text, tabId });
  else await decorate(tabId);
}

async function goBack(origin: Origin, note?: string) {
  const tab = await chrome.tabs.update(origin.tabId, { active: true }).catch(() => null);
  if (!tab) return;
  await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  if (note) await run(origin.tabId, showToast, [note]);
}

async function endPeek(peek: Peek) {
  // Cleared first, so closing the window isn't mistaken for the person closing it.
  await chrome.storage.session.remove('peek');
  await chrome.windows.remove(peek.windowId).catch(() => {});
}

async function peekToTab(peek: Peek) {
  const [now, home] = await Promise.all([
    chrome.tabs.get(peek.tabId),
    chrome.tabs.get(peek.origin.tabId).catch(() => null),
  ]);
  const tab = await chrome.tabs.create({
    url: now.url || now.pendingUrl,
    ...(home ? { windowId: home.windowId, index: home.index + 1 } : {}),
  });
  const { returns = {} } = await session();
  if (home) await save({ returns: { ...returns, [tab.id!]: peek.origin } });
  await endPeek(peek);
  await chrome.windows.update(tab.windowId, { focused: true });
  await decorate(tab.id!);
}

/** Adds the peek bar or the way-back button, if this tab should have one. */
async function decorate(tabId: number) {
  const { peek, returns } = await session();
  if (peek?.tabId === tabId) {
    const { cueMinutes } = await getSettings();
    await run(tabId, showPeekBar, [peek.startedAt, cueMinutes, peek.origin.label]);
  } else if (returns?.[tabId]) {
    await run(tabId, showReturnPill, [returns[tabId].label]);
  }
}

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status) void decorate(tabId);
});

// Links that want a new tab stay inside the peek. Sign-in popups open their own
// window and are left alone, because closing them would break the sign-in.
chrome.webNavigation.onCreatedNavigationTarget.addListener(async (d) => {
  const { peek } = await session();
  if (peek?.tabId !== d.sourceTabId) return;
  const tab = await chrome.tabs.get(d.tabId).catch(() => null);
  if (!tab) return;
  const win = await chrome.windows.get(tab.windowId);
  if (win.type !== 'normal') return;
  await chrome.tabs.remove(d.tabId);
  await chrome.tabs.update(peek.tabId, { url: d.url });
  await chrome.windows.update(peek.windowId, { focused: true });
});

chrome.windows.onRemoved.addListener(async (windowId) => {
  const { peek, palette } = await session();
  if (palette?.fallbackWindowId === windowId) await chrome.storage.session.remove('palette');
  if (peek?.windowId === windowId) {
    await chrome.storage.session.remove('peek');
    await goBack(peek.origin);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { returns } = await session();
  if (!returns?.[tabId]) return;
  delete returns[tabId];
  await save({ returns });
});

/* ---------- messages ---------- */

chrome.runtime.onMessage.addListener((msg: Message, sender, reply) => {
  handle(msg, sender).then(reply, (err) => {
    console.error('[chirami]', msg.type, err);
    reply({ error: String(err) });
  });
  return true;
});

async function handle(msg: Message, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;
  const { palette, peek, returns } = await session();

  if (msg.type.startsWith('palette-')) {
    // A website could embed palette.html itself; only the box we opened may act.
    const ours = sender.url?.startsWith(chrome.runtime.getURL('palette.html'));
    if (!ours || !palette || (tabId !== palette.hostTabId && sender.tab?.windowId !== palette.fallbackWindowId)) return null;
    switch (msg.type) {
      case 'palette-ready':
        paletteReady?.();
        return { label: palette.origin.label };
      case 'palette-park':
        await addThought({ text: msg.text });
        return { ok: true };
      case 'palette-peek':
        await closePalette();
        await openPeek(msg.text, palette.origin);
        return { ok: true };
      case 'palette-close':
        await closePalette();
        return { ok: true };
    }
  }

  if (msg.type.startsWith('peek-')) {
    if (!peek || tabId !== peek.tabId) return null;
    if (msg.type === 'peek-tab') await peekToTab(peek);
    if (msg.type === 'peek-later') {
      await addThought({ text: peek.text, url: sender.tab?.url, pageTitle: sender.tab?.title });
      await endPeek(peek);
      await goBack(peek.origin, `Parked. Back to: ${peek.origin.label}`);
    }
    if (msg.type === 'peek-done') {
      await endPeek(peek);
      await goBack(peek.origin);
    }
    return { ok: true };
  }

  if ((msg.type === 'return' || msg.type === 'return-dismiss') && tabId && returns?.[tabId]) {
    const origin = returns[tabId];
    delete returns[tabId];
    await save({ returns });
    if (msg.type === 'return') {
      await run(tabId, () => document.querySelector('[data-chirami="pill"]')?.remove(), []);
      await goBack(origin, `Okaeri, welcome back. ${origin.label}`);
    }
    return { ok: true };
  }

  if (msg.type === 'open-thought' && sender.url?.startsWith(chrome.runtime.getURL('popup.html'))) {
    const t = await getThought(msg.id);
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!t || !tab) return null;
    await openPeek(t.text, await originFor(tab), t.url);
    await removeThought(t.id);
    return { ok: true };
  }
  return null;
}
