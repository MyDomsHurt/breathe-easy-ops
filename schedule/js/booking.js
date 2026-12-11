import { DISTRICTS, JOB_TYPES, PAYMENTS, TEAMS, TEAM_META, UNIT_TYPES } from './config.js?v=4';
import { firstEmptySlotIndex, overlapWarning, stackOrderOnSave, suggestTeams, teamMembersOnDay } from './capacity.js?v=5';
import { canPlaceJobOnTeamDay, isCompanyDay, isCrewNote } from './team-day.js?v=5';
import { addJob, allJobs, getJob, isStoreReady, removeJob, updateJob } from './store.js?v=19';
import { allContacts } from './contacts-store.js?v=1';
import { bookingFieldsFromContact, contactPanelPhone, matchesBookingClient } from './contacts-query.js?v=3';
import {
  contactJobsSummary,
  formatContactJobDate,
  splitJobsForContact,
} from './contact-jobs.js?v=4';
import { contactDisplayName } from '../../shared/contact.js';
import { displayNameForEmail } from '../../shared/firebase-config.js';
import { highlightOf } from '../../shared/job.js';
import { acsLabel, emptyUnits, formatDay, formatMoney, formatTime24, jobStatus, jobTypeOf, NOTES1_MAX, notePlainText, parseAcs, sanitizeNoteHtml, shortTime, storedUnits } from './utils.js?v=4';
import { TERRITORIES, composeFullAddress, parseAddress } from './address-parse.js?v=8';
import { composePhone, matchHubspotIdByPhone, parsePhone } from '../../shared/phone-parse.js';

let form = {
  job_id: '',
  client_name: '',
  mobile: '',
  phone_cc: '',
  phone_national: '',
  hubspot_id: '',
  address: '',
  address_line1: '',
  address_street: '',
  address_place: '',
  address_extra: '',
  district: '',
  units: emptyUnits(),
  date: '',
  time: '',
  time_change: '',
  earlyStart: false,
  earlyFinish: false,
  lateStart: false,
  lateFinish: false,
  team_lead: 'Josh',
  job_type: 'cleaning',
  amount: '',
  payment: '',
  notes: '',
  notes_long: '',
  status: 'confirmed',
  created_by: '',
  created_at: '',
  updated_by: '',
  updated_at: '',
  highlight: {},
  changes: [],
  invoice: '',
  receipt: '',
  credit_note: '',
  collab: false,
  stack_order: '',
};

let phoneSnap = null;
let addrSnap = null;
let lastTeamLead = '';

export function storedClientName(name) {
  return String(name == null ? '' : name).trim();
}

export function newBookingPrefill({ date, boardTeams } = {}) {
  const teams = Array.isArray(boardTeams) && boardTeams.length ? boardTeams : TEAMS;
  return {
    date: date || '',
    team_lead: lastTeamLead || teams[0] || '',
  };
}

function $(sel) {
  return document.querySelector(sel);
}

function captureDrawerScroll() {
  const el = document.querySelector('.drawer-body');
  return el ? Number(el.scrollTop) || 0 : 0;
}

function restoreDrawerScroll(y) {
  const el = document.querySelector('.drawer-body');
  if (el) el.scrollTop = y;
}

export function getBookingForm() {
  return form;
}

const WORD_FLAGS = [
  ['earlyStart', 'Early start', 'is-early'],
  ['earlyFinish', 'Early finish', 'is-early'],
  ['lateStart', 'Late start', 'is-late'],
  ['lateFinish', 'Late finish', 'is-late'],
  ['collab', 'Collab', 'is-collab'],
];

export function jobFlagOn(job, key) {
  const value = job && job[key];
  return value === true || value === 'true';
}

function wordFlagButton(source, key, label, tone, extra) {
  const on = jobFlagOn(source, key);
  return '<button type="button" class="word-flag ' + tone + (on ? ' is-on' : '') + '" data-flag="' + key + '"'
    + (extra || '')
    + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
}

function paintWordFlag(key, on) {
  if (typeof document === 'undefined') return;
  const id = key === 'collab' ? 'collabInput' : key + 'Input';
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.classList.toggle('is-on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

export function dayMenuHtml(team, teams) {
  const roster = Array.isArray(teams) && teams.length ? teams : TEAMS;
  const others = roster.filter((name) => name && name !== team);
  return '<button type="button" role="menuitem" data-card-act="swap-day" aria-expanded="false">Swap day</button>'
    + '<div class="card-menu-swap" hidden>'
    + others.map((name) => '<button type="button" role="menuitem" data-card-act="swap-team" data-team="' + escapeAttr(name) + '">' + escapeAttr(name) + '</button>').join('')
    + '</div>';
}

export function cardMenuHtml(job, jobs) {
  const tick = jobStatus(job) === 'tentative'
    ? '<span class="card-menu-tick" aria-hidden="true">✓</span>'
    : '';
  const list = Array.isArray(jobs) ? jobs : allJobs();
  const partner = linkedGhostPartner(job, list);
  const keep = partner
    ? '<button type="button" role="menuitem" data-card-act="keep">Keep this one</button>'
    : '';
  return '<button type="button" role="menuitem" data-card-act="move">Reschedule</button>'
    + '<button type="button" role="menuitem" data-card-act="mark">Flag to Reschedule</button>'
    + '<button type="button" role="menuitem" data-card-act="tentative"><span class="card-menu-label">Tentative</span>' + tick + '</button>'
    + '<button type="button" role="menuitem" data-card-act="ghost">Create ghost appointment</button>'
    + keep
    + '<div class="card-menu-flags">'
    + WORD_FLAGS.map(([key, label, tone]) => wordFlagButton(job, key, label, tone, ' role="menuitem" data-card-act="flag"')).join('')
    + '</div>'
    + '<button type="button" role="menuitem" data-card-act="cancel">Cancel</button>';
}

const GHOST_SKIP_KEYS = new Set([
  'job_id',
  'invoice',
  'receipt',
  'payment',
  'payment_status',
  'transactions',
  'hubspot_deal_id',
  'deal_id',
  'hs_deal_id',
  'hubspot_deal',
  'created_by',
  'created_at',
  'updated_by',
  'updated_at',
  'changes',
  'deleted',
  'cancelled',
  'ghost',
  'ghost_of',
  'audit_diffs',
  'stack_order',
  'source',
  'week',
  'month',
  'team_members',
  'is_return',
  'lunch',
  'day_slots',
  'day_full',
  'day_locked',
  'day_unlocked',
  'day_mark',
  'highlight_members',
  'slot',
  'units',
]);

const GHOST_COMMERCIAL_KEYS = [
  'invoice',
  'receipt',
  'payment',
  'payment_status',
  'credit_note',
  'amount',
  'job_type',
];

function ghostFieldMissing(value) {
  if (value == null) return true;
  return String(value).trim() === '';
}

function ghostDealKey(key) {
  return /deal/i.test(String(key || ''));
}

function ghostSlot(dest) {
  if (!dest || dest.slot == null || dest.slot === '') return null;
  const n = Number(dest.slot);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export function jobIsGhost(job) {
  return !!(job && (job.ghost === true || job.ghost === 'true'));
}

export function jobShowsGhostHold(job, jobs) {
  if (!job || !job.job_id) return false;
  if (jobIsGhost(job)) return true;
  const list = Array.isArray(jobs) ? jobs : allJobs();
  return !!linkedGhostPartner(job, list);
}

export function linkedGhostPartner(job, jobs) {
  if (!job || !job.job_id) return null;
  const list = Array.isArray(jobs) ? jobs : [];
  const alive = (row) => row
    && row.job_id
    && row.job_id !== job.job_id
    && row.deleted !== true
    && row.deleted !== 'true'
    && row.cancelled !== true
    && row.cancelled !== 'true';
  if (!ghostFieldMissing(job.ghost_of)) {
    const partner = list.find((row) => alive(row) && row.job_id === job.ghost_of);
    if (partner) return partner;
  }
  return list.find((row) => alive(row) && jobIsGhost(row) && row.ghost_of === job.job_id) || null;
}

export function ghostJobInput(src, dest) {
  const source = src && typeof src === 'object' ? src : {};
  const input = {};
  Object.keys(source).forEach((key) => {
    if (GHOST_SKIP_KEYS.has(key) || ghostDealKey(key)) return;
    input[key] = source[key];
  });
  const date = dest && dest.date ? dest.date : (source.date || '');
  const team = dest && (dest.team || dest.team_lead) ? (dest.team || dest.team_lead) : (source.team_lead || '');
  input.date = date;
  input.team_lead = team;
  input.time = source.time || '';
  input.status = 'tentative';
  input.ghost = true;
  input.ghost_of = source.job_id || '';
  input.job_id = mintJobId({ date, team_lead: team });
  input.invoice = '';
  input.receipt = '';
  input.payment = '';
  input.payment_status = '';
  const slot = ghostSlot(dest);
  if (slot != null) input.stack_order = slot;
  return input;
}

export function ghostHoldLine(job, original) {
  if (!jobIsGhost(job)) return '';
  const client = storedClientName(job.client_name) || '—';
  let when = '—';
  if (original) {
    const day = original.date ? formatDay(original.date) : '';
    const clock = shortTime(original);
    const time = clock && clock !== '—' ? clock : '';
    when = [day, time].filter(Boolean).join(' ') || '—';
  }
  return 'Hold for ' + client + '. Original is ' + when + '.';
}

function ghostHoldHtml() {
  if (!jobIsGhost(form)) return '';
  const original = form.ghost_of ? getJob(form.ghost_of) : null;
  const text = ghostHoldLine(form, original);
  if (!text) return '';
  return '<p class="ghost-hold-line">' + escapeAttr(text) + '</p>';
}

export function createGhostJob(srcId, dest, io = {}) {
  const get = io.getJob || getJob;
  const list = io.allJobs || allJobs;
  const add = io.addJob || addJob;
  const canPlace = io.canPlaceJobOnTeamDay || canPlaceJobOnTeamDay;
  const emptySlot = io.firstEmptySlotIndex || firstEmptySlotIndex;
  const src = get(srcId);
  if (!src || !dest || !dest.date || !dest.team) return { error: 'missing' };
  const jobs = list();
  if (!canPlace(jobs, dest.date, dest.team, null)) return { error: 'That day is closed' };
  const chosen = ghostSlot(dest);
  const slot = chosen != null ? chosen : emptySlot(jobs, dest.date, dest.team, null);
  const input = ghostJobInput(src, { date: dest.date, team: dest.team, slot });
  const created = add(input);
  if (!created) return { error: 'Could not save' };
  return { job: created };
}

export function keepPatch(job, other) {
  const patch = { ghost: false, ghost_of: '' };
  const target = job && typeof job === 'object' ? job : {};
  const source = other && typeof other === 'object' ? other : {};
  GHOST_COMMERCIAL_KEYS.forEach((key) => {
    if (ghostFieldMissing(target[key]) && !ghostFieldMissing(source[key])) patch[key] = source[key];
  });
  Object.keys(source).forEach((key) => {
    if (!ghostDealKey(key)) return;
    if (ghostFieldMissing(target[key]) && !ghostFieldMissing(source[key])) patch[key] = source[key];
  });
  return patch;
}

export function keepLinkedJob(jobId, io = {}) {
  const get = io.getJob || getJob;
  const list = io.allJobs || allJobs;
  const update = io.updateJob || updateJob;
  const remove = io.removeJob || removeJob;
  const job = get(jobId);
  if (!job) return { error: 'missing' };
  const other = linkedGhostPartner(job, list());
  if (!other) return { error: 'unlinked' };
  const patch = keepPatch(job, other);
  const saved = update(job.job_id, patch);
  if (!saved) return { error: 'Could not save' };
  remove(other.job_id);
  return { kept: saved, removedId: other.job_id };
}

function aliveJob(job) {
  return !!(job && job.deleted !== true && job.deleted !== 'true');
}

export function swapTeamDay(date, teamA, teamB, io = {}) {
  const day = String(date || '').trim();
  const from = String(teamA || '').trim();
  const to = String(teamB || '').trim();
  if (!day || !from || !to || from === to) return { error: 'missing' };
  const listFn = io.allJobs || allJobs;
  const update = io.updateJob || updateJob;
  const list = listFn() || [];
  const onTeam = (job, team) => aliveJob(job) && job.date === day && job.team_lead === team;
  const jobsA = list.filter((job) => onTeam(job, from) && !isCrewNote(job) && !isCompanyDay(job));
  const jobsB = list.filter((job) => onTeam(job, to) && !isCrewNote(job) && !isCompanyDay(job));
  const moved = [];
  function moveJob(job, team) {
    const saved = update(job.job_id, {
      team_lead: team,
      team_members: job.team_members == null ? '' : job.team_members,
    });
    if (saved) moved.push(saved);
  }
  jobsA.forEach((job) => moveJob(job, to));
  jobsB.forEach((job) => moveJob(job, from));
  return { date: day, teamA: from, teamB: to, moved };
}

export function toggleJobTimeFlag(jobId, key) {
  if (!WORD_FLAGS.some(([name]) => name === key)) return null;
  const job = getJob(jobId);
  if (!job) return null;
  const nextOn = !jobFlagOn(job, key);
  const saved = updateJob(jobId, { [key]: nextOn });
  if (form && form.job_id === jobId) {
    form[key] = nextOn;
    paintWordFlag(key, nextOn);
  }
  return saved;
}

export function mintJobId(formState) {
  const date = String((formState && formState.date) || 'undated');
  const team = String((formState && formState.team_lead) || 'team').toLowerCase().replace(/\s+/g, '-');
  const rand = Math.random().toString(36).slice(2, 7);
  return `${date}-${team}-${Date.now().toString(36)}-${rand}`;
}

function unitNumber(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return 0;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export function paintAcsPad() {
  UNIT_TYPES.forEach((u) => {
    const n = Number(form.units[u.id] || 0);
    const input = document.querySelector('[data-unit="' + u.id + '"]');
    if (!input) return;
    if (input.classList && typeof input.classList.toggle === 'function') {
      input.classList.toggle('on', n > 0);
    }
    if (typeof document === 'undefined' || document.activeElement !== input) {
      input.value = n ? String(n) : '';
    }
  });
  const preview = document.querySelector('.acs-preview');
  if (preview) preview.textContent = acsLabel(form.units) || '—';
}

export function setUnitCount(id, raw) {
  form.units[id] = unitNumber(raw);
  paintAcsPad();
  return form.units[id] || 0;
}

export function applyUnitDelta(id, delta) {
  const next = (Number(form.units[id]) || 0) + Number(delta || 0);
  return setUnitCount(id, next);
}

const PAYMENT_ALIASES = {
  unpaid: 'Unpaid',
  paid: 'Paid',
  free: 'Free',
  deposit: 'Deposit',
  'bank transfer/fps': 'Bank Transfer/FPS',
  'bank transfer': 'Bank Transfer/FPS',
  fps: 'Bank Transfer/FPS',
  'payme / fps': 'Bank Transfer/FPS',
  bt: 'Bank Transfer/FPS',
  payme: 'PayMe',
  cash: 'Cash',
  cheque: 'Cheque',
  check: 'Cheque',
};

function paymentChoices(current) {
  const list = PAYMENTS.slice();
  if (current === 'Paid' && list.indexOf('Paid') === -1) list.push('Paid');
  return list;
}

function normalizePaymentLabel(raw, status) {
  const s = String(raw || '').trim();
  if (s === 'Paid' || PAYMENTS.includes(s)) return s;
  const lower = s.toLowerCase();
  const mapped = PAYMENT_ALIASES[lower];
  if (mapped) return mapped;
  if (lower === 'visa') return 'Bank Transfer/FPS';
  if (!s && String(status || '').trim().toUpperCase() === 'UNPAID') return 'Unpaid';
  return '';
}

function paymentStatusFromLabel(label) {
  const s = String(label || '').trim().toLowerCase();
  if (!s) return '';
  return s === 'unpaid' ? 'UNPAID' : 'PAID';
}

function blankTransaction() {
  return { payment: '', amount: '', invoice: '', receipt: '', credit_note: '' };
}

function transactionFromRaw(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  let amount = '';
  if (src.amount != null && src.amount !== '') {
    const n = Number(src.amount);
    if (Number.isFinite(n)) amount = n;
  }
  return {
    payment: normalizePaymentLabel(src.payment, src.payment_status),
    amount,
    invoice: stripDocRef('invoice', src.invoice),
    receipt: stripDocRef('receipt', src.receipt),
    credit_note: stripDocRef('credit_note', src.credit_note),
  };
}

function storedTransaction(tx, jobType) {
  const src = tx && typeof tx === 'object' ? tx : {};
  const payment = src.payment == null ? '' : String(src.payment);
  const amount = jobType === 'cleaning'
    ? (src.amount === '' || src.amount == null ? null : Number(src.amount))
    : null;
  return {
    payment,
    payment_status: paymentStatusFromLabel(payment),
    amount,
    invoice: storedDocRef('invoice', src.invoice),
    receipt: storedDocRef('receipt', src.receipt),
    credit_note: storedDocRef('credit_note', src.credit_note),
  };
}

export function bridgeJobTransactions(input, mode) {
  if (mode === 'save') {
    const jobType = input && input.job_type;
    const given = Array.isArray(input && input.transactions) && input.transactions.length
      ? input.transactions
      : null;
    const list = given || transactionsFromJob(input);
    const transactions = list.map((tx) => storedTransaction(tx, jobType));
    const out = { transactions };
    if (transactions.length === 1) {
      const one = transactions[0];
      out.payment = one.payment;
      out.payment_status = one.payment_status;
      out.amount = one.amount;
      out.invoice = one.invoice;
      out.receipt = one.receipt;
      out.credit_note = one.credit_note;
    }
    return out;
  }
  return transactionsFromJob(input);
}

function transactionsFromJob(job) {
  const stored = Array.isArray(job && job.transactions) ? job.transactions : [];
  if (stored.length) return stored.map(transactionFromRaw);
  return [transactionFromRaw(job || blankTransaction())];
}

function syncLegacyMoney() {
  const tx = form.transactions && form.transactions[0] ? form.transactions[0] : blankTransaction();
  form.payment = tx.payment;
  form.amount = tx.amount;
  form.invoice = tx.invoice;
  form.receipt = tx.receipt;
  form.credit_note = tx.credit_note;
}

const DOC_REFS = {
  invoice: { prefix: 'Inv', strip: /^(invoice|inv)[\s-]*/i },
  receipt: { prefix: 'R', strip: /^(receipt|rec|r)[\s-]*/i },
  credit_note: { prefix: 'CN', strip: /^(credit[\s-]*note|cn)[\s-]*/i },
};

export function stripDocRef(kind, raw) {
  const spec = DOC_REFS[kind];
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (spec) s = s.replace(spec.strip, '');
  return s.replace(/\D/g, '');
}

export function storedDocRef(kind, raw) {
  const n = stripDocRef(kind, raw);
  if (!n) return '';
  const spec = DOC_REFS[kind];
  return spec ? spec.prefix + ' ' + n : n;
}

function prefixFieldHtml(key, label, prefix, id, value, hold) {
  const idAttr = id ? ` id="${id}"` : '';
  return `<div class="field${hold ? fieldClass(key) : ''}">
            <label>${label}</label>
            <div class="prefix-well" style="max-width:100%">
              <span class="prefix-text">${prefix}</span>
              <input${idAttr} data-tx-field="${key}" value="${escapeAttr(value)}" inputmode="numeric" autocomplete="off" aria-label="${label} number" />
            </div>
            ${hold ? holdChip(key, label.toLowerCase()) : ''}
          </div>`;
}

function transactionIndex(el) {
  const block = el.closest ? el.closest('[data-tx]') : null;
  if (!block || !block.dataset || block.dataset.tx == null || block.dataset.tx === '') return 0;
  const n = Number(block.dataset.tx);
  return Number.isFinite(n) ? n : 0;
}

function transactionField(el) {
  if (el.dataset && el.dataset.txField) return el.dataset.txField;
  if (el.id === 'amountInput') return 'amount';
  if (el.id === 'paymentSelect') return 'payment';
  if (el.id === 'invoiceInput') return 'invoice';
  if (el.id === 'receiptInput') return 'receipt';
  if (el.id === 'creditNoteInput') return 'credit_note';
  return '';
}

function bindTransactions(root) {
  const seen = [];
  function add(el) {
    if (!el || seen.indexOf(el) !== -1) return;
    seen.push(el);
  }
  const found = root && root.querySelectorAll ? root.querySelectorAll('[data-tx-field]') : [];
  if (found && found.forEach) found.forEach(add);
  ['amountInput', 'paymentSelect', 'invoiceInput', 'receiptInput', 'creditNoteInput'].forEach((id) => {
    add(typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null);
  });
  seen.forEach((el) => {
    const index = transactionIndex(el);
    const field = transactionField(el);
    if (!field) return;
    const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(eventName, () => {
      if (!form.transactions || !form.transactions[index]) return;
      if (field === 'amount') {
        form.transactions[index].amount = el.value === '' ? '' : Number(el.value);
      } else if (field === 'payment') {
        form.transactions[index].payment = el.value;
      } else {
        const n = stripDocRef(field, el.value);
        if (el.value !== n) el.value = n;
        form.transactions[index][field] = n;
      }
      if (index === 0) syncLegacyMoney();
    });
  });
  const addBtn = $('#addTransaction');
  if (addBtn) {
    addBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (!Array.isArray(form.transactions)) form.transactions = [];
      form.transactions.push(blankTransaction());
      renderForm();
    });
  }
  const removes = root && root.querySelectorAll ? root.querySelectorAll('[data-tx-remove]') : [];
  removes.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const index = Number(btn.dataset.txRemove);
      if (!(index > 0) || !form.transactions[index]) return;
      form.transactions.splice(index, 1);
      syncLegacyMoney();
      renderForm();
    });
  });
}

function held(key) {
  return !!(form.highlight && form.highlight[key]);
}

function holdChip(key, label) {
  const on = held(key);
  const name = escapeAttr(label);
  return `<button type="button" class="hold-chip${on ? ' on' : ''}" data-hold="${escapeAttr(key)}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${name}" title="${name}"></button>`;
}

function fieldClass(key) {
  return held(key) ? ' is-hold' : '';
}

function formatLogAt(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || '');
  return d.toLocaleString('en-HK', {
    timeZone: 'Asia/Hong_Kong',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function diffSentenceHtml(diff) {
  if (diff && diff.field === 'Time change' && String(diff.to || '') === 'declined') {
    const from = diff.from && diff.from !== '—' ? String(diff.from) : '';
    const sentence = from ? `Proposed time ${from} was declined` : 'Proposed time was declined';
    return `<p class="log-sentence">${escapeAttr(sentence)}</p>`;
  }
  return `<p class="log-sentence"><span class="log-field">${escapeAttr(diff.field)}</span> changed from <span class="log-old">${escapeAttr(diff.from)}</span> to <span class="log-new">${escapeAttr(diff.to)}</span></p>`;
}

function logFallback(action) {
  if (action === 'created') return 'Job created';
  if (action === 'tentative') return 'Marked tentative';
  if (action === 'moved') return 'Moved';
  return 'Saved';
}

function changeLogBody(changes) {
  const rows = Array.isArray(changes) ? changes.slice().reverse() : [];
  if (!rows.length) return '<p class="log-empty">no changes yet</p>';
  return rows.map((row) => {
    const diffs = Array.isArray(row.diffs) ? row.diffs : [];
    const sentences = diffs.length
      ? diffs.map((d) => diffSentenceHtml(d)).join('')
      : `<p class="log-sentence log-fallback">${escapeAttr(logFallback(row.action))}</p>`;
    return `<article class="log-entry">
        <p class="log-meta">${escapeAttr(formatLogAt(row.at))} · ${escapeAttr(displayNameForEmail(row.by))}</p>
        ${sentences}
      </article>`;
  }).join('');
}

function findContactByHubspotId(contacts, id) {
  const sid = String(id || '').trim();
  if (!sid) return null;
  const found = (contacts || []).find((c) => String(c && c.hubspot_id || '') === sid);
  return found || { hubspot_id: sid };
}

function fieldText(value) {
  return value == null ? '' : String(value).trim();
}

function hasWord(block, word) {
  const w = fieldText(word);
  if (!w) return true;
  return fieldText(block).toLowerCase().indexOf(w.toLowerCase()) !== -1;
}

function addressBlock(c) {
  const full = fieldText(c && c.address);
  const line1 = fieldText(c && c.address_line1);
  const street = fieldText(c && c.address_street);
  const place = fieldText(c && c.address_place);
  const territory = fieldText(c && c.address_territory);
  let block = full || [line1, street].filter(Boolean).join(', ');
  if (place && !hasWord(block, place)) block = block ? block + ', ' + place : place;
  if (territory && !hasWord(block, territory)) block = block ? block + ', ' + territory : territory;
  return block;
}

function kvRow(label, value) {
  const v = fieldText(value);
  if (!v) return '';
  return `<div class="contact-kv"><dt>${escapeAttr(label)}</dt><dd>${escapeAttr(v)}</dd></div>`;
}

function copyButton(kind) {
  return `<button type="button" class="copy-btn" data-copy="${escapeAttr(kind)}">Copy</button>`;
}

const NOTE_SHADES = [
  { name: 'Red', hex: '#EF4444' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Purple', hex: '#A855F7' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Black', hex: '#111827' },
];

function noteColorControlHtml() {
  const shades = NOTE_SHADES.map((shade) => {
    return '<button type="button" class="note-shade" role="menuitem" data-note-color="' + shade.hex + '" aria-label="' + escapeAttr(shade.name) + '" title="' + escapeAttr(shade.name) + '" style="background:' + shade.hex + '"></button>';
  }).join('');
  return '<span class="note-color-wrap">'
    + '<button type="button" class="note-color-btn" data-note-color-open aria-label="Colour" aria-haspopup="menu" aria-expanded="false" style="background:#ffffff"></button>'
    + '<span class="note-color-menu" role="menu" hidden>' + shades + '</span>'
    + '</span>';
}

function kvCopyRow(label, value) {
  const v = fieldText(value);
  if (!v) return '';
  return `<div class="contact-kv"><dt>${escapeAttr(label)}</dt><dd><span class="copy-src">${escapeAttr(v)}</span>${copyButton('address')}</dd></div>`;
}

const CONTACT_PROPS = [
  ['Description', 'description'],
  ['Stream', 'stream'],
  ['CRM Tag', 'tag'],
  ['Groups', 'groups'],
  ['Language', 'language'],
  ['Lost Reason', 'lost_reason'],
  ['Profile Phone Number', 'phone'],
  ['Phone Number', 'phone_number'],
  ['Alternate Contact', 'alternate_contact'],
  ['Recent Deal Close Date', 'recent_deal_close_date'],
  ['Full Address 1', 'address'],
  ['Full Address 2', 'full_address_2'],
  ['Street Address', 'street_address'],
  ['Recent Deal Amount', 'recent_deal_amount'],
  ['Full Contact Name', 'full_contact_name'],
  ['Billing Street', 'address_street'],
  ['Billing City', 'address_place'],
  ['Billing State', 'address_territory'],
  ['Instagram', 'instagram'],
  ['Followers by K', 'followers_by_k'],
  ['Birthday', 'birthday'],
  ['Formatted Phone Number', 'formatted_phone_number'],
  ['Record ID', 'hubspot_id'],
];

function propDisplay(value) {
  if (value == null) return '';
  const v = String(value).trim();
  if (!v) return '';
  const iso = /^(\d{4}-\d{2}-\d{2})T/.exec(v);
  if (!iso) return v;
  return formatContactJobDate(iso[1]) || iso[1];
}

function contactPropRow(label, value, kind) {
  const v = fieldText(propDisplay(value));
  if (!v) return '';
  return `<div class="contact-kv contact-prop"><dt>${escapeAttr(label)}</dt><dd><span class="copy-src">${escapeAttr(v)}</span>${copyButton(kind)}</dd></div>`;
}

function cardPhoneValue(c, form, jobs) {
  return contactPanelPhone(c, { form, jobs });
}

function contactPropsHtml(c, form, jobs) {
  return CONTACT_PROPS.map(([label, key]) => {
    const value = key === 'phone' ? cardPhoneValue(c, form, jobs) : (c && c[key]);
    return contactPropRow(label, value, key);
  }).join('');
}

function noteAreaText(id) {
  const el = document.getElementById(id);
  if (!el) return '';
  if (typeof el.value === 'string' && el.value) return el.value;
  return el.textContent || '';
}

function noteHasMarkup(value) {
  return /<[a-z!/]/i.test(String(value || ''));
}

function noteBoxHtml(id, placeholder, copyKind, label, long, labelHtml, countHtml) {
  return `<div class="note-box">
    <div class="notes-head">
      ${labelHtml || ''}
      <div class="note-tools" role="toolbar" aria-label="${escapeAttr(label)}">
        <button type="button" class="note-tool" data-note-cmd="bold" aria-label="Bold"><b>B</b></button>
        <button type="button" class="note-tool" data-note-cmd="italic" aria-label="Italic"><i>I</i></button>
        ${noteColorControlHtml()}
      </div>
      ${copyButton(copyKind)}
    </div>
    <div class="copy-field">
      <div id="${id}" class="note-area${long ? ' notes-long' : ''}" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="${escapeAttr(placeholder)}"></div>
      ${holdChip(long ? 'notes_long' : 'notes', long ? 'notes 2' : 'notes 1')}
    </div>
    ${countHtml || ''}
  </div>`;
}

function fillNoteArea(area, value) {
  if (!area) return;
  const raw = String(value || '');
  if (noteHasMarkup(raw)) area.innerHTML = sanitizeNoteHtml(raw);
  else area.textContent = raw;
}

function savedNoteRange(area) {
  const sel = window.getSelection ? window.getSelection() : null;
  if (!sel || !sel.rangeCount || !area) return null;
  const range = sel.getRangeAt(0);
  return area.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}

function restoreNoteRange(area, range) {
  if (!range) return;
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
  if (area && area.focus) area.focus();
}

function bindNoteArea(id, key, max) {
  const area = document.getElementById(id);
  if (!area) return;
  fillNoteArea(area, form[key]);
  const box = area.closest ? area.closest('.note-box') : null;
  let range = null;
  const sync = () => {
    const html = max ? sanitizeNoteHtml(area.innerHTML, max) : sanitizeNoteHtml(area.innerHTML);
    const plain = notePlainText(html);
    if (max && notePlainText(area.innerHTML).length > max) {
      if (noteHasMarkup(html)) area.innerHTML = html;
      else area.textContent = plain;
    }
    form[key] = html;
    if (key === 'notes') {
      const count = $('#notes1Count');
      if (count) count.textContent = `${plain.length}/${max}`;
    }
  };
  area.addEventListener('input', sync);
  if (!box || !box.querySelectorAll) return;
  box.querySelectorAll('[data-note-cmd]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => {
      if (e.preventDefault) e.preventDefault();
      range = savedNoteRange(area);
    });
    btn.addEventListener('click', (e) => {
      if (e.preventDefault) e.preventDefault();
      const live = savedNoteRange(area);
      if (live) range = live;
      if (area.focus) area.focus();
      restoreNoteRange(area, range);
      document.execCommand(btn.dataset.noteCmd, false, null);
      sync();
    });
  });
  const openBtn = box.querySelector ? box.querySelector('[data-note-color-open]') : null;
  const menu = box.querySelector ? box.querySelector('.note-color-menu') : null;
  const keepRange = () => {
    const live = savedNoteRange(area);
    if (live) range = live;
  };
  if (openBtn && menu) {
    openBtn.addEventListener('mousedown', (e) => {
      if (e.preventDefault) e.preventDefault();
      keepRange();
    });
    openBtn.addEventListener('click', (e) => {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      const opening = !!menu.hidden;
      if (document.querySelectorAll) {
        document.querySelectorAll('.note-color-menu').forEach((other) => {
          if (other === menu) return;
          other.hidden = true;
          const otherBtn = other.parentElement && other.parentElement.querySelector('[data-note-color-open]');
          if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
        });
      }
      menu.hidden = !opening;
      openBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    });
  }
  box.querySelectorAll('[data-note-color]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      keepRange();
    });
    btn.addEventListener('click', (e) => {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      keepRange();
      if (area.focus) area.focus();
      restoreNoteRange(area, range);
      const hex = btn.getAttribute('data-note-color');
      document.execCommand('foreColor', false, hex);
      if (openBtn) openBtn.style.background = hex;
      if (menu) menu.hidden = true;
      if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
      sync();
    });
  });
  if (!bindNoteArea.outside && document.addEventListener) {
    bindNoteArea.outside = true;
    document.addEventListener('click', () => {
      if (!document.querySelectorAll) return;
      document.querySelectorAll('.note-color-menu').forEach((other) => {
        other.hidden = true;
        const otherBtn = other.parentElement && other.parentElement.querySelector('[data-note-color-open]');
        if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }
}

function copyFieldText(btn) {
  const kind = (btn && btn.dataset && btn.dataset.copy) || '';
  let text = '';
  if (kind === 'notes') text = noteAreaText('notesInput');
  else if (kind === 'notes2') text = noteAreaText('notesLongInput');
  else {
    const src = btn.parentElement && btn.parentElement.querySelector('.copy-src');
    text = src ? src.textContent : '';
  }
  const show = (label) => {
    btn.textContent = label;
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => { btn.textContent = 'Copy'; }, 1000);
  };
  try {
    const write = navigator.clipboard && navigator.clipboard.writeText;
    if (typeof write !== 'function') {
      show('Copy failed');
      return;
    }
    Promise.resolve(write.call(navigator.clipboard, String(text))).then(
      () => show('Copied'),
      () => show('Copy failed')
    );
  } catch (err) {
    show('Copy failed');
  }
}

function bindCopyButtons(root) {
  if (!root || root.dataset.copyBound === '1') return;
  root.dataset.copyBound = '1';
  root.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('.copy-btn') : null;
    if (!btn || !root.contains(btn)) return;
    e.preventDefault();
    e.stopPropagation();
    copyFieldText(btn);
  });
}

// Open rows for the contact card beside the drawer. A new contact, or a closed card, clears the set.
let profileContactId = '';
const profileOpenIds = new Set();

export function setProfileTreeContact(contactId) {
  const id = String(contactId || '');
  if (id === profileContactId) return;
  profileContactId = id;
  profileOpenIds.clear();
}

export function toggleProfileJobRow(jobId) {
  const id = String(jobId || '');
  if (!id) return false;
  if (profileOpenIds.has(id)) {
    profileOpenIds.delete(id);
    return false;
  }
  profileOpenIds.add(id);
  return true;
}

const PROFILE_TYPE_LABEL = {
  cleaning: 'Service',
  return: 'Return',
  inspection: 'Inspection',
  influencer: 'Collab',
  other: 'Other',
};

const PROFILE_FLAGS = [
  ['earlyStart', 'Early start'],
  ['earlyFinish', 'Early finish'],
  ['lateStart', 'Late start'],
  ['lateFinish', 'Late finish'],
];

function profileRowWhen(job) {
  const iso = fieldText(job && job.date);
  return formatContactJobDate(iso) || iso;
}

function profileRowOpen(jobId) {
  const id = fieldText(jobId);
  return !!id && profileOpenIds.has(id);
}

function profileBadgeKind(token) {
  if (/WP/i.test(token)) return 'w';
  if (/^\d+(?:\.\d+)?S$/i.test(token)) return 's';
  if (/^\d+(?:\.\d+)?W$/i.test(token)) return 'w';
  if (/B/i.test(token)) return 'b';
  return 'x';
}

function profileTreeKv(label, value) {
  const v = fieldText(value);
  if (!v) return '';
  return `<div class="job-tree-kv"><span class="job-tree-k">${escapeAttr(label)}</span><span class="job-tree-v">${escapeAttr(v)}</span></div>`;
}

function profileTreeSec(inner, extra) {
  if (!fieldText(inner)) return '';
  const cls = extra ? `job-tree-sec ${extra}` : 'job-tree-sec';
  return `<div class="${cls}">${inner}</div>`;
}

function profileJobAddress(job) {
  const full = fieldText(job && job.address);
  if (full) return full;
  return [
    job && job.address_line1,
    job && job.address_street,
    job && job.address_place,
    job && job.address_territory,
    job && job.district,
  ].map(fieldText).filter(Boolean).join(', ');
}

function profileMoneyText(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return formatMoney(n);
}

function profileMoneyCell(label, value) {
  const v = fieldText(value);
  if (!v) return '';
  return `<div class="job-tree-cell"><span class="job-tree-k">${escapeAttr(label)}</span><span class="job-tree-v">${escapeAttr(v)}</span></div>`;
}

function profileMoneyGrid(src) {
  const cells = [
    profileMoneyCell('Amount', profileMoneyText(src && src.amount)),
    profileMoneyCell('Payment', src && src.payment),
    profileMoneyCell('Invoice', src && src.invoice),
    profileMoneyCell('Receipt', src && src.receipt),
    profileMoneyCell('Credit note', src && src.credit_note),
  ].join('');
  if (!cells) return '';
  return `<div class="job-tree-money">${cells}</div>`;
}

function profileNoteLines(value) {
  if (typeof value === 'string') {
    const line = notePlainText(value).trim();
    return line ? [line] : [];
  }
  if (!Array.isArray(value)) return [];
  const out = [];
  value.forEach((item) => {
    if (item == null) return;
    const raw = typeof item === 'string' ? item : (item.text || item.body || item.note || '');
    const line = notePlainText(raw).trim();
    if (line) out.push(line);
  });
  return out;
}

function profileUnitSec(job) {
  const raw = fieldText(job && job.acs);
  if (!raw) return '';
  const label = acsLabel(parseAcs(raw));
  if (!label) return '';
  const chips = label.split(/\s+/).filter(Boolean).map((tok) => (
    `<span class="live-u live-u-${profileBadgeKind(tok)}">${escapeAttr(tok)}</span>`
  )).join('');
  return profileTreeSec(`<div class="job-tree-k">Units</div><span class="live-units">${chips}</span>`, 'job-tree-units');
}

function profileFlagSec(job) {
  const chips = PROFILE_FLAGS.filter(([key]) => jobFlagOn(job, key)).map(([, label]) => (
    `<span class="job-tree-flag">${escapeAttr(label)}</span>`
  )).join('');
  if (!chips) return '';
  return profileTreeSec(`<div class="job-tree-flags">${chips}</div>`);
}

function profileMoneySec(job) {
  const txs = Array.isArray(job && job.transactions) ? job.transactions : [];
  const grids = (txs.length ? txs : [job]).map(profileMoneyGrid).filter(Boolean).join('');
  if (!grids) return '';
  return profileTreeSec(grids);
}

function profileNoteSec(label, lines) {
  if (!lines.length) return '';
  const body = lines.map((line) => `<p class="job-tree-note">${escapeAttr(line)}</p>`).join('');
  return profileTreeSec(`<div class="job-tree-k">${escapeAttr(label)}</div>${body}`);
}

function profileTreeBody(job) {
  const team = fieldText(job && job.team_lead);
  const type = PROFILE_TYPE_LABEL[jobTypeOf(job)] || 'Service';
  const who = profileTreeSec(profileTreeKv('Team', team) + profileTreeKv('Type', type));
  const address = profileTreeSec(profileTreeKv('Address', profileJobAddress(job)));
  const office = profileNoteSec('Office notes', profileNoteLines(job && job.notes));
  const techRaw = job && job.technician_notes != null ? job.technician_notes : job && job.tech_notes;
  const tech = profileNoteSec('Technician notes', profileNoteLines(techRaw));
  const id = profileTreeSec(fieldText(job && job.job_id)
    ? `<div class="job-tree-k">Job ID</div><p class="job-tree-id">${escapeAttr(fieldText(job.job_id))}</p>`
    : '');
  return who + address + profileUnitSec(job) + profileFlagSec(job) + profileMoneySec(job) + office + tech + id;
}

function profileTreeItem(job) {
  const id = fieldText(job && job.job_id);
  const open = profileRowOpen(id);
  const when = profileRowWhen(job);
  const time = fieldText(job && job.time);
  const bits = [];
  if (when) bits.push(`<span class="job-tree-when">${escapeAttr(when)}</span>`);
  if (time) bits.push(`<span class="job-tree-time">${escapeAttr(time)}</span>`);
  return `<div class="job-tree-item${open ? ' is-open' : ''}">
    <button type="button" class="job-tree-row" data-job-tree="${escapeAttr(id)}" aria-expanded="${open ? 'true' : 'false'}">
      <span class="job-tree-chevron" aria-hidden="true"></span>${bits.join('')}
    </button>
    <div class="job-tree-body"${open ? '' : ' hidden'}>${profileTreeBody(job)}</div>
  </div>`;
}

function profileTreeGroup(title, jobs) {
  if (!jobs || !jobs.length) return '';
  return `<section class="job-tree"><h3 class="job-tree-label">${escapeAttr(title)}</h3>${jobs.map(profileTreeItem).join('')}</section>`;
}

function bookingJobsHtml(c, jobs, today) {
  setProfileTreeContact(c && c.hubspot_id);
  const id = c && c.hubspot_id;
  const grouped = splitJobsForContact(jobs, id, today);
  const sum = contactJobsSummary(jobs, id);
  if (!sum.count) {
    return '<p class="contacts-empty-sub">no job has this contact id</p>';
  }
  const count = sum.count === 1 ? '1 job' : sum.count + ' jobs';
  const last = sum.last ? 'last ' + formatContactJobDate(sum.last) : '';
  const total = 'total ' + Math.round(sum.total);
  const head = [count, last, total].filter(Boolean).join(' · ');
  return `<p class="contact-jobs-sum">${escapeAttr(head)}</p>`
    + profileTreeGroup('Next', grouped.next)
    + profileTreeGroup('Past', grouped.past);
}

function bookingCardHtml(c, opts) {
  if (!c) return '';
  const name = contactDisplayName(c);
  const nameHtml = name && name !== '—'
    ? `<h2><span class="copy-src">${escapeAttr(name)}</span>${copyButton('name')}</h2>`
    : '';
  const deals = (c.deals != null && c.deals !== '') ? String(c.deals) : '';
  return `<div class="contact-pane-body">
      ${nameHtml}
      ${contactPropsHtml(c, opts && opts.form, opts && opts.jobs)}
      ${kvRow('HubSpot deals', deals)}
      ${bookingJobsHtml(c, opts && opts.jobs, opts && opts.today)}
    </div>`;
}

function hitButtonsHtml(hits, picked) {
  return (hits || []).map((c, i) => {
    const on = picked && String(picked.hubspot_id || '') === String(c.hubspot_id || '') && String(c.hubspot_id || '') !== '';
    const same = picked === c || on;
    const phone = String(c && c.phone || '').trim();
    return `<button type="button" class="client-flyout-hit${same ? ' on' : ''}" data-pick-i="${i}">
      <strong>${escapeAttr(contactDisplayName(c))}</strong>
      <span class="sub">${escapeAttr(phone)}</span>
    </button>`;
  }).join('');
}

function contactProfile(c) {
  if (!c) return false;
  return !!(fieldText(c.first_name) || fieldText(c.last_name) || fieldText(c.client_name)
    || fieldText(c.phone) || fieldText(c.address));
}

function contactRailHtml(opts = {}) {
  const formState = opts.form || {};
  const contacts = opts.contacts || [];
  const jobs = opts.jobs || [];
  const hits = opts.hits || [];
  const picked = opts.picked || null;
  const attachedId = String(formState.hubspot_id || '').trim();
  const searching = hits.length > 0;
  const cardContact = picked
    || (!searching && attachedId ? findContactByHubspotId(contacts, attachedId) : null);
  const showHitList = !picked && hits.length > 0;
  const hitStrip = showHitList
    ? `<div class="client-flyout-hits">${hitButtonsHtml(hits, picked)}</div>`
    : (hits.length > 1 ? '' : '');
  const pickedId = String((cardContact && cardContact.hubspot_id) || '').trim();
  const use = contactProfile(cardContact) && pickedId && pickedId !== attachedId
    ? '<button type="button" class="primary-btn" data-use-contact>Use this contact</button>'
    : '';
  if (!cardContact) setProfileTreeContact('');
  const card = cardContact
    ? `<div class="contact-pane">${bookingCardHtml(cardContact, { jobs, today: opts.today, form: formState })}${use}</div>`
    : '';
  if (!hitStrip && !card) {
    return '<aside class="contact-rail" id="contactRail" hidden></aside>';
  }
  return `<aside class="contact-rail" id="contactRail">
      <div class="contact-rail-body">${hitStrip}${card}</div>
    </aside>`;
}

function logRailHtml(opts = {}) {
  const formState = opts.form || {};
  return `<aside class="log-rail" id="changeLog">
      <div class="log-rail-head">
        <h3>History</h3>
      </div>
      <div class="log-rail-body">${changeLogBody(formState.changes)}</div>
    </aside>`;
}

export function sidePanelHtml(opts = {}) {
  return contactRailHtml(opts) + logRailHtml(opts);
}

function changeRailHtml() {
  return '<aside class="contact-rail" id="contactRail" hidden></aside><aside class="log-rail" id="changeLog" hidden></aside>';
}

function bindSidePanel(el) {
  if (!el || el._railBound) return;
  el._railBound = true;
  el.addEventListener('click', (e) => {
    const t = e.target;
    const pick = t && t.closest ? t.closest('[data-pick-i]') : null;
    if (pick) {
      e.preventDefault();
      e.stopPropagation();
      showClientHit(clientHitRows[Number(pick.dataset.pickI)]);
      return;
    }
    const useBtn = t && t.closest ? t.closest('[data-use-contact]') : null;
    if (useBtn) {
      e.preventDefault();
      e.stopPropagation();
      useClientHit();
      return;
    }
    const treeBtn = t && t.closest ? t.closest('[data-job-tree]') : null;
    if (treeBtn && el.contains(treeBtn)) {
      e.preventDefault();
      e.stopPropagation();
      const id = treeBtn.getAttribute('data-job-tree') || '';
      const open = id ? toggleProfileJobRow(id) : treeBtn.getAttribute('aria-expanded') !== 'true';
      const item = treeBtn.closest('.job-tree-item');
      if (!item) return;
      item.classList.toggle('is-open', open);
      treeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      const body = item.querySelector('.job-tree-body');
      if (body) body.hidden = !open;
      return;
    }
    const job = t && t.closest ? t.closest('a.contact-job') : null;
    if (job) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
}

function paintOneRail(id, html) {
  const el = $('#' + id);
  if (!el) return;
  const hide = html.indexOf('id="' + id + '" hidden') !== -1;
  if (hide) {
    if (el.setAttribute) el.setAttribute('hidden', '');
    el.hidden = true;
    el.innerHTML = '';
  } else {
    if (el.removeAttribute) el.removeAttribute('hidden');
    el.hidden = false;
    const openEnd = html.indexOf('>');
    const close = html.lastIndexOf('</aside>');
    el.innerHTML = openEnd >= 0 && close > openEnd ? html.slice(openEnd + 1, close) : '';
  }
}

function paintSidePanel() {
  const opts = {
    form,
    contacts: allContacts(),
    jobs: allJobs(),
    hits: clientHitRows,
    picked: clientHitPicked,
    editing: Boolean(form.job_id),
  };
  paintOneRail('contactRail', contactRailHtml(opts));
  paintOneRail('changeLog', logRailHtml(opts));
  const logBtn = $('#toggleLog');
  if (logBtn) logBtn.setAttribute('aria-expanded', 'true');
}

function sizeFullBox(el, minRows, maxRows) {
  if (!el) return;
  const min = minRows || 1;
  const max = maxRows || min;
  el.rows = 1;
  el.style.overflow = 'hidden';
  el.style.overflowY = 'hidden';
  try {
    el.style.height = 'auto';
    const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    let lh = cs ? parseFloat(cs.lineHeight) : NaN;
    if (!Number.isFinite(lh) || lh <= 0) {
      const fs = cs ? parseFloat(cs.fontSize) : 14;
      lh = (Number.isFinite(fs) && fs > 0 ? fs : 14) * 1.35;
    }
    const padY = cs ? ((parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0)) : 10;
    const borderY = cs ? ((parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0)) : 2;
    const minH = lh * min + padY + borderY;
    const maxH = lh * max + padY + borderY;
    const sh = el.scrollHeight || (lh * min + padY);
    let next = sh + borderY;
    if (next < minH) next = minH;
    const capped = next > maxH + 0.5;
    if (capped) next = maxH;
    el.style.height = Math.ceil(next) + 'px';
    el.style.overflowY = capped ? 'auto' : 'hidden';
    el.rows = min;
  } catch (err) {
    el.rows = min;
    el.style.overflow = 'hidden';
  }
}

function sizePhoneAddrBoxes() {
  sizeFullBox($('#mobileInput'), 1, 2);
  sizeFullBox($('#addressInput'), 1, 4);
}

function logButtonHtml() {
  return `
    <button type="button" class="icon-btn log-btn" id="toggleLog" aria-expanded="false" title="History" aria-label="History">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
        <path d="M8 7h8M8 11h8M8 15h5"/>
      </svg>
    </button>`;
}

export function openBooking(prefill = {}) {
  closeClientSearch();
  const jobs = allJobs();
  const editing = Boolean(prefill.job_id);
  const units = (prefill.acs != null || editing)
    ? parseAcs(prefill.acs)
    : parseAcs(acsLabel(prefill.units || {}));
  form = {
    job_id: prefill.job_id || '',
    client_name: prefill.client_name || '',
    mobile: prefill.mobile || '',
    phone_cc: prefill.phone_cc || '',
    phone_national: prefill.phone_national || '',
    hubspot_id: prefill.hubspot_id || '',
    address: prefill.address || '',
    address_line1: prefill.address_line1 || '',
    address_street: prefill.address_street || '',
    address_place: prefill.address_place || '',
    address_extra: prefill.address_extra || '',
    district: prefill.district || '',
    units,
    date: prefill.date || '',
    time: formatTime24(prefill.time) || prefill.time || '',
    time_change: formatTime24(prefill.time_change) || String(prefill.time_change || '').trim(),
    earlyStart: jobFlagOn(prefill, 'earlyStart'),
    earlyFinish: jobFlagOn(prefill, 'earlyFinish'),
    lateStart: jobFlagOn(prefill, 'lateStart'),
    lateFinish: jobFlagOn(prefill, 'lateFinish'),
    team_lead: prefill.team_lead || '',
    job_type: jobTypeOf(prefill) === 'influencer' ? 'cleaning' : jobTypeOf(prefill),
    collab: prefill.collab === true || prefill.collab === 'true' || jobTypeOf(prefill) === 'influencer',
    notes: prefill.notes || '',
    notes_long: prefill.notes_long || '',
    status: jobStatus(prefill),
    created_by: prefill.created_by || '',
    created_at: prefill.created_at || '',
    updated_by: prefill.updated_by || '',
    updated_at: prefill.updated_at || '',
    highlight: highlightOf(prefill),
    changes: Array.isArray(prefill.changes) ? prefill.changes : [],
    stack_order: prefill.stack_order != null && prefill.stack_order !== '' ? prefill.stack_order : '',
    source: prefill.source,
  };
  form.transactions = bridgeJobTransactions(prefill, 'open');
  syncLegacyMoney();
  if (prefill.ghost === true || prefill.ghost === 'true') form.ghost = true;
  if (prefill.ghost_of) form.ghost_of = prefill.ghost_of;
  if (!form.date) form.date = new Date().toISOString().slice(0, 10);
  if (form.job_type !== 'cleaning') form.units = emptyUnits();
  if (!form.team_lead) {
    const ranked = suggestTeams(jobs, { date: form.date, district: form.district });
    form.team_lead = ranked[0]?.team || 'Josh';
  }
  if (form.mobile && !form.phone_cc && !form.phone_national) {
    const p = parsePhone(form.mobile);
    if (p.full) {
      form.phone_cc = p.country;
      form.phone_national = p.national;
      form.mobile = p.full;
    }
  }
  if (form.address && !form.address_line1 && !form.address_street && !form.address_place) {
    const parsed = parseAddress(form.address);
    form.address_line1 = parsed.line1 || '';
    form.address_street = parsed.street || '';
    form.address_place = parsed.district || '';
    if (parsed.code) form.district = parsed.code;
    form.address_extra = form.address_extra || parsed.extra || '';
    if (parsed.composed) form.address = parsed.composed;
  }
  phoneSnap = snapPhoneNow();
  addrSnap = snapAddrNow();
  renderForm();
  const root = $('#bookingRoot');
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  sizePhoneAddrBoxes();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(sizePhoneAddrBoxes);
  if (!editing) setTimeout(() => $('#clientSearch')?.focus(), 30);
}

export function closeBooking() {
  setProfileTreeContact('');
  restorePhoneIfPending();
  restoreAddrIfPending();
  closeClientSearch();
  const root = $('#bookingRoot');
  root.classList.remove('open', 'log-open');
  root.setAttribute('aria-hidden', 'true');
}

function others() {
  return allJobs().filter((j) => j.job_id !== form.job_id);
}

function transactionBlockHtml(tx, index) {
  const first = index === 0;
  const choices = paymentChoices(tx.payment);
  const remove = first
    ? ''
    : `<button type="button" class="ghost-btn" data-tx-remove="${index}">Remove</button>`;
  const amountValue = tx.amount === '' || tx.amount == null ? '' : tx.amount;
  return `<section class="form-block" data-tx="${index}">
          <p class="form-block-lead">Transaction ${index + 1} ${remove}</p>
          <div class="grid-3">
          <div class="commerce-cols">
            <div class="commerce-col">
              <div class="field${first ? fieldClass('amount') : ''}">
                <label>Amount</label>
                <input${first ? ' id="amountInput"' : ''} data-tx-field="amount" type="number" min="0" step="10" value="${amountValue}" placeholder="HKD" />
                ${first ? holdChip('amount', 'amount') : ''}
              </div>
            </div>
            <div class="commerce-col">
              ${prefixFieldHtml('invoice', 'Invoice', 'Inv', first ? 'invoiceInput' : '', tx.invoice || '', first)}
              ${prefixFieldHtml('receipt', 'Receipt', 'R', first ? 'receiptInput' : '', tx.receipt || '', first)}
              <div class="field${first ? fieldClass('payment') : ''}">
                <label>Payment</label>
                <select${first ? ' id="paymentSelect"' : ''} data-tx-field="payment">
                  <option value="" ${tx.payment ? '' : 'selected'}></option>
                  ${choices.map((p) => `<option ${tx.payment === p ? 'selected' : ''}>${p}</option>`).join('')}
                </select>
                ${first ? holdChip('payment', 'payment') : ''}
              </div>
              ${prefixFieldHtml('credit_note', 'Credit note', 'CN', first ? 'creditNoteInput' : '', tx.credit_note || '', first)}
            </div>
          </div>
          </div>
        </section>`;
}

export function renderForm() {
  if (!Array.isArray(form.transactions) || !form.transactions.length) {
    form.transactions = transactionsFromJob(form);
    syncLegacyMoney();
  }
  const scrollY = captureDrawerScroll();
  const jobs = others();
  const ranked = suggestTeams(jobs, { date: form.date, district: form.district });
  if (form.team_lead && !ranked.find((r) => r.team === form.team_lead)) {
    form.team_lead = ranked[0]?.team || form.team_lead;
  }
  const warn = overlapWarning(jobs, { date: form.date, team: form.team_lead, time: form.time });
  const editing = Boolean(form.job_id);
  const teamColor = (TEAM_META[form.team_lead] && TEAM_META[form.team_lead].color) || '#64748b';
  const headWhen = [form.date ? formatDay(form.date, { weekday: 'short' }) : 'Pick a date', form.team_lead || 'choose team', form.time ? shortTime(form) : '']
    .filter(Boolean)
    .join(' · ');

  $('#bookingRoot').innerHTML = `
    <div class="drawer-bg" data-close="1"></div>
    ${changeRailHtml()}
    <aside class="drawer" role="dialog" aria-label="${editing ? 'Edit booking' : 'New booking'}">
      <div class="drawer-head">
        <div class="drawer-head-row">
          <div>
            <h2>${editing ? 'Edit booking' : 'New booking'}</h2>
            <p>${headWhen}${form.status === 'tentative' ? ' · Tentative' : ''}</p>
            ${ghostHoldHtml()}
          </div>
          <div class="head-btns">
            ${editing ? logButtonHtml() : ''}
            <button class="icon-btn" data-close="1" aria-label="Close">✕</button>
          </div>
        </div>
        <div class="field">
          <label for="clientSearch">Search</label>
          <div class="typeahead">
            <input id="clientSearch" type="search" placeholder="Name or phone" value="${escapeAttr(clientHitQuery)}" autocomplete="off" />
          </div>
        </div>
      </div>
      <div class="drawer-body">
        <section class="form-block">
          <div class="field${fieldClass('team')}">
            <label>Team</label>
            <div class="team-picker" style="--team:${teamColor}">
              <i class="team-pip" aria-hidden="true"></i>
              <select id="teamInput" aria-label="Team">
                ${TEAMS.map((team) => `<option value="${escapeAttr(team)}" ${form.team_lead === team ? 'selected' : ''}>${escapeAttr(team)}</option>`).join('')}
              </select>
            </div>
            ${holdChip('team', 'team')}
            ${warn ? `<div class="team-warn">${warn}. You can still book.</div>` : ''}
          </div>
          <div class="field field-primary${fieldClass('client')}">
            <label for="clientName">Client</label>
            <input id="clientName" type="text" value="${escapeAttr(form.client_name)}" autocomplete="off" />
            ${holdChip('client', 'client')}
          </div>
          <div class="when-line">
            <div class="field field-date${fieldClass('date')}">
              <label>Date</label>
              <input id="dateInput" type="date" value="${form.date}" />
              ${holdChip('date', 'date')}
            </div>
            <div class="field field-clock${fieldClass('time')}">
              <label>Time</label>
              <input id="timeInput" class="clock-input" value="${escapeAttr(form.time)}" placeholder="13:00" autocomplete="off" />
              ${holdChip('time', 'time')}
            </div>
            <div class="field field-clock${fieldClass('time_change')}">
              <label>Time Change</label>
              <input id="timeChangeInput" class="clock-input" value="${escapeAttr(form.time_change || '')}" placeholder="13:00" autocomplete="off" />
              ${holdChip('time_change', 'time change')}
            </div>
            <div class="time-change-actions" id="timeChangeActions"${clockValue(form.time_change) ? '' : ' hidden'}>
              <button type="button" class="ghost-btn time-change-btn" id="timeChangeTentative">Tentative</button>
              <button type="button" class="ghost-btn time-change-btn" id="timeChangeSave">Save</button>
              <button type="button" class="ghost-btn time-change-btn" id="timeChangeClear">Clear</button>
            </div>
          </div>
          <div class="when-flags">
            ${WORD_FLAGS.map(([key, label, tone]) => wordFlagButton(form, key, label, tone, ' id="' + (key === 'collab' ? 'collabInput' : key + 'Input') + '"')).join('')}
          </div>
        </section>

        <section class="form-block" id="phoneBlock">
          <div class="field${fieldClass('mobile')}">
            <div class="split-head">
              <label>Phone</label>
            </div>
            <textarea id="mobileInput" class="full-phone" rows="1" placeholder="+852…" aria-label="Full phone">${escapeAttr(form.mobile)}</textarea>
            ${holdChip('mobile', 'phone')}
            <p class="clean-was" id="wasMobile" hidden></p>
          </div>
          <div class="rail-row">
            <div class="field rail-cc">
              <label>Country</label>
              <input id="formPhoneCc" class="phone-cc" value="${escapeAttr(form.phone_cc)}" placeholder="852" inputmode="numeric" aria-label="Country code" />
              <p class="clean-was" id="wasPhoneCc" hidden></p>
            </div>
            <div class="field rail-num">
              <label>Number</label>
              <input id="formPhoneNational" class="phone-national" value="${escapeAttr(form.phone_national)}" placeholder="Number" inputmode="numeric" aria-label="National number" />
              <p class="clean-was" id="wasPhoneNational" hidden></p>
            </div>
          </div>
          <button type="button" class="primary-btn split-clean split-apply" id="phoneApplyBtn" hidden>Apply</button>
        </section>

        <section class="form-block" id="addressBlock">
          <div class="field${fieldClass('address')}">
            <div class="split-head">
              <label>Address</label>
            </div>
            <textarea id="addressInput" class="full-address" rows="1" placeholder="Full Address 1" aria-label="Full Address 1">${escapeAttr(form.address)}</textarea>
            ${holdChip('address', 'address')}
            <p class="clean-was" id="wasAddress" hidden></p>
          </div>
          <div class="field${fieldClass('address_street')}">
            <label>Billing Street</label>
            <input id="formAddrStreet" value="${escapeAttr(billingStreetOf(form))}" />
            ${holdChip('address_street', 'billing street')}
            <p class="clean-was" id="wasAddrStreet" hidden></p>
          </div>
          <div class="rail-row">
            <div class="field${fieldClass('address_place')}">
              <label>Billing City</label>
              <input id="formAddrPlace" value="${escapeAttr(form.address_place)}" placeholder="Mid-Levels" />
              ${holdChip('address_place', 'billing city')}
              <p class="clean-was" id="wasAddrPlace" hidden></p>
            </div>
            <div class="field${fieldClass('district')}">
              <label>Billing State</label>
              <select id="districtInput" aria-label="Billing State">
                <option value="">Select</option>
                ${TERRITORIES.map((t) => `<option value="${t.code}" ${form.district === t.code ? 'selected' : ''}>${escapeAttr(t.label + ' (' + t.code + ')')}</option>`).join('')}
              </select>
              ${holdChip('district', 'billing state')}
              <p class="clean-was" id="wasAddrDistrict" hidden></p>
            </div>
          </div>
          <button type="button" class="primary-btn split-clean split-apply" id="addrApplyBtn" hidden>Apply</button>
        </section>

        <section class="form-block">
          <div class="field${fieldClass('acs')}">
            <label>ACs</label>
            <table class="acs-table">
              <tbody>
                <tr>${UNIT_TYPES.map((u) => '<td>' + escapeAttr(u.code || u.id) + '</td>').join('')}</tr>
                <tr>${UNIT_TYPES.map((u) => {
                  const n = Number(form.units[u.id] || 0);
                  const code = u.code || u.id;
                  return '<td><input class="unit-input' + (n ? ' on' : '') + '" type="number" inputmode="decimal" min="0" step="any" data-unit="' + u.id + '" aria-label="' + escapeAttr(code) + '" title="' + escapeAttr(code) + '" value="' + (n ? escapeAttr(String(n)) : '') + '" /></td>';
                }).join('')}</tr>
              </tbody>
            </table>
            <p class="acs-preview">${escapeAttr(acsLabel(form.units)) || '—'}</p>
            ${holdChip('acs', 'ACs')}
          </div>
        </section>

        <section class="form-block">
          <div class="notes-pair">
            <div class="field${fieldClass('notes')}">
              ${noteBoxHtml('notesInput', 'Shown on the board', 'notes', 'Notes 1 format', false, '<label>Notes 1</label>', '<span id="notes1Count" class="notes-count">' + notePlainText(form.notes).length + '/' + NOTES1_MAX + '</span>')}
            </div>
            <div class="field${fieldClass('notes_long')}">
              ${noteBoxHtml('notesLongInput', 'Extra detail — drawer only', 'notes2', 'Notes 2 format', true, '<label>Notes 2</label>')}
            </div>
          </div>
          <div class="field${fieldClass('type')}">
            <label>Type</label>
            <select id="typeInput">
              ${JOB_TYPES.filter((t) => t.id !== 'influencer').map((t) => `<option value="${t.id}" ${form.job_type === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
            ${holdChip('type', 'type')}
          </div>
        </section>
        ${form.transactions.map((tx, i) => transactionBlockHtml(tx, i)).join('')}
        <section class="form-block">
          <button type="button" class="ghost-btn" id="addTransaction">Add transaction</button>
        </section>
      </div>
      <div class="drawer-foot">
        ${(() => {
          const bits = [];
          if (editing) bits.push(`Created by ${escapeAttr(displayNameForEmail(form.created_by))}`);
          if (editing) bits.push(`Last edit ${escapeAttr(displayNameForEmail(form.updated_by))}`);
          if (form.hubspot_id) bits.push(`HubSpot ${escapeAttr(form.hubspot_id)}`);
          return bits.length ? `<p class="foot-audit">${bits.join(' · ')}</p>` : '';
        })()}
        <div class="foot-row">
          ${editing ? '<button class="ghost-btn danger-btn" id="deleteBooking" type="button">Cancel job</button><button class="ghost-btn" id="rescheduleJob" type="button">Reschedule</button>' : '<span class="foot-spacer"></span>'}
          <div class="foot-actions">
            <button class="ghost-btn tent-btn ${form.status === 'tentative' ? 'on' : ''}" id="saveTentative" type="button">Tentative</button>
            <button class="primary-btn" id="saveBooking" type="button">Save</button>
          </div>
        </div>
      </div>
    </aside>
  `;
  bindForm();
  paintSidePanel();
  paintPhoneCleanColors();
  paintAddrCleanColors();
  sizePhoneAddrBoxes();
  restoreDrawerScroll(scrollY);
}

export function bindForm() {
  const root = $('#bookingRoot');
  if (!root) return;
  bindCopyButtons(root);
  root.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', closeBooking);
  });
  const logBtn = $('#toggleLog');
  if (logBtn) {
    logBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      paintSidePanel();
    });
  }
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (clientSearchOpen()) {
      e.preventDefault();
      e.stopPropagation();
      closeClientSearch();
      paintSidePanel();
      return;
    }
    if (!phoneDirty() && !addrDirty()) return;
    e.preventDefault();
    e.stopPropagation();
    restorePhoneIfPending();
    restoreAddrIfPending();
  });
  ensureClientFlyoutEsc();
  bindSidePanel($('#contactRail'));
  $('#clientSearch')?.addEventListener('focus', (e) => {
    renderHits(e.target.value);
  });
  $('#clientSearch')?.addEventListener('input', (e) => {
    const value = e.target.value;
    if (String(value || '').trim().length < 3) {
      clearClientHitTimer();
      renderHits(value);
      return;
    }
    clearClientHitTimer();
    clientSearchTimer = setTimeout(() => {
      clientSearchTimer = 0;
      renderHits(value);
    }, CLIENT_SEARCH_WAIT);
  });
  $('#clientName')?.addEventListener('input', (e) => {
    form.client_name = e.target.value;
  });
  bindFormPhone();
  bindFormAddress();
  $('#phoneApplyBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    applyPhoneClean();
  });
  $('#addrApplyBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    applyAddrClean();
  });
  $('#dateInput')?.addEventListener('change', (e) => { form.date = e.target.value; renderForm(); });
  $('#timeInput')?.addEventListener('input', (e) => { form.time = e.target.value; });
  $('#timeInput')?.addEventListener('change', (e) => {
    const converted = formatTime24(e.target.value);
    form.time = converted || e.target.value;
    if (converted) e.target.value = converted;
    renderForm();
  });
  $('#timeChangeInput')?.addEventListener('input', (e) => {
    form.time_change = e.target.value;
    const box = $('#timeChangeActions');
    if (box) box.hidden = !String(e.target.value || '').trim();
  });
  $('#timeChangeInput')?.addEventListener('change', (e) => {
    const converted = formatTime24(e.target.value);
    form.time_change = converted || String(e.target.value || '').trim();
    if (converted) e.target.value = converted;
    const box = $('#timeChangeActions');
    if (box) box.hidden = !form.time_change;
  });
  $('#timeChangeTentative')?.addEventListener('click', (e) => {
    e.preventDefault();
    applyTimeChangeTentative();
  });
  $('#timeChangeSave')?.addEventListener('click', (e) => {
    e.preventDefault();
    applyTimeChangeSave();
  });
  $('#timeChangeClear')?.addEventListener('click', (e) => {
    e.preventDefault();
    applyTimeChangeClear();
  });
  for (const [key] of WORD_FLAGS) {
    const id = key === 'collab' ? 'collabInput' : key + 'Input';
    document.getElementById(id)?.addEventListener('click', (e) => {
      e.preventDefault();
      form[key] = !jobFlagOn(form, key);
      paintWordFlag(key, form[key]);
    });
  }
  $('#typeInput')?.addEventListener('change', (e) => { form.job_type = e.target.value; renderForm(); });
  bindNoteArea('notesInput', 'notes', NOTES1_MAX);
  bindNoteArea('notesLongInput', 'notes_long', 0);
  bindTransactions(root);
  root.querySelectorAll('[data-hold]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = btn.dataset.hold;
      const next = { ...(form.highlight || {}) };
      if (next[key]) delete next[key];
      else next[key] = true;
      form.highlight = next;
      const on = !!next[key];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const field = btn.closest('.field');
      if (field) field.classList.toggle('is-hold', on);
    });
  });
  root.querySelectorAll('[data-unit]').forEach((input) => {
    input.addEventListener('input', () => {
      setUnitCount(input.dataset.unit, input.value);
    });
    input.addEventListener('blur', () => {
      paintAcsPad();
    });
  });
  $('#teamInput')?.addEventListener('change', (e) => {
    form.team_lead = e.target.value;
    renderForm();
  });
  $('#saveBooking')?.addEventListener('click', () => save('confirmed'));
  $('#saveTentative')?.addEventListener('click', () => save('tentative'));
  const del = $('#deleteBooking');
  if (del) del.addEventListener('click', cancelJob);
  const rescheduleBtn = $('#rescheduleJob');
  if (rescheduleBtn) {
    rescheduleBtn.setAttribute('aria-haspopup', 'menu');
    rescheduleBtn.setAttribute('aria-expanded', 'false');
    rescheduleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const jobId = form.job_id;
      if (!jobId) return;
      const job = getJob(jobId);
      const marked = !!(job && (job.needs_reschedule === true || job.needs_reschedule === 'true'));
      window.dispatchEvent(new CustomEvent('be:reschedule-choice', { detail: { jobId, marked } }));
    });
  }
}

export function applyPickedContact(c) {
  const picked = bookingFieldsFromContact(c);
  form.client_name = picked.client_name;
  form.hubspot_id = picked.hubspot_id;
  const p = parsePhone(picked.phone);
  form.mobile = p.full || picked.phone;
  form.phone_cc = p.country || '';
  form.phone_national = p.national || '';
  form.address = picked.address;
  form.address_line1 = '';
  form.address_street = '';
  form.address_place = '';
  form.address_extra = '';
  form.district = '';
  if (form.address) {
    const parsed = parseAddress(form.address);
    form.address_line1 = parsed.line1 || '';
    form.address_street = parsed.street || '';
    form.address_place = parsed.district || '';
    if (parsed.code) form.district = parsed.code;
  }
  if (!form.district) {
    const terr = picked.address_territory;
    if (terr) {
      const hit = TERRITORIES.find((t) => (
        t.code === terr.toUpperCase() || t.label.toLowerCase() === terr.toLowerCase()
      ));
      if (hit) form.district = hit.code;
    }
  }
}

let clientHitRows = [];
let clientHitPicked = null;
let clientHitQuery = '';
let clientEscBound = false;
let clientSearchTimer = 0;
const CLIENT_SEARCH_WAIT = 180;

function clearClientHitTimer() {
  if (!clientSearchTimer) return;
  clearTimeout(clientSearchTimer);
  clientSearchTimer = 0;
}

function clientSearchOpen() {
  return clientHitRows.length > 0 || !!clientHitPicked;
}

function closeClientSearch() {
  clearClientHitTimer();
  clientHitRows = [];
  clientHitPicked = null;
  clientHitQuery = '';
}

function dropHitList() {
  const rail = $('#contactRail');
  if (!rail || !rail.querySelector) return;
  const box = rail.querySelector('.client-flyout-hits');
  if (box && box.remove) box.remove();
  const body = rail.querySelector('.contact-rail-body');
  const text = body ? String(body.textContent || '').trim() : String(rail.textContent || '').trim();
  if (text) return;
  rail.hidden = true;
  if (rail.setAttribute) rail.setAttribute('hidden', '');
  rail.innerHTML = '';
}

function ensureClientFlyoutEsc() {
  if (clientEscBound) return;
  if (typeof document === 'undefined' || !document.addEventListener) return;
  clientEscBound = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!clientSearchOpen()) return;
    e.preventDefault();
    e.stopPropagation();
    closeClientSearch();
    paintSidePanel();
  }, true);
}

function showClientHit(client) {
  if (!client) return;
  clientHitPicked = client;
  paintSidePanel();
}

function useClientHit() {
  let client = clientHitPicked;
  if (!client) {
    const id = String(form.hubspot_id || '').trim();
    const rows = allContacts();
    client = id && Array.isArray(rows)
      ? (rows.find((c) => String(c && c.hubspot_id || '') === id) || null)
      : null;
  }
  if (!client || !contactProfile(client)) return;
  applyPickedContact(client);
  closeClientSearch();
  renderForm();
}

function bookingClientHits(q) {
  const s = String(q || '').trim();
  if (s.length < 3) return [];
  const list = allContacts();
  const rows = Array.isArray(list) ? list : [];
  const hits = rows.filter((c) => matchesBookingClient(c, s));
  hits.sort((a, b) => contactDisplayName(a).localeCompare(contactDisplayName(b)));
  return hits;
}

function renderHits(q) {
  clientHitQuery = String(q || '');
  const s = clientHitQuery.trim();
  if (s.length < 3) {
    const had = clientHitRows.length > 0;
    clientHitRows = [];
    if (had) dropHitList();
    return;
  }
  const hits = bookingClientHits(s);
  clientHitRows = hits;
  if (clientHitPicked) {
    const id = String(clientHitPicked.hubspot_id || '');
    clientHitPicked = id
      ? (hits.find((c) => String(c.hubspot_id || '') === id) || null)
      : null;
  }
  paintSidePanel();
}

function clockValue(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  return formatTime24(s) || s;
}

function pullTimeChange() {
  const el = $('#timeChangeInput');
  if (el) form.time_change = el.value;
  form.time_change = clockValue(form.time_change);
  return form.time_change;
}

function rememberTimeChange(job, keepTime) {
  if (job) {
    if (!keepTime) form.time = clockValue(job.time);
    form.time_change = clockValue(job.time_change);
    if (Array.isArray(job.changes)) form.changes = job.changes;
    form.updated_by = job.updated_by || form.updated_by;
    form.updated_at = job.updated_at || form.updated_at;
  }
  renderForm();
}

function applyTimeChangeTentative() {
  const proposed = pullTimeChange();
  if (!proposed) return;
  if (!form.job_id) {
    renderForm();
    return;
  }
  const job = updateJob(form.job_id, { time_change: proposed });
  if (!job) {
    toast('Could not save');
    return;
  }
  rememberTimeChange(job, true);
}

function applyTimeChangeSave() {
  const to = pullTimeChange();
  if (!to) return;
  const from = clockValue(form.time);
  const patch = { time: to, time_change: '' };
  if (from === to) patch.audit_diffs = [{ field: 'Time', from: from || '—', to }];
  if (!form.job_id) {
    form.time = to;
    form.time_change = '';
    renderForm();
    return;
  }
  const job = updateJob(form.job_id, patch);
  if (!job) {
    toast('Could not save');
    return;
  }
  rememberTimeChange(job, false);
}

function applyTimeChangeClear() {
  const proposed = pullTimeChange();
  if (!proposed) return;
  if (!form.job_id) {
    form.time_change = '';
    renderForm();
    return;
  }
  const job = updateJob(form.job_id, {
    time_change: '',
    audit_diffs: [{ field: 'Time change', from: proposed, to: 'declined' }],
  });
  if (!job) {
    toast('Could not save');
    return;
  }
  rememberTimeChange(job, true);
}

export function commitBooking(formState, status = 'confirmed', io = {}) {
  try {
    if (!formState.date || !formState.team_lead) {
      return { error: 'Date and team are required' };
    }
    const listFn = io.allJobs || allJobs;
    const addFn = io.addJob || addJob;
    const updateFn = io.updateJob || updateJob;
    const contactsFn = io.allContacts || allContacts;
    if (!io.addJob && !io.updateJob && !isStoreReady()) {
      return { error: 'Store not ready' };
    }
    const jobs = listFn();
    const prev = formState.job_id ? jobs.find((j) => j.job_id === formState.job_id) : null;
    const stay = !!(prev
      && String(prev.date || '') === String(formState.date || '')
      && String(prev.team_lead || '') === String(formState.team_lead || ''));
    if (!stay && !canPlaceJobOnTeamDay(jobs, formState.date, formState.team_lead, prev)) {
      return { error: 'That day is closed' };
    }
    const notesRaw = formState.job_type === 'influencer' && !/influencer/i.test(formState.notes || '')
      ? `Influencer (Free)${formState.notes ? ' — ' + formState.notes : ''}`
      : formState.notes;
    const notes = sanitizeNoteHtml(notesRaw, NOTES1_MAX);
    const phone = phonePayload(formState);
    const addr = addressPayload(formState);
    const isNew = !String(formState.job_id || '').trim();
    const money = bridgeJobTransactions(formState, 'save');
    const head = money.transactions[0];
    const legacy = money.payment !== undefined ? money : head;
    const payload = {
      ...formState,
      client_name: storedClientName(formState.client_name),
      status: status === 'tentative' ? 'tentative' : 'confirmed',
      acs: formState.job_type === 'cleaning' ? acsLabel(formState.units) : '',
      units: formState.job_type === 'cleaning' ? storedUnits(formState.units) : emptyUnits(),
      notes,
      notes_long: sanitizeNoteHtml(formState.notes_long),
      transactions: money.transactions,
      invoice: legacy.invoice,
      receipt: legacy.receipt,
      credit_note: legacy.credit_note,
      collab: formState.collab === true || formState.collab === 'true',
      highlight: highlightOf({ highlight: formState.highlight }),
      mobile: phone.mobile,
      phone_cc: phone.phone_cc,
      phone_national: phone.phone_national,
      hubspot_id: matchHubspotIdByPhone(phone.mobile, contactsFn()).hubspot_id
        || String(formState.hubspot_id || '').trim()
        || '',
      address: addr.address,
      address_line1: addr.address_line1,
      address_street: addr.address_street,
      address_place: addr.address_place,
      address_extra: addr.address_extra,
      district: addr.district,
      time: formatTime24(formState.time) || String(formState.time || '').trim(),
      time_change: formatTime24(formState.time_change) || String(formState.time_change || '').trim(),
      earlyStart: jobFlagOn(formState, 'earlyStart'),
      earlyFinish: jobFlagOn(formState, 'earlyFinish'),
      lateStart: jobFlagOn(formState, 'lateStart'),
      lateFinish: jobFlagOn(formState, 'lateFinish'),
      payment: legacy.payment == null ? '' : String(legacy.payment),
      payment_status: legacy.payment_status != null ? legacy.payment_status : paymentStatusFromLabel(legacy.payment),
      team_members: teamMembersOnDay(jobs, formState.date, formState.team_lead),
      amount: legacy.amount === '' || legacy.amount == null ? null : Number(legacy.amount),
      stack_order: stackOrderOnSave(jobs, formState.date, formState.team_lead, prev, formState.stack_order),
    };
    if (isNew) payload.job_id = mintJobId(formState);
    delete payload.created_by;
    delete payload.created_at;
    delete payload.updated_by;
    delete payload.updated_at;
    delete payload.changes;
    delete payload.highlight_time;
    delete payload.highlight_notes;
    const job = isNew ? addFn(payload) : updateFn(formState.job_id, payload);
    if (!job) return { error: 'Could not save' };
    if (job.team_lead) lastTeamLead = job.team_lead;
    return { job };
  } catch (err) {
    return { error: (err && err.message) || 'Could not save' };
  }
}

export function save(status = 'confirmed') {
  try {
    const result = commitBooking(form, status);
    if (!result || result.error || !result.job) {
      toast((result && result.error) || 'Could not save');
      return result;
    }
    closeBooking();
    window.dispatchEvent(new CustomEvent('be:booked', { detail: result.job }));
    return result;
  } catch (err) {
    toast((err && err.message) || 'Could not save');
    return { error: (err && err.message) || 'Could not save' };
  }
}

function confirmRosterRemove() {
  return confirm('Remove this job from the roster?');
}

function cancelJob() {
  if (!form.job_id) return;
  if (!confirmRosterRemove()) return;
  const name = form.client_name;
  removeJob(form.job_id);
  closeBooking();
  window.dispatchEvent(new CustomEvent('be:toast', { detail: `Cancelled ${name || 'job'}` }));
  window.dispatchEvent(new CustomEvent('be:changed'));
}

function bindCardCancelConfirm() {
  if (bindCardCancelConfirm.done) return;
  if (typeof document === 'undefined' || !document.addEventListener) return;
  bindCardCancelConfirm.done = true;
  document.addEventListener('click', (e) => {
    const node = e.target && e.target.closest ? e.target : null;
    const btn = node && node.closest('#cardMenu [data-card-act="cancel"]');
    if (!btn) return;
    if (!confirmRosterRemove()) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

bindCardCancelConfirm();

function sameClean(a, b) {
  return String(a || '') === String(b || '');
}

function setCleanClass(el, same) {
  if (!el) return;
  el.classList.remove('clean-match', 'clean-change');
  if (same === false) el.classList.add('clean-change');
}

function billingStreetOf(src) {
  return [collapseAddr(src && src.address_line1), collapseAddr(src && src.address_street)].filter(Boolean).join(', ');
}

function phoneDirty() {
  if (!phoneSnap) return false;
  return !sameClean(form.mobile, phoneSnap.mobile)
    || !sameClean(form.phone_cc, phoneSnap.phone_cc)
    || !sameClean(form.phone_national, phoneSnap.phone_national);
}

function addrDirty() {
  if (!addrSnap) return false;
  return !sameClean(form.address, addrSnap.address)
    || !sameClean(billingStreetOf(form), billingStreetOf(addrSnap))
    || !sameClean(form.address_place, addrSnap.address_place)
    || !sameClean(form.district, addrSnap.district);
}

function districtWasLabel(code) {
  const c = String(code || '');
  if (!c) return '';
  const t = TERRITORIES.find((x) => x.code === c);
  return t ? `${t.label} (${t.code})` : c;
}

function paintWas(id, matched, prev) {
  const el = document.getElementById(id);
  if (!el) return;
  if (matched !== false) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  const v = String(prev || '');
  el.textContent = v ? 'was: ' + v : 'was:';
  el.hidden = false;
}

function snapPhoneNow() {
  return {
    mobile: form.mobile || '',
    phone_cc: form.phone_cc || '',
    phone_national: form.phone_national || '',
  };
}

function snapAddrNow() {
  return {
    address: form.address || '',
    address_line1: form.address_line1 || '',
    address_street: form.address_street || '',
    address_place: form.address_place || '',
    address_extra: form.address_extra || '',
    district: form.district || '',
  };
}

function writePhoneFields() {
  const full = $('#mobileInput');
  const cc = $('#formPhoneCc');
  const nat = $('#formPhoneNational');
  if (full) full.value = form.mobile || '';
  if (cc) cc.value = form.phone_cc || '';
  if (nat) nat.value = form.phone_national || '';
  sizeFullBox(full, 1, 2);
}

function writeAddrFields() {
  const full = $('#addressInput');
  const street = $('#formAddrStreet');
  const place = $('#formAddrPlace');
  const terr = $('#districtInput');
  if (full) full.value = form.address || '';
  if (street) street.value = billingStreetOf(form);
  if (place) place.value = form.address_place || '';
  if (terr) terr.value = form.district || '';
  sizeFullBox(full, 1, 4);
}

function paintPhoneCleanColors() {
  const apply = $('#phoneApplyBtn');
  const matchFull = phoneSnap ? sameClean(form.mobile, phoneSnap.mobile) : true;
  const matchCc = phoneSnap ? sameClean(form.phone_cc, phoneSnap.phone_cc) : true;
  const matchNat = phoneSnap ? sameClean(form.phone_national, phoneSnap.phone_national) : true;
  setCleanClass($('#mobileInput'), matchFull);
  setCleanClass($('#formPhoneCc'), matchCc);
  setCleanClass($('#formPhoneNational'), matchNat);
  paintWas('wasMobile', matchFull, phoneSnap && phoneSnap.mobile);
  paintWas('wasPhoneCc', matchCc, phoneSnap && phoneSnap.phone_cc);
  paintWas('wasPhoneNational', matchNat, phoneSnap && phoneSnap.phone_national);
  if (apply) apply.hidden = matchFull && matchCc && matchNat;
}

function paintAddrCleanColors() {
  const apply = $('#addrApplyBtn');
  const matchFull = addrSnap ? sameClean(form.address, addrSnap.address) : true;
  const matchStreet = addrSnap ? sameClean(billingStreetOf(form), billingStreetOf(addrSnap)) : true;
  const matchPlace = addrSnap ? sameClean(form.address_place, addrSnap.address_place) : true;
  const matchDist = addrSnap ? sameClean(form.district, addrSnap.district) : true;
  setCleanClass($('#addressInput'), matchFull);
  setCleanClass($('#formAddrStreet'), matchStreet);
  setCleanClass($('#formAddrPlace'), matchPlace);
  setCleanClass($('#districtInput'), matchDist);
  paintWas('wasAddress', matchFull, addrSnap && addrSnap.address);
  paintWas('wasAddrStreet', matchStreet, addrSnap && billingStreetOf(addrSnap));
  paintWas('wasAddrPlace', matchPlace, addrSnap && addrSnap.address_place);
  paintWas('wasAddrDistrict', matchDist, addrSnap && districtWasLabel(addrSnap.district));
  if (apply) apply.hidden = matchFull && matchStreet && matchPlace && matchDist;
}

function restorePhoneIfPending() {
  if (!phoneSnap) return;
  form.mobile = phoneSnap.mobile;
  form.phone_cc = phoneSnap.phone_cc;
  form.phone_national = phoneSnap.phone_national;
  writePhoneFields();
  paintPhoneCleanColors();
}

function restoreAddrIfPending() {
  if (!addrSnap) return;
  form.address = addrSnap.address;
  form.address_line1 = addrSnap.address_line1;
  form.address_street = addrSnap.address_street;
  form.address_place = addrSnap.address_place;
  form.address_extra = addrSnap.address_extra;
  form.district = addrSnap.district;
  writeAddrFields();
  paintAddrCleanColors();
}

export function applyPhoneClean() {
  phoneSnap = snapPhoneNow();
  paintPhoneCleanColors();
}

export function applyAddrClean() {
  addrSnap = snapAddrNow();
  paintAddrCleanColors();
}

export function runPhoneClean(rawOverride) {
  if (!phoneSnap) phoneSnap = snapPhoneNow();
  const raw = rawOverride != null
    ? rawOverride
    : (form.mobile || composePhone(form.phone_cc, form.phone_national));
  const parsed = parsePhone(raw);
  form.phone_cc = parsed.country || '';
  form.phone_national = parsed.national || '';
  form.mobile = parsed.full || composePhone(form.phone_cc, form.phone_national);
  writePhoneFields();
  paintPhoneCleanColors();
}

export function runAddrClean(rawOverride, trace) {
  if (!addrSnap) addrSnap = snapAddrNow();
  const raw = rawOverride != null ? rawOverride : (form.address || '');
  const parsed = Array.isArray(trace) ? parseAddress(raw, trace) : parseAddress(raw);
  form.address_line1 = parsed.line1 || '';
  form.address_street = parsed.street || '';
  form.address_place = parsed.district || '';
  form.district = parsed.code || '';
  form.address_extra = parsed.extra || form.address_extra || '';
  form.address = parsed.composed || '';
  writeAddrFields();
  paintAddrCleanColors();
}

function isMessyPhone(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (/[A-Za-z]/.test(t)) return true;
  if (/[\s\-()[\]]/.test(t)) return true;
  if (/^00/.test(t)) return true;
  return false;
}

function isMessyAddress(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (/\n|\t/.test(t)) return true;
  if ((t.match(/,/g) || []).length >= 2) return true;
  return false;
}

function syncFormPhone() {
  const full = composePhone(form.phone_cc, form.phone_national);
  form.mobile = full;
  const el = $('#mobileInput');
  if (el) el.value = full;
  sizeFullBox(el, 1, 2);
}

function syncFormAddress() {
  const composed = composeFullAddress({
    line1: form.address_line1,
    street: form.address_street,
    district: form.address_place,
    code: form.district,
  });
  form.address = composed;
  const el = $('#addressInput');
  if (el) el.value = composed;
  sizeFullBox(el, 1, 4);
}

function bindFormPhone() {
  const cc = $('#formPhoneCc');
  const nat = $('#formPhoneNational');
  const full = $('#mobileInput');
  if (cc) {
    cc.addEventListener('input', (e) => {
      form.phone_cc = String(e.target.value || '').replace(/\D/g, '');
      syncFormPhone();
      paintPhoneCleanColors();
    });
  }
  if (nat) {
    nat.addEventListener('input', (e) => {
      form.phone_national = String(e.target.value || '').replace(/\D/g, '');
      syncFormPhone();
      paintPhoneCleanColors();
    });
    nat.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!isMessyPhone(text)) return;
      e.preventDefault();
      runPhoneClean(text);
    });
  }
  if (full) {
    full.addEventListener('input', (e) => {
      const v = e.target.value;
      form.mobile = v;
      sizeFullBox(full, 1, 2);
      if (!String(v).trim()) {
        form.phone_cc = '';
        form.phone_national = '';
        if (cc) cc.value = '';
        if (nat) nat.value = '';
        paintPhoneCleanColors();
        return;
      }
      const p = parsePhone(v);
      if (p.resolved && p.full) {
        form.phone_cc = p.country;
        form.phone_national = p.national;
        form.mobile = p.full;
        if (cc) cc.value = form.phone_cc;
        if (nat) nat.value = form.phone_national;
        full.value = form.mobile;
      }
      paintPhoneCleanColors();
    });
    full.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!isMessyPhone(text)) return;
      e.preventDefault();
      runPhoneClean(text);
    });
    full.addEventListener('blur', () => {
      const raw = String(form.mobile || '').trim();
      if (!raw) return;
      runPhoneClean(raw);
    });
  }
}

function logAddrPaste(raw, steps) {
  const full = $('#addressInput');
  const street = $('#formAddrStreet');
  const city = $('#formAddrPlace');
  const state = $('#districtInput');
  console.log('STEP 0 RAW', raw);
  const list = Array.isArray(steps) ? steps : [];
  for (let i = 0; i < list.length; i++) console.log('STEP ' + (i + 1), list[i]);
  console.log('FINAL ADDRESS', full ? full.value : '');
  console.log('FINAL STREET', street ? street.value : '');
  console.log('FINAL CITY', city ? city.value : '');
  console.log('FINAL STATE', state ? state.value : '');
}

function bindFormAddress() {
  const street = $('#formAddrStreet');
  const place = $('#formAddrPlace');
  const terr = $('#districtInput');
  const full = $('#addressInput');
  if (street) {
    street.addEventListener('input', (e) => {
      form.address_street = e.target.value;
      form.address_line1 = '';
      syncFormAddress();
      paintAddrCleanColors();
    });
  }
  if (place) {
    place.addEventListener('input', (e) => {
      form.address_place = e.target.value;
      syncFormAddress();
      paintAddrCleanColors();
    });
  }
  if (terr) {
    terr.addEventListener('change', (e) => {
      form.district = e.target.value;
      syncFormAddress();
      paintAddrCleanColors();
    });
  }
  if (full) {
    full.addEventListener('input', (e) => {
      form.address = e.target.value;
      sizeFullBox(full, 1, 4);
      paintAddrCleanColors();
    });
    full.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!isMessyAddress(text)) {
        queueMicrotask(() => logAddrPaste(text));
        return;
      }
      e.preventDefault();
      const steps = [];
      runAddrClean(text, steps);
      logAddrPaste(text, steps);
    });
    full.addEventListener('blur', () => {
      const raw = String(form.address || '').trim();
      if (!raw) return;
      runAddrClean(raw);
    });
  }
}

function phonePayload(src = form) {
  const cc = String(src.phone_cc || '').replace(/\D/g, '');
  const nat = String(src.phone_national || '').replace(/\D/g, '');
  const mobile = String(src.mobile || '').trim();
  if (!cc && !nat && !mobile) return { mobile: '', phone_cc: '', phone_national: '' };
  const parsed = parsePhone(composePhone(cc, nat) || mobile);
  if (!parsed.full) return { mobile: '', phone_cc: '', phone_national: '' };
  return { mobile: parsed.full, phone_cc: parsed.country, phone_national: parsed.national };
}

function addressPayload(src = form) {
  const line1 = collapseAddr(src.address_line1);
  const street = collapseAddr(src.address_street);
  const place = collapseAddr(src.address_place);
  const extra = collapseAddr(src.address_extra);
  const code = src.district || '';
  const address = collapseAddr(src.address);
  if (!line1 && !street && !place && !address && !code) {
    return {
      address: '',
      address_line1: '',
      address_street: '',
      address_place: '',
      address_extra: '',
      district: '',
    };
  }
  return {
    address,
    address_line1: line1,
    address_street: street,
    address_place: place,
    address_extra: extra,
    district: code,
  };
}

function collapseAddr(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function toast(msg) {
  window.dispatchEvent(new CustomEvent('be:toast', { detail: msg }));
}

function escapeAttr(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}


