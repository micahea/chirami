// Kept short on purpose: people type "node.js" and "vue.js" as searches.
const TLD = /\.(com|org|net|io|dev|app|ai|co|me|edu|gov|et|uk|de|info)$/i;

/** The address to open if the text is clearly one, otherwise null (search it). */
export function asUrl(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  if (/^https?:\/\/[^/]/i.test(t)) return t;
  const host = t.split(/[/?#]/)[0];
  if (/^localhost(:\d+)?$/i.test(host)) return `http://${t}`;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?$/.test(host) && TLD.test(host.replace(/:\d+$/, ''))) return `https://${t}`;
  return null;
}
