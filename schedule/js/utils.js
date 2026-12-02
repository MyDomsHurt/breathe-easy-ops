import { DISTRICTS, TODAY, UNIT_TYPES } from './config.js?v=3';

export function pad(n) {
  return String(n).padStart(2, '0');
}

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function mondayOf(iso) {
  const d = parseISO(iso);
  const day = d.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  return toISO(d);
}

export function weekDays(mondayIso) {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayIso, i));
}

export function formatDay(iso, opts = {}) {
  const d = parseISO(iso);
  const fmt = {
    weekday: opts.weekday || 'short',
    day: 'numeric',
    month: opts.month || 'short',
  };
  if (opts.year) fmt.year = opts.year;
  return d.toLocaleDateString('en-HK', fmt);
}

export function workWeekDays(mondayIso) {
  return Array.from({ length: 6 }, (_, i) => addDays(mondayIso, i));
}

export function formatWeekLabel(mondayIso, includeSunday) {
  const end = addDays(mondayIso, includeSunday ? 6 : 5);
  const a = parseISO(mondayIso);
  const b = parseISO(end);
  const sameMonth = a.getMonth() === b.getMonth();
  const left = a.toLocaleDateString('en-HK', { day: 'numeric', month: 'short' });
  const right = b.toLocaleDateString('en-HK', { day: 'numeric', month: 'short', year: 'numeric' });
  return sameMonth
    ? `${a.getDate()}–${right}`
    : `${left} – ${right}`;
}

export function mondayOfMonth(yearMonth) {
  return mondayOf(`${yearMonth}-01`);
}

export function monthKey(iso) {
  return String(iso || '').slice(0, 7);
}

export function districtChipsHtml(districts) {
  const list = [...new Set((districts || []).filter(Boolean))];
  if (!list.length) return '';
  return `<span class="dist-chips">${list.map((d) => {
    const meta = DISTRICTS[d];
    const bg = meta?.bg || '#e2e8f0';
    const ink = meta?.text || '#334155';
    return `<span class="dist-chip" style="background:${bg};color:${ink}">${esc(d)}</span>`;
  }).join('')}</span>`;
}

export function isToday(iso) {
  return iso === TODAY;
}

export function isWeekend(iso) {
  const day = parseISO(iso).getDay();
  return day === 0 || day === 6;
}

function rawTime(job) {
  if (job == null) return '';
  if (typeof job === 'object') return job.time;
  return job;
}

/** Minutes from midnight. Blank/unparseable → null. Accepts 9am, 1pm, 13:00, 09.30, 1400, 14;00. */
export function parseTimeToMinutes(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  s = s.split(/\s*=>\s*/).pop().trim();
  s = s.split(/\s*-\s*/)[0].trim();
  const compact = s.toLowerCase().replace(/\s+/g, '').replace(/;/g, ':');
  let m = compact.match(/^(\d{1,2})(?:[:.](\d{2}))?(?:[:.]\d{2})?(am|pm)?$/);
  if (!m) m = compact.match(/^(\d{1,2})(\d{2})(am|pm)?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] != null ? parseInt(m[2], 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(min) || min > 59) return null;
  const ap = m[3] || '';
  if (ap === 'pm' && h < 12) h += 12;
  else if (ap === 'am' && h === 12) h = 0;
  if (h > 23) return null;
  return h * 60 + min;
}

export function formatTime24(raw) {
  const mins = parseTimeToMinutes(raw);
  if (mins == null) return '';
  const h = Math.floor(mins / 60);
  const min = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function normalizeLunch(raw) {
  return formatTime24(raw);
}

export function timeToMinutes(t) {
  const mins = parseTimeToMinutes(t);
  return mins == null ? 9999 : mins;
}

/** Card start time as 24-hour HH:MM. */
export function shortTime(job) {
  const raw = String(rawTime(job) || '').trim();
  if (!raw) return '—';
  return formatTime24(raw) || raw;
}

/** Minutes from midnight for conflict checks. Blank/unparseable times are not conflicts. */
export function startMinutes(job) {
  const raw = String(rawTime(job) || '').trim();
  if (!raw) return null;
  return parseTimeToMinutes(raw);
}

export function shortAddress(job, max = 42) {
  let s = String(job && job.address || '').replace(/\s+/g, ' ').trim();
  if (!s) s = String(job && job.district || '').trim();
  if (!s) return '—';
  if (s.length > max) return `${s.slice(0, max - 1).trim()}…`;
  return s;
}

export function notePlainText(value) {
  return String(value == null ? '' : value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(div|p)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\u00a0/g, ' ');
}

export function shortNotes(job, max = 96) {
  let s = notePlainText(job && job.notes).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/https?:\/\/\S+/gi, '');
  s = s.replace(/\bpin:\s*/gi, '');
  s = s.replace(/\bR[,.]?Q\b/gi, 'RQ');
  s = s.replace(/\s*\/\/\s*/g, ' // ');
  s = s.replace(/\s{2,}/g, ' ').replace(/^\/\/\s*|\s*\/\/$/g, '').trim();
  if (!s) return '';
  if (s.length > max) return `${s.slice(0, max - 1).trim()}…`;
  return s;
}

export const NOTES1_MAX = 150;

export function notes1Text(job) {
  const s = notePlainText(job && job.notes).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > NOTES1_MAX ? s.slice(0, NOTES1_MAX) : s;
}

const ACS_ALIASES = {
  S: 'S',
  W: 'W',
  WP: 'WP',
  B: 'B',
  BH: 'Bh',
  'B½': 'Bh',
  C: 'C',
  UC: 'UC',
  OU: 'OU',
  SWG: 'SwG',
  SW: 'SwG',
};

export function emptyUnits() {
  return Object.fromEntries(UNIT_TYPES.map((u) => [u.id, 0]));
}

export function parseAcs(acs) {
  const counts = emptyUnits();
  if (!acs) return counts;
  const re = /(\d+(?:\.\d+)?)\s*(B½|Bh|WP|SwG|[A-Za-z]+)/gi;
  let m;
  while ((m = re.exec(String(acs))) !== null) {
    const id = ACS_ALIASES[m[2].toUpperCase()];
    if (!id) continue;
    counts[id] = (counts[id] || 0) + parseFloat(m[1]);
  }
  return counts;
}

export function storedUnits(counts) {
  const out = emptyUnits();
  UNIT_TYPES.forEach((u) => {
    out[u.id] = Number(counts && counts[u.id] || 0);
  });
  return out;
}

export function acsLabel(counts) {
  const bits = [];
  UNIT_TYPES.forEach((u) => {
    if (u.id === 'B') {
      if (counts.B > 0) bits.push(counts.B + 'B');
      return;
    }
    if (u.id === 'Bh') {
      if (counts.Bh > 0) bits.push(counts.Bh + 'B½');
      return;
    }
    const n = Number(counts[u.id] || 0);
    if (n) bits.push(n + u.id);
  });
  return bits.join(' ');
}

export function acsTotal(countsOrString) {
  const counts = typeof countsOrString === 'string' || countsOrString == null
    ? parseAcs(countsOrString)
    : countsOrString;
  return UNIT_TYPES.reduce((n, u) => n + Number(counts[u.id] || 0), 0);
}

const JOB_TYPE_IDS = ['cleaning', 'return', 'inspection', 'influencer', 'other'];
const JOB_TYPE_ALIASES = {
  service: 'cleaning',
  collab: 'influencer',
};

export function jobTypeOf(job) {
  const t = String(job && job.job_type || '').toLowerCase().trim();
  const mapped = JOB_TYPE_ALIASES[t] || t;
  if (JOB_TYPE_IDS.includes(mapped)) return mapped;
  if (job && (job.is_return === true || job.is_return === 'true')) return 'return';
  const notes = String(job && job.notes || '').toLowerCase();
  if (notes.includes('influencer')) return 'influencer';
  return 'cleaning';
}

export function jobStatus(job) {
  return job && job.status === 'tentative' ? 'tentative' : 'confirmed';
}

export function formatMoney(n) {
  if (n == null || n === '') return '—';
  return '$' + Math.round(Number(n)).toLocaleString('en-HK');
}

export function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeNoteText(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function decodeNoteText(s) {
  return String(s)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\u00a0/g, ' ');
}

function noteColor(value) {
  const s = String(value || '').trim();
  const hex = s.match(/#([0-9a-f]{3}|[0-9a-f]{6})\b/i);
  if (hex) {
    let h = hex[1].toLowerCase();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return '#' + h;
  }
  const rgb = s.match(/rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)/i);
  if (!rgb) return '';
  const parts = [rgb[1], rgb[2], rgb[3]].map((part) => Math.max(0, Math.min(255, Number(part))));
  return '#' + parts.map((part) => part.toString(16).padStart(2, '0')).join('');
}

function colorFromAttrs(attrs) {
  const style = String(attrs || '').match(/style\s*=\s*(['"])([\s\S]*?)\1/i);
  const named = String(attrs || '').match(/\bcolor\s*=\s*(['"]?)([^"'\s>]+)\1/i);
  return noteColor(style && style[2]) || noteColor(named && named[2]);
}

export function sanitizeNoteHtml(value, max) {
  const src = String(value == null ? '' : value);
  const cap = max == null ? null : Math.max(0, Number(max) || 0);
  if (!/<[a-z!/]/i.test(src)) return cap == null ? src : src.slice(0, cap);
  const out = [];
  const stack = [];
  let used = 0;
  let stopped = false;
  function emitText(chunk) {
    if (stopped) return;
    let text = decodeNoteText(chunk);
    if (cap != null && used + text.length > cap) {
      text = text.slice(0, Math.max(0, cap - used));
      stopped = true;
    }
    used += text.length;
    if (text) out.push(escapeNoteText(text));
  }
  function emit(html) {
    if (!stopped) out.push(html);
  }
  function force(html) {
    out.push(html);
  }
  function openTag(kind, color) {
    if (stopped) return;
    if (kind === 'span') {
      emit('<span style="color:' + color + '">');
      stack.push('span');
      return;
    }
    emit('<' + kind + '>');
    stack.push(kind);
  }
  function closeOpen(kind) {
    const idx = stack.lastIndexOf(kind);
    if (idx < 0) return;
    while (stack.length > idx) {
      const top = stack.pop();
      if (top === 'mark' || top === 'skip') continue;
      force(top === 'span' ? '</span>' : '</' + top + '>');
    }
  }
  function openStyled(attrs) {
    const color = colorFromAttrs(attrs);
    const bold = /font-weight\s*:\s*(bold|[6-9]00)/i.test(attrs);
    const italic = /font-style\s*:\s*italic/i.test(attrs);
    if (!color && !bold && !italic) {
      stack.push('skip');
      return;
    }
    stack.push('mark');
    if (bold) openTag('b');
    if (italic) openTag('i');
    if (color) openTag('span', color);
  }
  function closeStyled() {
    while (stack.length) {
      const top = stack.pop();
      if (top === 'mark' || top === 'skip') return;
      force(top === 'span' ? '</span>' : '</' + top + '>');
    }
  }
  let i = 0;
  while (i < src.length && !stopped) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      emitText(src.slice(i));
      break;
    }
    if (lt > i) emitText(src.slice(i, lt));
    const gt = src.indexOf('>', lt);
    if (gt < 0) {
      emitText(src.slice(lt));
      break;
    }
    const raw = src.slice(lt, gt + 1);
    i = gt + 1;
    const tag = raw.match(/^<\s*(\/)?\s*([a-z0-9]+)\b([^>]*)>$/i);
    if (!tag) continue;
    const closing = !!tag[1];
    const name = tag[2].toLowerCase();
    const attrs = tag[3] || '';
    if (name === 'br') {
      if (out.length) emit('<br>');
      continue;
    }
    if (name === 'div' || name === 'p') {
      if (!closing && out.length) emit('<br>');
      continue;
    }
    if (closing) {
      if (name === 'strong') closeOpen('b');
      else if (name === 'em') closeOpen('i');
      else if (name === 'b' || name === 'i') closeOpen(name);
      else if (name === 'span' || name === 'font') closeStyled();
      continue;
    }
    if (name === 'strong' || name === 'b') openTag('b');
    else if (name === 'em' || name === 'i') openTag('i');
    else if (name === 'span' || name === 'font') openStyled(attrs);
  }
  while (stack.length) {
    const top = stack.pop();
    if (top === 'mark' || top === 'skip') continue;
    force(top === 'span' ? '</span>' : '</' + top + '>');
  }
  return out.join('').replace(/^(?:<br>)+|(?:<br>)+$/g, '');
}

export function noteCardHtml(value) {
  const raw = String(value == null ? '' : value);
  if (!String(raw).trim()) return '';
  if (!/<[a-z!/]/i.test(raw)) return esc(raw);
  return sanitizeNoteHtml(raw);
}

export function firstName(name) {
  if (!name) return 'Job';
  return String(name).trim().split(/\s+/)[0];
}

export function digits(mobile) {
  return String(mobile || '').replace(/[^\d+]/g, '');
}

export function weekNumber(iso) {
  const d = parseISO(iso);
  const start = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d - start) / 86400000 + start.getDay() + 1) / 7);
}

export function uid(prefix = 'job') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
