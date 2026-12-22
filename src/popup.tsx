import '@fontsource/zen-kaku-gothic-new/latin-400.css';
import '@fontsource/zen-kaku-gothic-new/latin-700.css';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  defaults, getSettings, getTask, listThoughts, putThought, removeThought, setSettings, setTask,
} from './shared/store';
import type { Settings, Thought } from './shared/types';
import { asUrl } from './shared/url';
import './ui.css';

function age(ms: number) {
  const mins = Math.round((Date.now() - ms) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  const days = Math.round(mins / 1440);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function Popup() {
  const [task, setTaskState] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [active, setActive] = useState<Thought[]>([]);
  const [faded, setFaded] = useState<Thought[]>([]);
  const [settings, setLocal] = useState<Settings>(defaults);
  const [shortcut, setShortcut] = useState<string | null>(null);
  const [view, setView] = useState<'home' | 'all' | 'settings'>('home');
  const [look, setLook] = useState(false);
  const [gone, setGone] = useState<Thought | null>(null);

  const load = useCallback(async () => {
    const s = await getSettings();
    const { active, faded } = await listThoughts(s.fadeDays);
    setLocal(s);
    setActive(active);
    setFaded(faded);
    setTaskState(await getTask());
  }, []);

  useEffect(() => {
    void load();
    const changed = () => void load();
    chrome.storage.local.onChanged.addListener(changed);
    void chrome.commands.getAll().then((all) =>
      setShortcut(all.find((c) => c.name === 'open-palette')?.shortcut ?? ''));
    return () => chrome.storage.local.onChanged.removeListener(changed);
  }, [load]);

  if (task === null || shortcut === null) return null;

  const update = (s: Partial<Settings>) => void setSettings({ ...settings, ...s });
  const editShortcut = () => {
    // Firefox has a call for this page; Chrome needs its address.
    const ff = chrome.commands as typeof chrome.commands & { openShortcutSettings?: () => Promise<void> };
    if (ff.openShortcutSettings) void ff.openShortcutSettings();
    else void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  };
  const letGo = async (t: Thought) => {
    await removeThought(t.id);
    setGone(t);
  };

  const row = (t: Thought, isFaded = false) => {
    // A typed address reads better as the title of the page it led to.
    const titled = !!t.pageTitle && !!asUrl(t.text);
    return (
    <li key={t.id}>
      <p className="thought">{titled ? t.pageTitle : t.text}</p>
      <p className="meta">{age(t.createdAt)}{t.pageTitle && !titled ? ` · ${t.pageTitle}` : ''}</p>
      <div className="acts">
        <button className="do" onClick={() =>
          void chrome.runtime.sendMessage({ type: 'open-thought', id: t.id }).then(() => window.close())}>
          Peek now
        </button>
        <button onClick={() => void putThought({ ...t, touchedAt: Date.now() })}>{isFaded ? 'Bring back' : 'Keep'}</button>
        <button onClick={() => void letGo(t)}>Let go</button>
      </div>
    </li>
    );
  };

  const undo = gone && (
    <p className="undo" role="status">
      <span>Let go.</span>
      <button onClick={() => { void putThought(gone); setGone(null); }}>Undo</button>
    </p>
  );

  if (view === 'settings') {
    return (
      <main>
        <header><h1>Settings</h1><button className="link" onClick={() => setView('home')}>Back</button></header>
        <label className="field">Ask if I'm done after
          <select value={settings.cueMinutes} onChange={(e) => update({ cueMinutes: +e.target.value })}>
            <option value={3}>3 minutes</option><option value={5}>5 minutes</option>
            <option value={10}>10 minutes</option><option value={0}>Never</option>
          </select>
        </label>
        <label className="field">Let old thoughts fade after
          <select value={settings.fadeDays} onChange={(e) => update({ fadeDays: +e.target.value })}>
            <option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option>
          </select>
        </label>
        <div className="field">Shortcut
          <button className="link" onClick={editShortcut}>{shortcut || 'Not set'} · Change</button>
        </div>
        <p className="note">Your thoughts are saved only in this browser. Searches go to your usual search engine.</p>
      </main>
    );
  }

  if (view === 'all') {
    return (
      <main>
        <header><h1>All parked</h1><button className="link" onClick={() => setView('home')}>Back</button></header>
        {active.length ? <ul>{active.map((t) => row(t))}</ul> : <p className="empty">Nothing parked.</p>}
        {faded.length > 0 && (<><h2>Faded</h2><ul className="faded">{faded.map((t) => row(t, true))}</ul></>)}
        {undo}
      </main>
    );
  }

  const showThoughts = !task || look;
  const more = active.length - 3;
  return (
    <main>
      {task ? (
        <section className="task">
          <p className="meta">Working on</p>
          <h1>{task}</h1>
          <button onClick={() => { void setTask(''); setLook(true); }}>I'm finished</button>
        </section>
      ) : (
        <form className="task" onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          void setTask(draft);
          setDraft('');
          setLook(false);
        }}>
          <label htmlFor="task">What are you working on?</label>
          <div className="line">
            <input id="task" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Reply to client email" autoComplete="off" maxLength={80} />
            <button disabled={!draft.trim()}>Set</button>
          </div>
        </form>
      )}

      {!shortcut && (
        <p className="note warn">No shortcut is set yet. <button className="link" onClick={editShortcut}>Choose one</button></p>
      )}

      {showThoughts ? (
        active.length ? (
          <section>
            <h2>Got a minute for these?</h2>
            <ul>{active.slice(0, 3).map((t) => row(t))}</ul>
          </section>
        ) : (
          !gone && <p className="empty">Nothing parked. When a thought pops up{shortcut && <>, press <kbd>{shortcut}</kbd></>}.</p>
        )
      ) : (
        active.length > 0 && <button className="link later" onClick={() => setLook(true)}>Look at parked thoughts</button>
      )}
      {undo}
      <footer>
        {(more > 0 && showThoughts) || faded.length > 0
          ? <button className="link" onClick={() => setView('all')}>See all</button> : <span />}
        <button className="link" onClick={() => setView('settings')}>Settings</button>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Popup />);
