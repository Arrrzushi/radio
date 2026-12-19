// @ts-check
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
export const when = (at) => { const d = new Date(at), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000); return days === 0 ? `today at ${t}` : days === 1 ? `yesterday at ${t}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'long' })} at ${t}`; };
export const length = (s) => (s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim());
export const sentence = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}${/[.!?।]$/.test(s) ? '' : '.'}`;
/** The host says “your cousin” to the caller. On a page it is their cousin. @param {string} w */
export const whom = (w) => w.replace(/^your\b/i, 'their');
/** One past call in a list. @param {any} c */
export function tape(c) {
  const li = el('li', '', c.side ? `side-${c.side}` : ''), a = el('a', '', 'tape'), by = el('span', '', 'by'); /** @type {any} */ (a).href = `/calls/${c.id}`;
  by.append(el('b', c.place ? `${c.name} from ${c.place}` : c.name), `${c.forWhom ? `, for ${whom(c.forWhom)}` : ''}. Called ${when(c.at)}, ${length(c.seconds)}.`);
  a.append(el('span', c.ask, 'asked'), el('span', c.point ? `“${sentence(c.point)}”` : c.side ? `${c.sign}. No reason given.` : 'Left before picking a side.', 'quote'), by); li.append(a); return li;
}
