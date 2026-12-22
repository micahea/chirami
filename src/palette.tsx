import '@fontsource/zen-kaku-gothic-new/latin-400.css';
import '@fontsource/zen-kaku-gothic-new/latin-700.css';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Message } from './shared/types';
import './ui.css';

const send = (m: Message) => chrome.runtime.sendMessage(m);

function Palette() {
  const [text, setText] = useState('');
  const [label, setLabel] = useState<string | null>(null);
  const [parked, setParked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    // The fallback window can load before the worker has noted which window it is.
    const ready = async (tries: number) => {
      const r = await send({ type: 'palette-ready' });
      if (r) setLabel(r.label);
      else if (tries) setTimeout(() => void ready(tries - 1), 100);
    };
    void ready(10);
    const focus = () => input.current?.focus();
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, []);
  useEffect(() => {
    if (label === null) return;
    window.focus();
    input.current?.focus();
  }, [label]);

  // Stays empty unless Chirami itself opened this box.
  if (label === null) return null;

  async function submit(park: boolean) {
    const t = text.trim();
    if (!t || busy.current) return;
    busy.current = true;
    if (!park) return void send({ type: 'palette-peek', text: t });
    const res = await send({ type: 'palette-park', text: t });
    if (!res?.ok) {
      busy.current = false;
      return;
    }
    setParked(true);
    setTimeout(() => void send({ type: 'palette-close' }), 900);
  }

  return (
    <main
      className="box"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return; // Enter is still choosing characters
        if (e.key === 'Escape') void send({ type: 'palette-close' });
        if (e.key === 'Enter' && e.target === input.current) {
          e.preventDefault();
          void submit(e.shiftKey);
        }
      }}
    >
      {parked ? (
        <p className="parked" role="status"><b>Parked.</b> Back to: {label}</p>
      ) : (
        <>
          <input
            ref={input} autoFocus value={text} onChange={(e) => setText(e.target.value)}
            placeholder="What just popped up?" aria-label="Your thought" autoComplete="off" spellCheck={false}
          />
          <div className="hints">
            <span className="from" title={label}>Back to: {label}</span>
            <button disabled={!text.trim()} onClick={() => void submit(false)}>Peek <kbd>Enter</kbd></button>
            <button disabled={!text.trim()} onClick={() => void submit(true)}>Park <kbd>Shift Enter</kbd></button>
          </div>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Palette />);
