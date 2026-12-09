/**
 * Derived contacts list. Rebuilt from the contact snapshot and the job store.
 * A selected id does not rebuild any of this.
 */
import { contactDisplayName, phoneDigits, phoneTail8 } from '../../shared/contact.js';
import { parsePhone } from '../../shared/phone-parse.js';
import { isCompanyDay, isCrewNote } from './team-day.js?v=5';
import { contactPanelPhone, queryContacts, uniqueContactValues } from './contacts-query.js?v=3';

const NO_JOBS = [];

let contactSource = [];
let contactById = new Map();
let filters = {};
let phoneById = new Map();
let phoneByName = new Map();
let phoneByTail = new Map();
let jobsByContact = new Map();
let rows = [];
let rowById = new Map();
let rowGen = 0;
let streams = [];
let tags = [];
let languages = [];

function storedPhone(record) {
  const cc = phoneDigits(record && record.phone_cc);
  const national = phoneDigits(record && record.phone_national);
  if (cc && national) return '+' + cc + national;
  return String(record && record.mobile || '').trim();
}

function remember(map, key, phone) {
  if (!key || !phone || map.has(key)) return;
  map.set(key, phone);
}

function phoneFor(contact) {
  const id = String(contact && contact.hubspot_id || '').trim();
  if (id && phoneById.has(id)) return phoneById.get(id);
  const name = contactDisplayName(contact);
  if (name && name !== '—' && phoneByName.has(name)) return phoneByName.get(name);
  const raw = String(contact && contact.phone || '').trim();
  const tail = phoneTail8(raw);
  const cc = phoneDigits(parsePhone(raw).country || '');
  if (tail && cc && phoneByTail.has(tail + '|' + cc)) return phoneByTail.get(tail + '|' + cc);
  return contactPanelPhone(contact);
}

function jobSort(a, b) {
  const d = String(b.date || '').localeCompare(String(a.date || ''));
  if (d) return d;
  const t = String(b.time || '').localeCompare(String(a.time || ''));
  if (t) return t;
  return String(a.job_id || '').localeCompare(String(b.job_id || ''));
}

function rebuildJobIndex(jobs) {
  phoneById = new Map();
  phoneByName = new Map();
  phoneByTail = new Map();
  const grouped = new Map();
  const list = Array.isArray(jobs) ? jobs : [];
  for (let i = 0; i < list.length; i += 1) {
    const job = list[i];
    if (!job || job.deleted === true || job.deleted === 'true') continue;
    const phone = storedPhone(job);
    if (phone) {
      const id = String(job.hubspot_id || '').trim();
      if (id) remember(phoneById, id, phone);
      const name = String(job.client_name || '').trim();
      if (name) remember(phoneByName, name, phone);
      const tail = phoneTail8(job.phone_national || job.mobile);
      const cc = phoneDigits(job.phone_cc);
      if (tail && cc) remember(phoneByTail, tail + '|' + cc, phone);
    }
    if (isCrewNote(job) || isCompanyDay(job)) continue;
    const id = String(job.hubspot_id || '').trim();
    if (!id) continue;
    let bucket = grouped.get(id);
    if (!bucket) {
      bucket = [];
      grouped.set(id, bucket);
    }
    bucket.push(job);
  }
  grouped.forEach((bucket) => bucket.sort(jobSort));
  jobsByContact = grouped;
}

function visiblePhoneChanged() {
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const contact = contactById.get(row.id);
    if (!contact) continue;
    if (phoneFor(contact) !== row.phone) return true;
  }
  return false;
}

function jobSig(id) {
  const list = jobsByContact.get(String(id || '')) || NO_JOBS;
  let sig = String(list.length);
  for (let i = 0; i < list.length; i += 1) {
    const job = list[i];
    sig += '|' + (job.job_id || '') + (job.date || '') + (job.time || '') + (job.team_lead || '') + (job.acs || '') + (job.amount == null ? '' : job.amount) + (job.payment || '') + (job.notes || '');
  }
  return sig;
}

function rebuildRows() {
  const queried = queryContacts(contactSource, filters);
  const next = [];
  const byId = new Map();
  for (let i = 0; i < queried.length; i += 1) {
    const contact = queried[i];
    const id = String(contact && contact.hubspot_id || '');
    const row = {
      id,
      name: contactDisplayName(contact),
      phone: phoneFor(contact),
    };
    next.push(row);
    if (id) byId.set(id, row);
  }
  let same = next.length === rows.length;
  if (same) {
    for (let i = 0; i < next.length; i += 1) {
      const prev = rows[i];
      const row = next[i];
      if (prev.id !== row.id || prev.name !== row.name || prev.phone !== row.phone) {
        same = false;
        break;
      }
    }
  }
  rows = next;
  rowById = byId;
  if (!same) rowGen += 1;
  return !same;
}

function rebuildOptions() {
  streams = uniqueContactValues(contactSource, 'stream');
  tags = uniqueContactValues(contactSource, 'tag');
  languages = uniqueContactValues(contactSource, 'language');
}

export function acceptContactSnapshot(list, nextFilters) {
  contactSource = Array.isArray(list) ? list : [];
  filters = nextFilters || filters;
  const byId = new Map();
  for (let i = 0; i < contactSource.length; i += 1) {
    const contact = contactSource[i];
    const id = String(contact && contact.hubspot_id || '').trim();
    if (id) byId.set(id, contact);
  }
  contactById = byId;
  rebuildOptions();
  rebuildRows();
}

export function acceptContactFilters(nextFilters) {
  filters = nextFilters || {};
  return rebuildRows();
}

export function acceptJobStore(jobs, nextFilters, selectedId) {
  if (nextFilters) filters = nextFilters;
  const prevSig = jobSig(selectedId);
  rebuildJobIndex(jobs);
  const phonesChanged = visiblePhoneChanged();
  const rowsChanged = phonesChanged ? rebuildRows() : false;
  const selectedJobsChanged = jobSig(selectedId) !== prevSig;
  return { rowsChanged, selectedJobsChanged };
}

export function contactRows() {
  return rows;
}

export function contactRowGen() {
  return rowGen;
}

export function contactSourceCount() {
  return contactSource.length;
}

export function contactFilterOptions() {
  return { stream: streams, tag: tags, language: languages };
}

export function contactRecord(id) {
  return contactById.get(String(id || '')) || null;
}

export function contactJobs(id) {
  return jobsByContact.get(String(id || '')) || NO_JOBS;
}

export function contactRowPhone(id) {
  const row = rowById.get(String(id || ''));
  return row ? row.phone : '';
}

export function chosenContactId(selectedId) {
  const id = String(selectedId || '');
  if (id && rowById.has(id)) return id;
  return rows.length ? rows[0].id : '';
}
