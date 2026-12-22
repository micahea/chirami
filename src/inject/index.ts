/*
 * Everything here runs inside web pages through chrome.scripting.executeScript({ func }).
 * Chrome sends each function as text, so each one must be fully self-contained:
 * no imports, no helpers from outside its own body.
 */

type Flags = { __chirami?: { palette?: () => void; bar?: HTMLElement; pill?: HTMLElement } };

/** Shows the thought box over the page, inside an extension iframe the page can't read. */
export function showPalette(src: string) {
  const w = window as unknown as Flags;
  const flags = (w.__chirami ??= {});
  if (flags.palette) {
    flags.palette();
    return 'closed';
  }
  const before = document.activeElement as HTMLElement | null;
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;

  const host = document.createElement('div');
  host.dataset.chirami = 'palette';
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;background:rgba(20,28,48,.28);';
  const frame = document.createElement('iframe');
  frame.src = src;
  frame.title = 'Chirami';
  frame.style.cssText =
    'position:absolute;left:50%;top:22vh;transform:translateX(-50%);width:min(580px,calc(100vw - 32px));height:148px;' +
    'border:0;border-radius:14px;box-shadow:0 24px 60px rgba(12,18,36,.38);color-scheme:normal;background:transparent;';
  root.append(veil, frame);
  document.documentElement.append(host);
  frame.addEventListener('load', () => frame.focus());
  frame.focus();

  const close = () => {
    host.remove();
    delete flags.palette;
    window.focus();
    // Put the cursor back exactly where it was.
    if (before && before !== document.body && before.isConnected) {
      before.focus({ preventScroll: true });
      if (before.isContentEditable && range) {
        const s = getSelection();
        s?.removeAllRanges();
        s?.addRange(range);
      }
    }
  };
  veil.addEventListener('mousedown', (e) => {
    e.preventDefault();
    if (e.isTrusted) close();
  });
  flags.palette = close;
  return 'open';
}

export function hidePalette() {
  (window as unknown as Flags).__chirami?.palette?.();
}

/** The strip at the bottom of the peek window: Done, Later, Make it a tab. */
export function showPeekBar(startedAt: number, cueMinutes: number, back: string) {
  const flags = ((window as unknown as Flags).__chirami ??= {});
  if (flags.bar?.isConnected) return;
  const host = document.createElement('div');
  host.dataset.chirami = 'bar';
  host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:0;z-index:2147483646;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .bar { font: 500 13px/1.3 system-ui, sans-serif; color: #f4f6fb; background: #1d2947; }
      .time { height: 4px; background: #34436b; }
      .time i { display: block; height: 100%; width: 100%; transform-origin: left; transform: scaleX(0); background: #8fa3d6; transition: transform 1s linear, background 2s; }
      .ask { display: none; padding: 10px 14px 0; }
      .due .ask { display: block; }
      .due .time i { background: #f08a4b; }
      .row { display: flex; gap: 8px; padding: 10px; }
      button { font: inherit; flex: 1; min-height: 38px; padding: 6px 10px; border: 0; border-radius: 9px; cursor: pointer; color: #f4f6fb; background: #34436b; }
      button:hover { background: #42537f; }
      button.main { color: #1d2947; background: #f4f6fb; font-weight: 700; }
      button.main:hover { background: #dfe6f7; }
      button:focus-visible { outline: 2px solid #f08a4b; outline-offset: 2px; }
      @media (prefers-reduced-motion: reduce) { .time i { transition: none; } }
    </style>
    <div class="bar" role="toolbar" aria-label="Chirami">
      <div class="time"><i></i></div>
      <div class="ask" role="status">Got what you needed?</div>
      <div class="row">
        <button class="main" data-m="peek-done">Done</button>
        <button data-m="peek-later">Later</button>
        <button data-m="peek-tab">Make it a tab</button>
      </div>
    </div>`;
  const bar = root.querySelector('.bar') as HTMLElement;
  const fill = root.querySelector('i') as HTMLElement;
  (root.querySelector('.main') as HTMLElement).title = `Back to: ${back}`;
  root.addEventListener('click', (e) => {
    const type = (e.target as HTMLElement).dataset?.m;
    // isTrusted: only a real click counts, never one scripted by the page.
    if (type && e.isTrusted) void chrome.runtime.sendMessage({ type });
  });
  const tick = () => {
    if (!cueMinutes) return;
    const part = Math.min(1, (Date.now() - startedAt) / (cueMinutes * 60_000));
    fill.style.transform = `scaleX(${part})`;
    bar.classList.toggle('due', part >= 1);
  };
  tick();
  setInterval(tick, 1000);
  document.documentElement.append(host);
  flags.bar = host;
}

/** The small "Back to" button on a peek that became a full tab. */
export function showReturnPill(back: string) {
  const flags = ((window as unknown as Flags).__chirami ??= {});
  if (flags.pill?.isConnected) return;
  const host = document.createElement('div');
  host.dataset.chirami = 'pill';
  host.style.cssText = 'all:initial;position:fixed;left:16px;bottom:16px;z-index:2147483646;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      .pill { display: flex; max-width: min(340px, calc(100vw - 32px)); border-radius: 11px; overflow: hidden; background: #1d2947; box-shadow: 0 6px 22px rgba(12,18,36,.32); }
      button { font: 500 13px/1.3 system-ui, sans-serif; color: #f4f6fb; background: none; border: 0; min-height: 40px; cursor: pointer; }
      button:hover { background: #34436b; }
      button:focus-visible { outline: 2px solid #f08a4b; outline-offset: -3px; border-radius: 11px; }
      .go { padding: 0 6px 0 14px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .x { flex: none; width: 36px; color: #b9c5e6; font-size: 17px; }
    </style>
    <div class="pill"><button class="go"></button><button class="x" aria-label="Hide" title="Hide">×</button></div>`;
  const go = root.querySelector('.go') as HTMLElement;
  go.textContent = `Back to: ${back}`;
  go.addEventListener('click', (e) => e.isTrusted && void chrome.runtime.sendMessage({ type: 'return' }));
  root.querySelector('.x')!.addEventListener('click', (e) => {
    if (!(e as MouseEvent).isTrusted) return;
    host.remove();
    void chrome.runtime.sendMessage({ type: 'return-dismiss' });
  });
  document.documentElement.append(host);
  flags.pill = host;
}

/** A brief confirmation on the page you came back to. */
export function showToast(text: string) {
  const host = document.createElement('div');
  host.dataset.chirami = 'toast';
  host.style.cssText = 'all:initial;position:fixed;left:16px;bottom:16px;z-index:2147483647;pointer-events:none;';
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.style.cssText =
    'font:500 13px/1.4 system-ui,sans-serif;color:#f4f6fb;background:#1d2947;padding:10px 14px;border-radius:11px;' +
    'max-width:320px;box-shadow:0 6px 22px rgba(12,18,36,.32);';
  box.textContent = text;
  root.append(box);
  document.documentElement.append(host);
  setTimeout(() => host.remove(), 2200);
}
