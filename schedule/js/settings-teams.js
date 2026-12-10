/**
 * Hidden lead names for this login.
 * sessionStorage only. Loaded when the schedule starts.
 * Add keeps a name in memory and does not store it.
 * Does not write a document. Does not change the TEAMS array.
 */

import { TEAMS } from './config.js';

let added = [];
let hidden = [];
let loginEmail = '';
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

function notify() {
  const snapshot = { added: added.slice(), hidden: hidden.slice() };
  listeners.forEach((fn) => {
    try { fn(snapshot); } catch (err) { console.error(err); }
  });
}

function browserStore() {
  try {
    const store = globalThis.sessionStorage;
    if (store && typeof store.getItem === 'function' && typeof store.setItem === 'function') return store;
  } catch (err) {
    return null;
  }
  return null;
}

function hiddenKey() {
  const who = String(loginEmail || '').trim().toLowerCase();
  return who ? 'be-hidden-leads:' + who : 'be-hidden-leads';
}

function readStoredHidden() {
  const store = browserStore();
  if (!store) return [];
  try {
    const raw = store.getItem(hiddenKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return sanitizeLeadList(parsed)
      .map((name) => canonicalName(name, knownLeadNames()))
      .filter(Boolean);
  } catch (err) {
    return [];
  }
}

function writeStoredHidden(names) {
  const store = browserStore();
  if (!store) return;
  store.setItem(hiddenKey(), JSON.stringify(names));
}

export function subscribeHiddenLeads(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initHiddenLeads(email) {
  loginEmail = String(email || '').trim().toLowerCase();
  hidden = readStoredHidden();
  notify();
  return { added: added.slice(), hidden: hidden.slice() };
}

export function setHiddenLeads(next) {
  const hiddenNext = sanitizeLeadList(next)
    .map((name) => canonicalName(name, knownLeadNames()))
    .filter(Boolean);
  writeStoredHidden(hiddenNext);
  hidden = hiddenNext;
  notify();
  return hidden.slice();
}

export function addLeadName(raw) {
  const name = cleanLeadName(raw);
  if (!name) throw new Error('Enter a lead name');
  if (canonicalName(name, knownLeadNames())) throw new Error('That lead is already listed');
  added = added.concat([name]);
  notify();
  return name;
}
