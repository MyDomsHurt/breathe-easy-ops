import { contactDisplayName } from '../../shared/contact.js';
import { importContacts, usingContactsFirestore } from './contacts-store.js?v=1';
import { contactsFromCsv } from './contacts-import.js?v=3';
import { contactPanelPhone, queryContacts, uniqueContactValues } from './contacts-query.js?v=3';
import {
  contactJobsSummary,
  formatContactJobDate,
  splitJobsForContact,
} from './contact-jobs.js?v=4';
import { hongKongToday } from './team-day.js?v=5';
import { acsLabel, esc, formatMoney, jobTypeOf, notePlainText, parseAcs } from './utils.js';

export { queryContacts, uniqueContactValues };

function text(value) {
  return value == null ? '' : String(value).trim();
}

function kv(label, value) {
  const v = text(value);
  if (!v) return '';
  return `<div class="contact-kv"><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>`;
}

function billingSplit(c) {
  return [
    c && c.address_line1,
    c && c.address_street,
    c && c.address_place,
    c && c.address_territory,
  ].map(text).filter(Boolean).join(', ');
}

function hubspotRow(c) {
  const bits = [];
  if (c && c.deals != null && c.deals !== '') bits.push(String(c.deals));
  if (c && c.revenue != null && c.revenue !== '') {
    const n = Number(c.revenue);
    if (Number.isFinite(n)) bits.push(formatMoney(n));
  }
  if (!bits.length) return '';
  return kv('HubSpot', bits.join(' · '));
}

// Open rows for the contact currently painted. A new contact id clears the set.
let openContactId = '';
const openJobIds = new Set();

export function setContactJobTreeContact(contactId) {
  const id = String(contactId || '');
  if (id === openContactId) return;
  openContactId = id;
  openJobIds.clear();
}

export function toggleContactJobRow(jobId) {
  const id = String(jobId || '');
  if (!id) return false;
  if (openJobIds.has(id)) {
    openJobIds.delete(id);
    return false;
  }
  openJobIds.add(id);
  return true;
}

const TYPE_LABEL = {
  cleaning: 'Service',
  return: 'Return',
  inspection: 'Inspection',
  influencer: 'Collab',
  other: 'Other',
};

const TIME_FLAGS = [
  ['earlyStart', 'Early start'],
  ['earlyFinish', 'Early finish'],
  ['lateStart', 'Late start'],
  ['lateFinish', 'Late finish'],
];

function flagOn(job, key) {
  const value = job && job[key];
  return value === true || value === 'true';
}

function rowWhen(job) {
  const iso = text(job && job.date);
  return formatContactJobDate(iso) || iso;
}

function rowIsOpen(jobId) {
  const id = text(jobId);
  return !!id && openJobIds.has(id);
}

function badgeKind(token) {
  if (/WP/i.test(token)) return 'w';
  if (/^\d+(?:\.\d+)?S$/i.test(token)) return 's';
  if (/^\d+(?:\.\d+)?W$/i.test(token)) return 'w';
  if (/B/i.test(token)) return 'b';
  return 'x';
}

function kvRow(label, value) {
  const v = text(value);
  if (!v) return '';
  return `<div class="job-tree-kv"><span class="job-tree-k">${esc(label)}</span><span class="job-tree-v">${esc(v)}</span></div>`;
}

function section(inner, extra) {
  if (!text(inner)) return '';
  const cls = extra ? `job-tree-sec ${extra}` : 'job-tree-sec';
  return `<div class="${cls}">${inner}</div>`;
}

function jobAddress(job) {
  const full = text(job && job.address);
  if (full) return full;
  return [
    job && job.address_line1,
    job && job.address_street,
    job && job.address_place,
    job && job.address_territory,
    job && job.district,
  ].map(text).filter(Boolean).join(', ');
}

function moneyText(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return formatMoney(n);
}

function moneyCell(label, value) {
  const v = text(value);
  if (!v) return '';
  return `<div class="job-tree-cell"><span class="job-tree-k">${esc(label)}</span><span class="job-tree-v">${esc(v)}</span></div>`;
}

function moneyGrid(src) {
  const cells = [
    moneyCell('Amount', moneyText(src && src.amount)),
    moneyCell('Payment', src && src.payment),
    moneyCell('Invoice', src && src.invoice),
    moneyCell('Receipt', src && src.receipt),
    moneyCell('Credit note', src && src.credit_note),
  ].join('');
  if (!cells) return '';
  return `<div class="job-tree-money">${cells}</div>`;
}

function noteLines(value) {
  if (typeof value === 'string') {
    const line = notePlainText(value).trim();
    return line ? [line] : [];
  }
  if (!Array.isArray(value)) return [];
  const out = [];
  value.forEach((item) => {
    if (item == null) return;
    const raw = typeof item === 'string'
      ? item
      : (item.text || item.body || item.note || '');
    const line = notePlainText(raw).trim();
    if (line) out.push(line);
  });
  return out;
}

function treeBody(job) {
  const team = text(job && job.team_lead);
  const typeId = jobTypeOf(job);
  const type = TYPE_LABEL[typeId] || 'Service';
  const who = section(kvRow('Team', team) + kvRow('Type', type));
  const address = section(kvRow('Address', jobAddress(job)));
  const units = unitSection(job);
  const flags = flagSection(job);
  const money = moneySection(job);
  const office = noteSection('Office notes', noteLines(job && job.notes));
  const techRaw = job && job.technician_notes != null ? job.technician_notes : job && job.tech_notes;
  const tech = noteSection('Technician notes', noteLines(techRaw));
  const id = section(job && text(job.job_id)
    ? `<div class="job-tree-k">Job ID</div><p class="job-tree-id">${esc(text(job.job_id))}</p>`
    : '');
  return who + address + units + flags + money + office + tech + id;
}

function unitSection(job) {
  const raw = text(job && job.acs);
  if (!raw) return '';
  const label = acsLabel(parseAcs(raw));
  if (!label) return '';
  const chips = label.split(/\s+/).filter(Boolean).map((tok) => (
    `<span class="live-u live-u-${badgeKind(tok)}">${esc(tok)}</span>`
  )).join('');
  return section(`<div class="job-tree-k">Units</div><span class="live-units">${chips}</span>`, 'job-tree-units');
}

function flagSection(job) {
  const chips = TIME_FLAGS.filter(([key]) => flagOn(job, key)).map(([, label]) => (
    `<span class="job-tree-flag">${esc(label)}</span>`
  )).join('');
  if (!chips) return '';
  return section(`<div class="job-tree-flags">${chips}</div>`);
}

function moneySection(job) {
  const txs = Array.isArray(job && job.transactions) ? job.transactions : [];
  const grids = (txs.length ? txs : [job]).map(moneyGrid).filter(Boolean).join('');
  if (!grids) return '';
  return section(grids);
}

function noteSection(label, lines) {
  if (!lines.length) return '';
  const body = lines.map((line) => `<p class="job-tree-note">${esc(line)}</p>`).join('');
  return section(`<div class="job-tree-k">${esc(label)}</div>${body}`);
}

function treeItem(job) {
  const id = text(job && job.job_id);
  const open = rowIsOpen(id);
  const when = rowWhen(job);
  const time = text(job && job.time);
  const bits = [];
  if (when) bits.push(`<span class="job-tree-when">${esc(when)}</span>`);
  if (time) bits.push(`<span class="job-tree-time">${esc(time)}</span>`);
  return `<div class="job-tree-item${open ? ' is-open' : ''}">
    <button type="button" class="job-tree-row" data-job-tree="${esc(id)}" aria-expanded="${open ? 'true' : 'false'}">
      <span class="job-tree-chevron" aria-hidden="true"></span>${bits.join('')}
    </button>
    <div class="job-tree-body"${open ? '' : ' hidden'}>${treeBody(job)}</div>
  </div>`;
}

function treeGroup(title, jobs) {
  if (!jobs || !jobs.length) return '';
  return `<section class="job-tree"><h3 class="job-tree-label">${esc(title)}</h3>${jobs.map(treeItem).join('')}</section>`;
}

function bindJobTree(pane) {
  if (!pane || pane.dataset.jobTree === '1') return;
  pane.dataset.jobTree = '1';
  pane.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-job-tree]') : null;
    if (!btn || !pane.contains(btn)) return;
    e.preventDefault();
    e.stopPropagation();
    const id = btn.getAttribute('data-job-tree') || '';
    const open = id ? toggleContactJobRow(id) : btn.getAttribute('aria-expanded') !== 'true';
    const item = btn.closest('.job-tree-item');
    if (!item) return;
    item.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    const body = item.querySelector('.job-tree-body');
    if (body) body.hidden = !open;
  });
}

function byDateTime(a, b, newestFirst) {
  const dir = newestFirst ? -1 : 1;
  const d = String(a.date || '').localeCompare(String(b.date || ''));
  if (d) return d * dir;
  const t = String(a.time || '').localeCompare(String(b.time || ''));
  if (t) return t * dir;
  return String(a.job_id || '').localeCompare(String(b.job_id || ''));
}

function jobsHead(count, last, total) {
  const jobs = count === 1 ? '1 job' : count + ' jobs';
  const when = last ? 'last ' + formatContactJobDate(last) : '';
  const sum = 'total ' + Math.round(total);
  return [jobs, when, sum].filter(Boolean).join(' · ');
}

function jobsHtml(c, opts) {
  const jobs = opts && opts.jobs;
  const id = c && c.hubspot_id;
  const grouped = splitJobsForContact(jobs, id, opts && opts.today);
  const sum = contactJobsSummary(jobs, id);
  if (!sum.count) {
    return `<p class="contacts-empty-sub">no job has this contact id</p>`;
  }
  return `<p class="contact-jobs-sum">${esc(jobsHead(sum.count, sum.last, sum.total))}</p>`
    + treeGroup('Next', grouped.next)
    + treeGroup('Past', grouped.past);
}

function listedJobsHtml(jobs, todayIso) {
  const list = Array.isArray(jobs) ? jobs : [];
  if (!list.length) {
    return `<p class="contacts-empty-sub">no job has this contact id</p>`;
  }
  const next = [];
  const past = [];
  let last = '';
  let total = 0;
  for (let i = 0; i < list.length; i += 1) {
    const job = list[i];
    const date = String(job && job.date || '').trim();
    if (date && (!last || date > last)) last = date;
    if (job && job.amount != null && job.amount !== '') {
      const n = Number(job.amount);
      if (Number.isFinite(n)) total += n;
    }
    if (date >= todayIso) next.push(job);
    else past.push(job);
  }
  next.sort((a, b) => byDateTime(a, b, false));
  past.sort((a, b) => byDateTime(a, b, true));
  return `<p class="contact-jobs-sum">${esc(jobsHead(list.length, last, total))}</p>`
    + treeGroup('Next', next)
    + treeGroup('Past', past);
}

export function paneHtml(c, opts) {
  if (!c) {
    return `<div class="contact-pane-empty">Select a contact</div>`;
  }
  setContactJobTreeContact(c.hubspot_id);
  const phone = opts && Object.prototype.hasOwnProperty.call(opts, 'phone')
    ? (opts.phone || '')
    : contactPanelPhone(c, { jobs: opts && opts.jobs });
  const phoneDd = phone
    ? `${esc(phone)} <button type="button" class="ghost-btn contact-copy" data-copy-phone="${esc(phone)}">Copy</button>`
    : '';
  return `
    <div class="contact-pane-body">
      <h2>${esc(contactDisplayName(c))}</h2>
      ${phoneDd ? `<div class="contact-kv"><dt>Phone</dt><dd>${phoneDd}</dd></div>` : ''}
      ${kv('HubSpot id', c.hubspot_id)}
      ${kv('Owner', c.owner)}
      ${kv('Full address', c.address)}
      ${kv('Line 1', c.address_line1)}
      ${kv('Street', c.address_street)}
      ${kv('Place', c.address_place)}
      ${kv('Territory', c.address_territory)}
      ${kv('Billing split', billingSplit(c))}
      ${kv('Stream', c.stream)}
      ${kv('Tag', c.tag)}
      ${kv('Language', c.language)}
      ${kv('Groups', c.groups)}
      ${hubspotRow(c)}
      ${opts && opts.listed ? listedJobsHtml(opts.jobs, (opts && opts.today) || hongKongToday()) : jobsHtml(c, opts)}
    </div>`;
}

export function fillContactFilterSelect(el, values, current, allLabel) {
  if (!el) return;
  const opts = [`<option value="">${esc(allLabel || 'All')}</option>`].concat(
    (values || []).map((v) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(v)}</option>`),
  );
  el.innerHTML = opts.join('');
}

function tableHtml(rows, selectedId) {
  const body = rows.map((row) => {
    const on = row.id === selectedId ? ' on' : '';
    return `<tr class="contacts-row${on}" data-contact="${esc(row.id)}">
      <td>${esc(row.name)}</td>
      <td>${esc(row.phone)}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="2" class="contacts-empty-sub">No matches</td></tr>`;
  return `<table class="contacts-table">
    <thead>
      <tr>
        <th>Name</th>
        <th>Phone</th>
      </tr>
    </thead>
    <tbody>${body}</tbody>
  </table>`;
}

function rowSelector(id) {
  const raw = String(id || '');
  const safe = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(raw) : raw.replace(/"/g, '\\"');
  return '.contacts-row[data-contact="' + safe + '"]';
}

export function showContactSelection(el, opts = {}) {
  if (!el) return;
  const id = String(opts.id || '');
  const prev = el.querySelector('.contacts-row.on');
  if (prev && prev.getAttribute('data-contact') !== id) prev.classList.remove('on');
  const row = id ? el.querySelector(rowSelector(id)) : null;
  if (row && !row.classList.contains('on')) row.classList.add('on');
  const pane = el.querySelector('.contact-pane');
  if (!pane) return;
  pane.innerHTML = paneHtml(opts.contact, {
    jobs: opts.jobs,
    phone: opts.phone,
    listed: true,
    today: opts.today,
  });
  bindJobTree(pane);
}

export function renderContacts(el, opts = {}) {
  if (!el) return null;
  const countEl = document.getElementById('contactsCount');
  const rows = opts.rows || [];
  if (!opts.hasContacts) {
    if (countEl) countEl.textContent = '';
    if (el.dataset.contactView !== 'empty') {
      el.dataset.contactView = 'empty';
      el.innerHTML = `<div class="contacts-empty">
        <p>No contacts yet.</p>
        <p class="contacts-empty-sub">Import a HubSpot all-contacts CSV to fill this page.</p>
      </div>`;
    }
    return null;
  }
  const selectedId = String(opts.selectedId || '');
  if (countEl) countEl.textContent = `${rows.length} of ${opts.total || 0}`;
  if (
    el.dataset.contactView === 'list'
    && el._contactRows === opts.rowGen
    && el.querySelector('.contacts-table')
  ) {
    return selectedId ? { hubspot_id: selectedId } : null;
  }
  el.dataset.contactView = 'list';
  el._contactRows = opts.rowGen;
  let wrap = el.querySelector('.contacts-table-wrap');
  let pane = el.querySelector('.contact-pane');
  if (!wrap || !pane) {
    el.innerHTML = `<div class="contacts-layout">
      <div class="contacts-table-wrap"></div>
      <div class="contact-pane"></div>
    </div>`;
    wrap = el.querySelector('.contacts-table-wrap');
    pane = el.querySelector('.contact-pane');
  }
  wrap.innerHTML = tableHtml(rows, selectedId);
  pane.innerHTML = paneHtml(opts.contact, {
    jobs: opts.jobs,
    phone: opts.phone,
    listed: true,
    today: opts.today,
  });
  bindJobTree(pane);
  return selectedId ? { hubspot_id: selectedId } : null;
}

export async function importHubspotFile(file) {
  if (!file) throw new Error('Choose a CSV file');
  if (!usingContactsFirestore()) throw new Error('Sign in to import contacts into the live store');
  const text = await file.text();
  const rows = contactsFromCsv(text);
  if (!rows.length) throw new Error('No contacts with a Record ID in that CSV');
  return importContacts(rows);
}
