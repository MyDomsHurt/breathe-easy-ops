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

export function shortNotes(job, max = 96) {
  let s = String(job && job.notes || '').replace(/\s+/g, ' ').trim();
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
  const s = String(job && job.notes || '').replace(/\s+/g, ' ').trim();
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

function splitBuiltIn(counts) {
  const b = Number(counts.B || 0);
  const extra = Number(counts.Bh || 0);
  const full = Math.floor(b + 1e-9);
  const halves = Math.round((b - full) * 2);
  counts.B = full;
  counts.Bh = extra + halves;
  return counts;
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
  return splitBuiltIn(counts);
}

export function storedUnits(counts) {
  const out = emptyUnits();
  UNIT_TYPES.forEach((u) => {
    if (u.id === 'Bh') return;
    if (u.id === 'B') {
      out.B = Number(counts && counts.B || 0) + 0.5 * Number(counts && counts.Bh || 0);
      return;
    }
    out[u.id] = Number(counts && counts[u.id] || 0);
  });
  delete out.Bh;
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
  return UNIT_TYPES.reduce((n, u) => {
    if (u.id === 'Bh') return n + 0.5 * Number(counts.Bh || 0);
    return n + Number(counts[u.id] || 0);
  }, 0);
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
