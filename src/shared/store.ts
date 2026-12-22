import type { Settings, Thought } from './types';

// Every thought has its own key. With one shared array, two saves at the same
// moment would each write back their own copy and one thought would be lost.
const PREFIX = 'thought:';
const DAY = 86_400_000;

export const defaults: Settings = { cueMinutes: 3, fadeDays: 14 };

export async function addThought(t: Pick<Thought, 'text' | 'url' | 'pageTitle'>) {
  const now = Date.now();
  await putThought({ ...t, id: crypto.randomUUID(), createdAt: now, touchedAt: now });
}

export const putThought = (t: Thought) => chrome.storage.local.set({ [PREFIX + t.id]: t });
export const removeThought = (id: string) => chrome.storage.local.remove(PREFIX + id);

export async function getThought(id: string) {
  const got = await chrome.storage.local.get(PREFIX + id);
  return got[PREFIX + id] as Thought | undefined;
}

export async function listThoughts(fadeDays: number) {
  const all = Object.entries(await chrome.storage.local.get(null))
    .filter(([k]) => k.startsWith(PREFIX))
    .map(([, v]) => v as Thought)
    .sort((a, b) => a.touchedAt - b.touchedAt);
  const cutoff = Date.now() - fadeDays * DAY;
  return {
    active: all.filter((t) => t.touchedAt >= cutoff),
    faded: all.filter((t) => t.touchedAt < cutoff),
  };
}

export async function getSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...defaults, ...(settings as Partial<Settings> | undefined) };
}
export const setSettings = (settings: Settings) => chrome.storage.local.set({ settings });

export async function getTask() {
  const { task } = await chrome.storage.local.get('task');
  return (task as string | undefined) ?? '';
}
export const setTask = (task: string) => chrome.storage.local.set({ task: task.trim() });
