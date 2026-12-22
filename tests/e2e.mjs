// Runs the built extension in real Chromium. First time: npx playwright install chromium
import { createRequire } from 'node:module';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = path.resolve(import.meta.dirname, '../dist');
const shots = process.env.SHOTS;
const page = (title, body) => `<!doctype html><title>${title}</title><style>body{font:16px/1.6 system-ui;margin:40px;max-width:620px}textarea{width:100%;height:220px;font:inherit}</style>${body}`;
const server = http.createServer((q, r) => {
  const strict = q.url.startsWith('/strict');
  r.writeHead(200, { 'content-type': 'text/html', 'x-frame-options': 'DENY',
    ...(strict ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src 'none'" } : {}) });
  if (q.url.startsWith('/mail') || strict) r.end(page('Client email', '<h1>Re: Homepage draft</h1><textarea id=m>Hi Sara, thanks for the notes. </textarea><script>window.keys=[];addEventListener("keydown",e=>keys.push(e.key),true)</script>'));
  else r.end(page('Article ' + q.url, '<h1>Why octopuses have three hearts</h1><p>Two pump blood to the gills and one to the body.</p><a id=n target=_blank href=/second>Read next</a>'));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'chirami-')), {
  channel: 'chromium', headless: true, viewport: null,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--window-size=1280,860'],
});
await ctx.route(/google\.com/, (r) => r.fulfill({ contentType: 'text/html', body: page('Results', '<h1>Results</h1>') }));
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
const id = new URL(sw.url()).host;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(100); } throw new Error('Timed out: ' + what); };
const press = () => sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); chrome.commands.onCommand.dispatch('open-palette', t); });
const local = () => sw.evaluate(() => chrome.storage.local.get(null));
const live = () => sw.evaluate(() => chrome.storage.session.get(null));
const thoughts = async () => Object.entries(await local()).filter(([k]) => k.startsWith('thought:')).map(([, v]) => v);
const box = (p) => until(() => p.frames().find((f) => f.url().includes('palette.html')), 'thought box');
const shot = (p, n) => shots && p.screenshot({ path: path.join(shots, n + '.png') });
const peekPage = async () => { const { peek } = await until(async () => { const s = await live(); return s.peek && s; }, 'peek'); const url = await until(() => sw.evaluate(async (i) => { const t = await chrome.tabs.get(i); return t.status === 'complete' && t.url; }, peek.tabId), 'peek load'); return until(() => ctx.pages().find((p) => p.url() === url && p !== mail), 'peek page'); };
const barClick = async (p, i) => { const { w, h } = await p.evaluate(() => ({ w: innerWidth, h: innerHeight })); await p.mouse.click(w * [0.17, 0.5, 0.83][i], h - 28); };
let n = 0; const step = async (name, fn) => { try { await fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } };

const mail = ctx.pages()[0] ?? (await ctx.newPage());
await mail.goto(base + '/mail');
await mail.bringToFront();
await mail.focus('#m'); await mail.keyboard.press('End');
await sw.evaluate(() => chrome.storage.local.set({ task: 'Reply to client email' }));

await step('Shift+Enter parks a thought and gives the cursor back', async () => {
  await press(); const f = await box(mail); await f.waitForSelector('input'); await sleep(200);
  await mail.evaluate(() => { keys.length = 0; });
  await mail.keyboard.type('renew the domain'); await shot(mail, '1-box');
  assert.equal(await mail.evaluate(() => keys.length), 0, 'the page saw the typing');
  await mail.keyboard.press('Shift+Enter');
  await f.waitForSelector('.parked'); await shot(mail, '2-parked');
  await until(() => !mail.frames().some((x) => x.url().includes('palette')), 'box closing');
  assert.equal((await thoughts())[0].text, 'renew the domain');
  await mail.keyboard.type('Best, M');
  assert.match(await mail.inputValue('#m'), /Best, M/);
});
await step('Escape and a second shortcut press both close the box', async () => {
  await press(); let f = await box(mail); await f.waitForSelector('input'); await sleep(150);
  await mail.keyboard.press('Escape');
  await until(() => !mail.frames().some((x) => x.url().includes('palette')), 'escape');
  await press(); f = await box(mail); await f.waitForSelector('input'); await press();
  await until(() => !mail.frames().some((x) => x.url().includes('palette')), 'toggle');
  await until(async () => !(await live()).palette, 'state');
});
await step('Enter searches in a small window; Done returns to the work', async () => {
  await press(); const f = await box(mail); await f.waitForSelector('input'); await sleep(150);
  await mail.keyboard.type('why do octopuses have three hearts'); await mail.keyboard.press('Enter');
  const p = await peekPage(); assert.match(p.url(), /google.*octopuses/);
  const type = await sw.evaluate(async () => (await chrome.windows.get((await chrome.storage.session.get('peek')).peek.windowId)).type);
  assert.equal(type, 'popup');
  await p.waitForSelector('[data-chirami=bar]', { state: 'attached' }); await sleep(200);
  await barClick(p, 0); await until(() => p.isClosed(), 'peek closing');
  assert.equal((await live()).peek, undefined);
  assert.ok(await sw.evaluate(async (u) => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].url === u, mail.url()));
});
const peekAt = async (u) => { await press(); const f = await box(mail); await f.waitForSelector('input'); await sleep(150); await mail.keyboard.type(u); await mail.keyboard.press('Enter'); const p = await peekPage(); await p.waitForSelector('[data-chirami=bar]', { state: 'attached' }); await sleep(250); return p; };
await step('New-tab links stay inside the peek; Later parks the page', async () => {
  const p = await peekAt(base.replace('http://', '') + '/first'); await shot(p, '3-peek');
  const tabs = await sw.evaluate(async () => (await chrome.tabs.query({})).length);
  await p.click('#n'); await p.waitForURL('**/second');
  await until(async () => (await sw.evaluate(async () => (await chrome.tabs.query({})).length)) === tabs, 'extra tab closing');
  await p.waitForSelector('[data-chirami=bar]', { state: 'attached' }); await sleep(250);
  await barClick(p, 1); await until(() => p.isClosed(), 'close'); await sleep(300); await shot(mail, '4-later');
  assert.ok((await thoughts()).some((t) => t.url?.endsWith('/second') && t.pageTitle));
});
await step('Pages cannot press the buttons with a script', async () => {
  const p = await peekAt(base + '/first');
  await p.evaluate(() => document.querySelector('[data-chirami=bar]').click()); await sleep(200);
  assert.ok(!p.isClosed()); await barClick(p, 0); await until(() => p.isClosed(), 'close');
});
await step('Make it a tab opens a full tab with a way back', async () => {
  const p = await peekAt(base + '/first'); await barClick(p, 2);
  await until(() => p.isClosed(), 'close');
  const t = await until(() => ctx.pages().find((x) => x.url().endsWith('/first')), 'tab');
  await t.waitForSelector('[data-chirami=pill]', { state: 'attached' }); await t.bringToFront(); await sleep(300); await shot(t, '5-tab');
  await t.goto(base + '/third'); await t.waitForSelector('[data-chirami=pill]', { state: 'attached' }); await sleep(200);
  const h = await t.evaluate(() => innerHeight); await t.mouse.click(80, h - 36);
  await until(() => sw.evaluate(async (u) => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].url === u, mail.url()), 'return');
  await sleep(150); await shot(mail, '6-back');
  assert.deepEqual((await live()).returns, {}); await t.close();
});
await step('The time cue asks when the minutes are up', async () => {
  await sw.evaluate(() => chrome.storage.local.set({ settings: { cueMinutes: 0.02, fadeDays: 14 } }));
  const p = await peekAt(base + '/first'); await sleep(2600); await shot(p, '7-due');
  await sw.evaluate(() => chrome.storage.local.remove('settings')); assert.ok(!p.isClosed());
  await sw.evaluate(async () => chrome.windows.remove((await chrome.storage.session.get('peek')).peek.windowId));
  await until(async () => !(await live()).peek, 'closing with the X');
});
await step('Works on a page with a strict security policy', async () => {
  await mail.goto(base + '/strict'); await press(); const f = await box(mail); await f.waitForSelector('input'); await sleep(150);
  await mail.keyboard.press('Escape'); await until(() => !mail.frames().some((x) => x.url().includes('palette')), 'close');
});
await step('Falls back to a small window on chrome:// pages', async () => {
  await mail.goto('chrome://version'); await press();
  const w = await until(() => ctx.pages().find((p) => p.url().includes('palette.html')), 'fallback window');
  await w.waitForSelector('input'); await w.keyboard.type('fallback thought'); await shot(w, '8-fallback'); await w.keyboard.press('Shift+Enter');
  await until(() => w.isClosed(), 'close'); assert.ok((await thoughts()).some((t) => t.text === 'fallback thought'));
  await mail.goto(base + '/mail');
});
await step('A site that embeds the box itself gets nothing', async () => {
  const p = await ctx.newPage(); await p.goto(base + '/x');
  await p.evaluate((u) => { const f = document.createElement('iframe'); f.src = u; document.body.append(f); }, `chrome-extension://${id}/palette.html`);
  await sleep(500); const f = p.frames().find((x) => x.url().includes('palette')); assert.equal(await f.$('input'), null); await p.close();
});
await step('Panel: finish, keep, let go, undo, fade', async () => {
  await sw.evaluate(async () => { const o = Date.now() - 20 * 864e5; await chrome.storage.local.set({ 'thought:old': { id: 'old', text: 'Compare standing desks', createdAt: o, touchedAt: o } }); });
  const p = await ctx.newPage(); await p.setViewportSize({ width: 360, height: 560 }); await p.goto(`chrome-extension://${id}/popup.html`);
  await p.waitForSelector('h1'); assert.equal(await p.locator('li').count(), 0); await shot(p, '9-panel-working');
  await p.click("text=I'm finished"); await p.waitForSelector('li'); assert.equal(await p.locator('li').count(), 3); await shot(p, '10-panel');
  const first = await p.locator('.thought').first().innerText();
  await p.locator('text=Keep').first().click(); await until(async () => (await p.locator('.thought').first().innerText()) !== first, 'keep moves to the back');
  await p.locator('text=Let go').first().click(); await until(async () => (await p.locator('li').count()) === 2, 'let go');
  await p.click('text=Undo'); await until(async () => (await p.locator('li').count()) === 3, 'undo');
  await p.click('text=See all'); await p.waitForSelector('text=Faded'); await shot(p, '11-all');
  await p.click('text=Bring back'); await until(async () => (await p.locator('text=Faded').count()) === 0, 'bring back');
  await p.click('text=Back'); await p.click('text=Settings'); await shot(p, '12-settings');
  await p.emulateMedia({ colorScheme: 'dark' }); await p.locator('header >> text=Back').click(); await shot(p, '13-dark');
  const keys = await sw.evaluate(async () => (await chrome.commands.getAll()).find((c) => c.name === 'open-palette').shortcut); console.log('     shortcut:', keys);
});
console.log(`${n} passed`); await ctx.close(); server.close();
