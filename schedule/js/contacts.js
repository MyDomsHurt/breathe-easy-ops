import { contactDisplayName } from '../../shared/contact.js';
import { importContacts, usingContactsFirestore } from './contacts-store.js?v=1';
import { contactsFromCsv } from './contacts-import.js?v=3';
import { contactPanelPhone, queryContacts, uniqueContactValues } from './contacts-query.js?v=3';
import {
  contactJobFields,
  contactJobHref,
  contactJobsSummary,
  formatContactJobDate,
  splitJobsForContact,
} from './contact-jobs.js?v=4';
import { hongKongToday } from './team-day.js?v=5';
import { esc, formatMoney } from './utils.js';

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

function payClass(pay) {
  if (pay === 'Unpaid') return 'is-unpaid';
  if (pay === 'Paid') return 'is-paid';
  return '';
}

function jobRow(j) {
  const href = contactJobHref(j);
  if (!href) return '';
  const f = contactJobFields(j);
  const payBit = f.pay
    ? `<span class="compact-pay ${payClass(f.pay)}">${esc(f.pay)}</span>`
    : '';
  return `<li><a class="contact-job job-card job-card-detailed" href="${esc(href)}" data-job="${esc(String(j.job_id || ''))}">
      <div class="compact-row">
        <div class="compact-col compact-col-time">
          ${f.day ? `<span class="compact-time">${esc(f.day)}</span>` : ''}
          ${text(f.time) ? `<span class="detailed-phone">${esc(f.time)}</span>` : ''}
        </div>
        <div class="compact-col compact-col-main">
          ${text(f.team) ? `<span class="compact-name">${esc(f.team)}</span>` : ''}
          ${f.units ? `<span class="compact-units">${esc(f.units)}</span>` : ''}
          ${f.amount ? `<p class="detailed-phone">${esc(f.amount)}</p>` : ''}
          ${f.notes ? `<p class="compact-notes">${esc(f.notes)}</p>` : ''}
        </div>
        <div class="compact-col compact-col-meta">${payBit}</div>
      </div>
    </a></li>`;
}

function jobsSection(title, jobs) {
  if (!jobs || !jobs.length) return '';
  return `<details class="contact-jobs" open>
      <summary>${esc(title)}</summary>
      <ul class="contact-jobs-list">${jobs.map(jobRow).join('')}</ul>
    </details>`;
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
    + jobsSection('Next', grouped.next)
    + jobsSection('Past', grouped.past);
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
    + jobsSection('Next', next)
    + jobsSection('Past', past);
}

export function paneHtml(c, opts) {
  if (!c) {
    return `<div class="contact-pane-empty">Select a contact</div>`;
  }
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
