/**
 * Shared office lead list. Doc settings/office-teams.
 * added_leads holds names beyond TEAMS. hidden_leads is visibility only.
 * Never reads or writes jobs. Never changes the TEAMS array.
 */

import { TEAMS } from './config.js';

const SETTINGS_COLLECTION = 'settings';
const OFFICE_TEAMS_DOC = 'office-teams';

let added = [];
let hidden = [];
let unsub = null;
const listeners = new Set();

export function cleanLeadName(raw) {
  const name = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
  if (!name || name.length > 40) return '';
  if (/[\u0000-\u001f]/.test(name)) return '';
  return name;
}

export function sanitizeLeadList(raw) {
  const seen = new Set();
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const item of raw) {
    const name = cleanLeadName(item);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function canonicalName(name, known) {
  const key = cleanLeadName(name).toLowerCase();
  if (!key) return '';
  const hit = (known || []).find((item) => item.toLowerCase() === key);
  return hit || '';
}

export function knownLeadNamesFrom(addedRaw) {
  const extra = sanitizeLeadList(addedRaw).filter((name) => !canonicalName(name, TEAMS));
  return TEAMS.concat(extra);
}

export function nextHiddenLeads(current, known, name, hide) {
  const roster = Array.isArray(known) && known.length ? known : TEAMS.slice();
  const canonical = canonicalName(name, roster);
  const kept = sanitizeLeadList(current)
    .map((item) => canonicalName(item, roster))
    .filter((item) => item && item.toLowerCase() !== (canonical || '').toLowerCase());
  if (hide && canonical) kept.push(canonical);
  return kept;
}

export function addedLeadNames() {
  return added.slice();
}

export function hiddenLeadNames() {
  return hidden.slice();
}

export function knownLeadNames() {
  return knownLeadNamesFrom(added);
}

function applyDoc(data) {
  const body = data || {};
  added = sanitizeLeadList(body.added_leads).filter((name) => !canonicalName(name, TEAMS));
  const known = knownLeadNamesFrom(added);
  hidden = sanitizeLeadList(body.hidden_leads)
    .map((name) => canonicalName(name, known))
    .filter(Boolean);
}

function notify() {
  const snapshot = { added: added.slice(), hidden: hidden.slice() };
  listeners.forEach((fn) => {
    try { fn(snapshot); } catch (err) { console.error(err); }
  });
}

function usingFirestore() {
  try {
    return typeof firebase !== 'undefined'
      && firebase.apps
      && firebase.apps.length
      && typeof firebase.firestore === 'function';
  } catch {
    return false;
  }
}

function officeRef() {
  if (!usingFirestore()) throw new Error('Sign in to save team leads');
  return firebase.firestore().collection(SETTINGS_COLLECTION).doc(OFFICE_TEAMS_DOC);
}

export function subscribeOfficeTeams(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initOfficeTeams() {
  if (unsub) return Promise.resolve({ added: added.slice(), hidden: hidden.slice() });
  if (!usingFirestore()) {
    applyDoc(null);
    notify();
    return Promise.resolve({ added: [], hidden: [] });
  }
  return new Promise((resolve) => {
    unsub = officeRef().onSnapshot(
      (snap) => {
        applyDoc(snap.exists ? snap.data() : null);
        notify();
        resolve({ added: added.slice(), hidden: hidden.slice() });
      },
      (err) => {
        console.error('Firestore office teams snapshot failed', err);
        applyDoc(null);
        notify();
        resolve({ added: [], hidden: [] });
      },
    );
  });
}

export async function writeHiddenLeads(next) {
  const hiddenNext = sanitizeLeadList(next)
    .map((name) => canonicalName(name, knownLeadNames()))
    .filter(Boolean);
  await officeRef().set({ hidden_leads: hiddenNext }, { merge: true });
  hidden = hiddenNext;
  notify();
  return hidden.slice();
}

export async function addLeadName(raw) {
  const name = cleanLeadName(raw);
  if (!name) throw new Error('Enter a lead name');
  if (canonicalName(name, knownLeadNames())) throw new Error('That lead is already listed');
  const next = added.concat([name]);
  await officeRef().set({ added_leads: next }, { merge: true });
  added = next;
  notify();
  return name;
}
