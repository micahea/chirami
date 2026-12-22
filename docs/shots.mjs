// Regenerates the README pictures from the real extension: npm run build && node docs/shots.mjs
import { chromium } from 'playwright';
import http from 'node:http'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const dist = path.resolve(import.meta.dirname, '../dist'); const out = import.meta.dirname;
const mail = `<!doctype html><title>Re: Homepage draft</title><style>body{margin:0;font:16px/1.65 system-ui;color:#23262d;background:#eef0f4}main{max-width:760px;margin:36px 0 0 56px;background:#fff;border-radius:12px;padding:30px 36px}h1{font-size:22px;margin:0 0 4px}small{color:#6a7080}textarea{width:100%;box-sizing:border-box;height:400px;margin-top:20px;border:0;outline:0;resize:none;font:inherit;color:inherit}</style><main><h1>Re: Homepage draft</h1><small>To: Sara</small><textarea id=m>Hi Sara,\n\nThanks for the notes on the homepage. I agree the first section is too busy, so I am cutting it down to one headline and one button.\n\nYou will have the new version on Thursday. </textarea></main>`;
const art = `<!doctype html><title>Octopus hearts</title><style>body{margin:0;padding:26px 24px;font:16px/1.65 system-ui;color:#23262d;background:#fff}h1{font-size:25px;line-height:1.25;margin:0 0 12px}</style><h1>Why octopuses have three hearts</h1><p>Two of the hearts push blood through the gills. The third sends it around the rest of the body.</p><p>Octopus blood carries oxygen using copper, not iron, which is also why it looks blue.</p><p>The main heart rests while the animal swims, so crawling is often less tiring.</p>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url.startsWith('/mail') ? mail : art); }); await new Promise((r) => srv.listen(0, r));
const base = `localhost:${srv.address().port}`;
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'shots-')), { channel: 'chromium', viewport: null, args: ['--force-device-scale-factor=2', '--window-size=1280,807', `--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker')); const id = new URL(sw.url()).host;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = () => sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); chrome.commands.onCommand.dispatch('open-palette', t); });
const p = ctx.pages()[0]; await p.goto(`http://${base}/mail`); await p.focus('#m'); await p.keyboard.press('Control+End');
await sw.evaluate(async () => { const t = (text, h, x = {}) => { const id = crypto.randomUUID(), at = Date.now() - h * 36e5; return { ['thought:' + id]: { id, text, createdAt: at, touchedAt: at, ...x } }; }; await chrome.storage.local.set({ task: 'Reply to Sara', ...t('Is the domain renewed yet?', 26), ...t('Best way to clean a keyboard', 5, { url: 'https://example.com', pageTitle: 'Keyboard cleaning guide' }), ...t('Book idea for Dad', 2) }); });
const mailShot = await p.screenshot();
await press(); await wait(900); await p.keyboard.type('why do octopuses have three hearts'); await wait(150); await p.screenshot({ path: `${out}/box.png` });
for (let i = 0; i < 34; i++) await p.keyboard.press('Backspace'); await p.keyboard.type(`${base}/octopus`); await p.keyboard.press('Enter'); await wait(1800);
const k = ctx.pages().find((x) => x.url().includes('/octopus')); await k.setViewportSize({ width: 430, height: 560 }); await wait(500); const peekShot = await k.screenshot(); await k.close(); await wait(300);
const o = await ctx.newPage(); await o.setViewportSize({ width: 360, height: 520 }); await sw.evaluate(() => chrome.storage.local.set({ task: '' })); await o.goto(`chrome-extension://${id}/popup.html`); await wait(500);
const h = await o.evaluate(() => document.querySelector('main').getBoundingClientRect().height); await o.setViewportSize({ width: 360, height: Math.ceil(h) }); const panel = await o.screenshot(); await o.close();
// The peek is a separate window, so it is placed over the email here.
const c = await ctx.newPage(); const uri = (b) => `data:image/png;base64,${b.toString('base64')}`;
await c.setContent(`<body style="margin:0;width:1280px;height:720px;position:relative;overflow:hidden"><img src="${uri(mailShot)}" width=1280><div style="position:absolute;right:36px;top:62px;border-radius:10px;overflow:hidden;box-shadow:0 18px 50px #0c12264d;background:#dfe3ea"><div style="height:32px"></div><img src="${uri(peekShot)}" width=430 style="display:block"></div>`); await wait(300); await c.screenshot({ path: `${out}/peek.png` });
await c.setContent(`<body style="margin:0;width:1280px;height:720px;background:#dfe5f2;display:grid;place-items:center"><img src="${uri(panel)}" width=430 style="border-radius:14px;box-shadow:0 18px 50px #0c122640">`); await wait(300); await c.screenshot({ path: `${out}/panel.png` });
await ctx.close(); srv.close();
