import { DISTRICTS, JOB_TYPES, TEAMS } from './config.js?v=4';
import { canPlaceJobOnTeamDay, dateMarkState, findCrewNote, hongKongToday, isCompanyDay, isCrewNote, isTeamDayFull } from './team-day.js?v=5';
import { addDays, esc, formatDay, formatMoney, formatTime24, formatWeekLabel, jobTypeOf, mondayOf, normalizeLunch, notePlainText, parseAcs, parseISO, shortTime, weekDays, workWeekDays } from './utils.js?v=4';
import { allJobs, applyCleanAcs, applyCleanPhones, applyCleanTimes, applyOctDecLoad, applySeptemberFixes, applySeptemberLoad, clearDateMark, getJob, isStoreReady, listContactsForPhoneClean, listJobsForTimeClean, placeJobInSlot, redo, removeJob, setDateMark, setTeamDayFull, setTeamDayHighlight, setTeamDayLunch, setTeamDayMembers, setTeamDaySlots, subscribe, initStore, undo, updateJob, usingFirestore, writeJob } from './store.js?v=18';
import { isOfficeEmail, JOBS_COLLECTION } from '../../shared/firebase-config.js';
import { startScheduleAuth } from './auth.js';
import { daySlotsOf, firstEmptySlotIndex, hasTimeConflict, jobsForTeamDay, layoutSlots } from './capacity.js?v=5';
import { boardCardHtml, chronoStackWrites, clientCardName, clockOrderMoveFor, pulseRemaining, rememberPlacement, renderDayBoard, renderWeekBoard, weekDragSlotsHtml } from './board.js?v=59';
import { applyJobDrop, armClickSuppress, beginDrag, capturedDragId, clearCapturedDrag, consumeClickSuppress, jobDropKind, pointerJobUp, pointerMoved, resolveDropId } from './board-drag.js?v=3';
import { cardMenuHtml, closeBooking, createGhostJob, dayMenuHtml, getBookingForm, keepLinkedJob, linkedGhostPartner, newBookingPrefill, openBooking, swapTeamDay, toggleJobTimeFlag } from './booking.js?v=96';
import { renderJobModal, renderJobsList, renderSearchHits } from './jobs.js?v=3';
import { exportMasterRoster } from './export-roster.js?v=37';
import { initContactsStore, subscribeContacts } from './contacts-store.js?v=1';
import { fillContactFilterSelect, importHubspotFile, renderContacts, showContactSelection } from './contacts.js?v=10';
import {
  acceptContactFilters,
  acceptContactSnapshot,
  acceptJobStore,
  chosenContactId,
  contactFilterOptions,
  contactJobs,
  contactRecord,
  contactRowGen,
  contactRowPhone,
  contactRows,
  contactSourceCount,
} from './contacts-index.js?v=1';
import { isSundayDate, readJobLink } from './contact-jobs.js?v=4';
import { moveTeam, visibleTeamOrder } from './team-order.js?v=1';
import { initSettingsStore, subscribeSettings, teamOrder, writeTeamOrder } from './settings-store.js?v=2';
import {
  addLeadName,
  addedLeadNames,
  hiddenLeadNames,
  initHiddenLeads,
  knownLeadNames,
  setHiddenLeads,
  subscribeHiddenLeads,
} from './settings-teams.js?v=2';
import {
  markSeptemberLoadDone,
  planSeptemberLines,
  planSeptemberLoad,
  readSeptemberLoadDone,
  septemberLoadDone,
  validateSeptemberGlance,
} from './september-load.js?v=1';
import {
  planOctDecLines,
  planOctDecLoad,
  validateOctDecGlance,
} from './oct-dec-load.js?v=1';
import {
  markTimesCleanedDone,
  planCleanTimes,
  planCleanTimesLines,
  readTimesCleanedDone,
  timesCleanedDone,
} from './clean-times.js?v=1';
import {
  planCheckSeptember,
  planCheckSeptemberLines,
} from './september-check.js?v=1';
import {
  markPhonesCleanedDone,
  planCleanPhones,
  planCleanPhonesLines,
  phonesCleanedDone,
  readPhonesCleanedDone,
} from './clean-phones.js?v=1';
import {
  acsCleanedDone,
  markAcsCleanedDone,
  planCleanAcs,
  planCleanAcsLines,
  readAcsCleanedDone,
} from './clean-acs.js?v=1';

function calendarToday() {
  return hongKongToday();
}

const TODAY = calendarToday();
const OWNER_EMAIL = 'jefflamb1992@gmail.com';
let signedInEmail = '';
let septemberPending = null;
let octDecPending = null;
let checkSeptemberPending = null;
let cleanTimesPending = null;
let cleanPhonesPending = null;
let cleanAcsPending = null;

function isOwnerUser(email) {
  return String(email || '').toLowerCase().trim() === OWNER_EMAIL;
}

const state = {
  view: 'board',
  mode: 'week',
  monday: mondayOf(TODAY),
  weekTabs: [{ id: 1, kind: 'week', monday: mondayOf(TODAY) }],
  weekTabId: 1,
  weekTabSeq: 1,
  day: TODAY,
  teams: [...TEAMS],
  districts: [],
  types: [],
  query: '',
  focusJobId: '',
  showSunday: false,
  calYear: Number(TODAY.slice(0, 4)),
  calMonth: Number(TODAY.slice(5, 7)),
  calMenu: '',
  calOpen: false,
  contactQuery: '',
  payQuery: '',
  contactId: '',
  contactAll: false,
  contactStream: '',
  contactTag: '',
  contactLanguage: '',
  contactHasAddress: false,
  contactSort: 'name',
  contactJobsOpen: false,
};

const teamFilterOff = new Set();
let pendingJobLink = null;
let applyingJobLink = false;

function $(id) {
  return document.getElementById(id);
}

function isSunday(iso) {
  return isSundayDate(iso);
}

function boardDays() {
  return state.showSunday ? weekDays(state.monday) : workWeekDays(state.monday);
}

const CAL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CAL_DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function padCal(n) {
  return String(n).padStart(2, '0');
}

function calendarDays(year, month) {
  const first = `${year}-${padCal(month)}-01`;
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function dateControlHtml(opts = {}) {
  const year = Number(opts.year);
  const month = Number(opts.month);
  const today = String(opts.today || '');
  const monday = String(opts.monday || '');
  const menu = opts.menu || '';
  const open = !!opts.open;
  const label = formatWeekLabel(monday, !!opts.showSunday);
  const btn = `<button type="button" class="date-btn" id="dateBtn" aria-haspopup="dialog" aria-expanded="${open ? 'true' : 'false'}">${label}</button>`;
  if (!open) return btn;
  const monthLabel = CAL_MONTHS[month - 1] || '';
  const days = calendarDays(year, month);
  const yearOpen = menu === 'year';
  const monthOpen = menu === 'month';
  const yearFrom = Math.min(2018, year);
  const yearTo = Math.max(2036, year);
  const years = [];
  for (let y = yearFrom; y <= yearTo; y += 1) years.push(y);
  const yearList = yearOpen
    ? `<div class="cal-year-list" id="calYearList">${years.map((y) => (
      `<button type="button" class="cal-choice${y === year ? ' on' : ''}" data-cal-year="${y}">${y}</button>`
    )).join('')}</div>`
    : '<div class="cal-year-list" id="calYearList" hidden></div>';
  const monthList = monthOpen
    ? `<div class="cal-month-list" id="calMonthList">${CAL_MONTHS.map((name, i) => (
      `<button type="button" class="cal-choice${i + 1 === month ? ' on' : ''}" data-cal-month="${i + 1}">${name}</button>`
    )).join('')}</div>`
    : '<div class="cal-month-list" id="calMonthList" hidden></div>';
  const head = `<div class="cal-head">
      <button type="button" class="cal-year" id="calYearBtn" aria-haspopup="listbox" aria-expanded="${yearOpen ? 'true' : 'false'}">${year}</button>
      <button type="button" class="cal-month" id="calMonthBtn" aria-haspopup="listbox" aria-expanded="${monthOpen ? 'true' : 'false'}">${monthLabel}</button>
      ${yearList}${monthList}
    </div>`;
  const dow = CAL_DOW.map((d) => `<span class="cal-dow">${d}</span>`).join('');
  const cells = days.map((iso) => {
    const inMonth = iso.slice(0, 7) === `${year}-${padCal(month)}`;
    const inWeek = mondayOf(iso) === monday;
    const isToday = iso === today;
    const cls = ['cal-day'];
    if (!inMonth) cls.push('muted');
    if (inWeek) cls.push('in-week');
    if (isToday) cls.push('is-today');
    return `<button type="button" class="${cls.join(' ')}" data-cal-day="${iso}">${Number(iso.slice(8, 10))}</button>`;
  }).join('');
  return `${btn}<div class="cal-popup" id="calPopup">${head}<div class="cal-dow-row">${dow}</div><div class="cal-grid">${cells}</div><button type="button" class="cal-today" id="calToday">Today</button></div>`;
}

function paintDateControl() {
  const el = $('dateControl');
  if (!el) return;
  el.innerHTML = dateControlHtml({
    year: state.calYear,
    month: state.calMonth,
    today: TODAY,
    monday: state.monday,
    menu: state.calMenu,
    open: state.calOpen,
    showSunday: state.showSunday,
  });
}

function closeCalLists() {
  if (!state.calMenu) return;
  state.calMenu = '';
  paintDateControl();
}

function closeCalPopup() {
  if (!state.calOpen && !state.calMenu) return;
  state.calOpen = false;
  state.calMenu = '';
  paintDateControl();
}

function weekTabLabel(monday) {
  const iso = String(monday || '');
  const day = Number(iso.slice(8, 10));
  const month = Number(iso.slice(5, 7));
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!day || !month) return '';
  return day + ' ' + names[month - 1];
}

function tabIsContacts(tab) {
  return !!(tab && tab.kind === 'contacts');
}

function syncCurrentWeekTab() {
  const tab = state.weekTabs.find((t) => t.id === state.weekTabId);
  if (tab && !tabIsContacts(tab)) tab.monday = state.monday;
}

function addWeekTab(monday) {
  const week = monday || state.monday;
  state.weekTabSeq += 1;
  const id = state.weekTabSeq;
  state.weekTabs.push({ id, kind: 'week', monday: week });
  state.weekTabId = id;
  state.view = 'board';
  state.mode = 'week';
  state.monday = week;
  paint();
}

function addContactsTab() {
  let tab = state.weekTabs.find(tabIsContacts);
  if (!tab) {
    state.weekTabSeq += 1;
    tab = { id: state.weekTabSeq, kind: 'contacts' };
    state.weekTabs.push(tab);
  }
  state.weekTabId = tab.id;
  state.view = 'contacts';
  paint();
}

function openJobWeekTab(job) {
  if (!job) return;
  state.day = job.date;
  if (isSunday(job.date)) state.showSunday = true;
  state.focusJobId = job.job_id;
  hideSearchHits();
  addWeekTab(mondayOf(job.date));
  openBooking(job);
}

function selectWeekTab(id) {
  const tab = state.weekTabs.find((t) => t.id === Number(id));
  if (!tab) return;
  state.weekTabId = tab.id;
  if (tabIsContacts(tab)) {
    state.view = 'contacts';
  } else {
    state.view = 'board';
    state.monday = tab.monday;
    state.mode = 'week';
  }
  paint();
}

function closeWeekTab(id) {
  if (state.weekTabs.length <= 1) return;
  const nid = Number(id);
  const idx = state.weekTabs.findIndex((t) => t.id === nid);
  if (idx < 0) return;
  state.weekTabs.splice(idx, 1);
  if (state.weekTabId === nid) {
    const next = state.weekTabs[Math.min(idx, state.weekTabs.length - 1)];
    state.weekTabId = next.id;
    if (tabIsContacts(next)) {
      state.view = 'contacts';
    } else {
      state.view = 'board';
      state.monday = next.monday;
    }
  }
  paint();
}

function weekTabBarHtml() {
  const tabs = state.weekTabs.map((tab) => {
    const on = tab.id === state.weekTabId ? ' on' : '';
    const close = state.weekTabs.length > 1
      ? `<button type="button" class="week-tab-close" data-week-tab-close="${tab.id}" aria-label="Close tab">×</button>`
      : '';
    const label = tabIsContacts(tab) ? 'Contacts' : weekTabLabel(tab.monday);
    return `<span class="week-tab${on}" data-week-tab="${tab.id}"><button type="button" class="week-tab-hit" data-week-tab="${tab.id}">${label}</button>${close}</span>`;
  }).join('');
  return `${tabs}<button type="button" class="week-tab-add" id="weekTabAdd" aria-label="Add week">+</button>`;
}

function paintWeekTabs() {
  const el = $('weekTabBar');
  if (el) {
    el.innerHTML = '';
    el.hidden = true;
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
  }
  paintWeekTree();
}

function bindWeekTabs() {
  const el = $('weekTabBar');
  if (el && !el.dataset.bound) {
    el.dataset.bound = '1';
    el.innerHTML = '';
    el.hidden = true;
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
    el.addEventListener('click', (e) => {
      const close = e.target.closest('[data-week-tab-close]');
      if (close) {
        e.preventDefault();
        e.stopPropagation();
        closeWeekTab(close.dataset.weekTabClose);
        return;
      }
      const add = e.target.closest('#weekTabAdd');
      if (add) {
        e.preventDefault();
        addWeekTab();
        return;
      }
      const tab = e.target.closest('[data-week-tab]');
      if (tab) {
        e.preventDefault();
        selectWeekTab(tab.dataset.weekTab);
      }
    });
  }
  paintWeekTree();
}

const openYears = new Set();
const openMonths = new Set();
let treeSeeded = false;
const TREE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function treeYearList() {
  const year = Number(String(TODAY).slice(0, 4));
  const start = (Number.isFinite(year) ? year : 2026) - 6;
  return Array.from({ length: 10 }, (_, i) => start + i);
}

function lastIsoOfMonth(year, month) {
  const next = month === 12
    ? (year + 1) + '-01-01'
    : year + '-' + String(month + 1).padStart(2, '0') + '-01';
  return addDays(next, -1);
}

function monthMondays(year, month) {
  const first = year + '-' + String(month).padStart(2, '0') + '-01';
  const last = lastIsoOfMonth(year, month);
  const out = [];
  let monday = mondayOf(first);
  while (monday <= last && out.length < 6) {
    out.push(monday);
    monday = addDays(monday, 7);
  }
  return out;
}

function weekTreeLabel(monday) {
  const end = addDays(monday, 6);
  const aDay = Number(String(monday).slice(8, 10));
  const bDay = Number(String(end).slice(8, 10));
  const aMonth = Number(String(monday).slice(5, 7));
  const bMonth = Number(String(end).slice(5, 7));
  if (!aDay || !bDay || !aMonth || !bMonth) return String(monday || '');
  if (aMonth === bMonth) return aDay + '–' + bDay + ' ' + TREE_MONTHS[aMonth - 1];
  return aDay + ' ' + TREE_MONTHS[aMonth - 1] + '–' + bDay + ' ' + TREE_MONTHS[bMonth - 1];
}

function seedWeekTree() {
  if (treeSeeded) return;
  const today = String(TODAY || '');
  const monday = String(state.monday || '');
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : monday;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stamp)) return;
  treeSeeded = true;
  openYears.add(stamp.slice(0, 4));
  openMonths.add(stamp.slice(0, 7));
}

function treeChevronHtml() {
  return '<span class="tree-chevron" aria-hidden="true"></span>';
}

function selectTreeWeek(monday) {
  const week = String(monday || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return;
  state.day = week;
  state.calYear = Number(week.slice(0, 4));
  state.calMonth = Number(week.slice(5, 7));
  state.calMenu = '';
  state.calOpen = false;
  const hasWeek = state.weekTabs.some((t) => !tabIsContacts(t));
  if (!hasWeek) {
    addWeekTab(week);
    return;
  }
  const current = state.weekTabs.find((t) => t.id === state.weekTabId);
  if (!current || tabIsContacts(current)) {
    const tab = state.weekTabs.find((t) => !tabIsContacts(t));
    if (tab) state.weekTabId = tab.id;
  }
  state.view = 'board';
  state.mode = 'week';
  state.monday = week;
  syncCurrentWeekTab();
  paint();
}

function onWeekTreeClick(e) {
  const node = e.target && e.target.closest
    ? e.target.closest('[data-tree-year], [data-tree-month], [data-tree-week], [data-tree-contacts]')
    : null;
  if (!node) return;
  e.preventDefault();
  if (node.hasAttribute('data-tree-contacts')) {
    addContactsTab();
    const search = $('contactsSearch');
    if (search && typeof search.focus === 'function') search.focus();
    return;
  }
  if (node.hasAttribute('data-tree-year')) {
    const key = node.getAttribute('data-tree-year');
    if (openYears.has(key)) openYears.delete(key);
    else openYears.add(key);
    paintWeekTree();
    return;
  }
  if (node.hasAttribute('data-tree-month')) {
    const key = node.getAttribute('data-tree-month');
    if (openMonths.has(key)) openMonths.delete(key);
    else openMonths.add(key);
    paintWeekTree();
    return;
  }
  const monday = node.getAttribute('data-tree-week');
  if (monday) selectTreeWeek(monday);
}

function ensureWeekSidebar() {
  if (typeof document === 'undefined' || !document.getElementById || !document.querySelector) return null;
  const existing = document.getElementById('weekSidebar');
  if (existing) return existing;
  const root = document.getElementById('appRoot');
  const main = document.querySelector('main.page');
  if (!root || !main || !root.insertBefore) return null;
  const row = document.createElement('div');
  row.id = 'weekSidebarRow';
  const nav = document.createElement('nav');
  nav.id = 'weekSidebar';
  nav.setAttribute('aria-label', 'Weeks');
  root.insertBefore(row, main);
  row.appendChild(nav);
  row.appendChild(main);
  nav.addEventListener('click', onWeekTreeClick);
  return nav;
}

function paintWeekTree() {
  const nav = ensureWeekSidebar();
  if (!nav) return;
  const firstPaint = !treeSeeded;
  seedWeekTree();
  const scrollTop = nav.scrollTop || 0;
  const selected = String(state.monday || '');
  const contactsOn = state.view === 'contacts';
  const parts = [];
  parts.push(
    '<button type="button" class="tree-contacts' + (contactsOn ? ' is-on' : '') + '" data-tree-contacts="1">Contacts</button>',
  );
  treeYearList().forEach((year) => {
    const yKey = String(year);
    const yearOpen = openYears.has(yKey);
    const monthHtml = [];
    let yearPath = false;
    if (yearOpen) {
      for (let month = 1; month <= 12; month++) {
        const mKey = yKey + '-' + String(month).padStart(2, '0');
        const monthOpen = openMonths.has(mKey);
        const weeks = monthMondays(year, month);
        const monthPath = monthOpen && weeks.indexOf(selected) !== -1;
        if (monthPath) yearPath = true;
        monthHtml.push(
          '<div class="tree-month-block"><button type="button" class="tree-month' + (monthPath ? ' is-path' : '') + '" data-tree-month="' + mKey + '" aria-expanded="' + (monthOpen ? 'true' : 'false') + '">'
          + treeChevronHtml() + TREE_MONTHS[month - 1] + '</button>',
        );
        if (monthOpen) {
          monthHtml.push('<div class="tree-weeks">');
          weeks.forEach((monday) => {
            const on = monday === selected;
            monthHtml.push(
              '<button type="button" class="tree-week' + (on ? ' is-path' : '') + '" data-tree-week="' + monday + '"'
              + (on ? ' aria-current="date"' : '')
              + '>' + escAttr(weekTreeLabel(monday)) + '</button>',
            );
          });
          monthHtml.push('</div>');
        }
        monthHtml.push('</div>');
      }
    }
    parts.push('<div class="tree-year-block">');
    parts.push(
      '<button type="button" class="tree-year' + (yearPath ? ' is-path' : '') + '" data-tree-year="' + yKey + '" aria-expanded="' + (yearOpen ? 'true' : 'false') + '">'
      + treeChevronHtml() + yKey + '</button>',
    );
    if (yearOpen) parts.push('<div class="tree-months">' + monthHtml.join('') + '</div>');
    parts.push('</div>');
  });
  nav.innerHTML = parts.join('');
  if (firstPaint) {
    const current = nav.querySelector('[aria-current="date"]');
    if (current && typeof current.scrollIntoView === 'function') {
      try { current.scrollIntoView({ block: 'nearest' }); } catch (err) {}
    }
  } else {
    nav.scrollTop = scrollTop;
  }
}

function pickCalDay(iso) {
  const day = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  state.mode = 'week';
  state.monday = mondayOf(day);
  syncCurrentWeekTab();
  state.day = day;
  state.calMenu = '';
  state.calOpen = false;
  if (isSunday(day)) state.showSunday = true;
  paint();
}

function goCalToday() {
  state.mode = 'week';
  state.monday = mondayOf(TODAY);
  syncCurrentWeekTab();
  state.day = TODAY;
  state.calYear = Number(TODAY.slice(0, 4));
  state.calMonth = Number(TODAY.slice(5, 7));
  state.calMenu = '';
  state.calOpen = false;
  paint();
}

function bindDateControl() {
  const el = $('dateControl');
  if (!el || el.dataset.bound) return;
  el.dataset.bound = '1';
  el.addEventListener('click', (e) => {
    const dateBtn = e.target.closest('#dateBtn');
    if (dateBtn) {
      e.preventDefault();
      state.calOpen = !state.calOpen;
      state.calMenu = '';
      paintDateControl();
      return;
    }
    const yearBtn = e.target.closest('#calYearBtn');
    if (yearBtn) {
      e.preventDefault();
      state.calMenu = state.calMenu === 'year' ? '' : 'year';
      paintDateControl();
      return;
    }
    const monthBtn = e.target.closest('#calMonthBtn');
    if (monthBtn) {
      e.preventDefault();
      state.calMenu = state.calMenu === 'month' ? '' : 'month';
      paintDateControl();
      return;
    }
    const yearPick = e.target.closest('[data-cal-year]');
    if (yearPick) {
      e.preventDefault();
      state.calYear = Number(yearPick.dataset.calYear);
      state.calMenu = '';
      paintDateControl();
      return;
    }
    const monthPick = e.target.closest('[data-cal-month]');
    if (monthPick) {
      e.preventDefault();
      state.calMonth = Number(monthPick.dataset.calMonth);
      state.calMenu = '';
      paintDateControl();
      return;
    }
    const todayBtn = e.target.closest('#calToday');
    if (todayBtn) {
      e.preventDefault();
      goCalToday();
      return;
    }
    const dayBtn = e.target.closest('[data-cal-day]');
    if (dayBtn) {
      e.preventDefault();
      pickCalDay(dayBtn.dataset.calDay);
      return;
    }
    closeCalLists();
  });
}

function visibleDates() {
  return state.mode === 'day' ? [state.day] : boardDays();
}

function syncSundayUi() {
  const btn = $('sundayToggle');
  if (!btn) return;
  btn.classList.toggle('on', state.showSunday);
  btn.setAttribute('aria-pressed', state.showSunday ? 'true' : 'false');
}

function isCancelledJob(job) {
  return !!(job && (job.cancelled === true || job.cancelled === 'true'));
}

function knownBoardOrder() {
  const hidden = new Set(hiddenLeadNames().map((name) => name.toLowerCase()));
  const names = [];
  const seen = new Set();
  teamOrder().concat(addedLeadNames()).forEach((name) => {
    const key = String(name || '').toLowerCase();
    if (!key || seen.has(key) || hidden.has(key)) return;
    seen.add(key);
    names.push(name);
  });
  return names;
}

function selectedLeadNames() {
  const known = knownBoardOrder();
  if (!state.teams.length) return known;
  return visibleTeamOrder(known, state.teams, known);
}

function syncTeamsForLeads() {
  const hidden = new Set(hiddenLeadNames().map((name) => name.toLowerCase()));
  state.teams = knownLeadNames().filter((name) => {
    const key = name.toLowerCase();
    return !hidden.has(key) && !teamFilterOff.has(key);
  });
}

function teamJobs() {
  const dates = new Set(visibleDates());
  const allowed = new Set(selectedLeadNames());
  return allJobs().filter((j) => (
    !isCrewNote(j)
    && !isCompanyDay(j)
    && !isCancelledJob(j)
    && dates.has(j.date)
    && allowed.has(j.team_lead)
  ));
}

function filteredJobs() {
  return teamJobs().filter((j) => {
    if (state.districts.length && !state.districts.includes(j.district)) return false;
    if (state.types.length && !state.types.includes(jobTypeOf(j))) return false;
    return true;
  });
}

function visibleBoardTeams() {
  return selectedLeadNames();
}

function boardScrollState() {
  const wrap = typeof document !== 'undefined'
    ? document.querySelector('#boardMount .board-wrap')
    : null;
  if (wrap && (wrap.scrollTop || wrap.scrollLeft
    || wrap.scrollHeight > wrap.clientHeight + 1
    || wrap.scrollWidth > wrap.clientWidth + 1)) {
    return { kind: 'wrap', top: wrap.scrollTop, left: wrap.scrollLeft };
  }
  const page = typeof document !== 'undefined'
    ? (document.scrollingElement || document.documentElement)
    : null;
  return { kind: 'page', top: page ? page.scrollTop : 0, left: page ? page.scrollLeft : 0 };
}

function restoreBoardScroll(saved) {
  if (!saved) return;
  if (saved.kind === 'wrap') {
    const wrap = typeof document !== 'undefined'
      ? document.querySelector('#boardMount .board-wrap')
      : null;
    if (wrap) {
      wrap.scrollTop = saved.top;
      wrap.scrollLeft = saved.left;
      return;
    }
  }
  const page = typeof document !== 'undefined'
    ? (document.scrollingElement || document.documentElement)
    : null;
  if (!page) return;
  page.scrollTop = saved.top;
  page.scrollLeft = saved.left;
}

function settlePlacedDay(date, team, placedId, placedSlot) {
  if (!date || !team) return;
  if (placedId != null && Number.isFinite(Number(placedSlot))) rememberPlacement(placedId, placedSlot);
  const move = clockOrderMoveFor(jobsForTeamDay(allJobs(), date, team), findCrewNote(allJobs(), date, team), placedId);
  if (!move) return;
  const prev = getJob(move.job_id);
  if (!prev || Number(prev.stack_order) === move.stack_order) return;
  updateJob(move.job_id, { stack_order: move.stack_order });
}

function abandonPlacement() {
  pendingPlace = null;
}

function paintBoard() {
  const mount = $('boardMount');
  if (!mount) return;
  const saved = boardScrollState();
  const jobs = filteredJobs();
  const rosterJobs = teamJobs();
  const teams = visibleBoardTeams();
  if (state.mode === 'week') {
    renderWeekBoard(mount, { jobs: rosterJobs, chipJobs: jobs, days: boardDays(), teams, lookupJobs: allJobs(), today: TODAY });
  } else {
    renderDayBoard(mount, { jobs: rosterJobs, chipJobs: jobs, date: state.day, teams, lookupJobs: allJobs(), today: TODAY });
  }
  restoreBoardScroll(saved);
}

function contactFilterOpts() {
  return {
    query: state.contactQuery,
    all: state.contactAll,
    stream: state.contactStream,
    tag: state.contactTag,
    language: state.contactLanguage,
    hasAddress: state.contactHasAddress,
    sort: state.contactSort,
  };
}

function contactRenderOpts() {
  const id = chosenContactId(state.contactId);
  return {
    rows: contactRows(),
    rowGen: contactRowGen(),
    hasContacts: contactSourceCount() > 0,
    total: contactSourceCount(),
    selectedId: id,
    contact: id ? contactRecord(id) : null,
    jobs: id ? contactJobs(id) : undefined,
    phone: id ? contactRowPhone(id) : '',
  };
}

function paintContacts(list) {
  if (Array.isArray(list)) acceptContactSnapshot(list, contactFilterOpts());
  if (state.view !== 'contacts') return;
  syncContactFilters();
  const picked = renderContacts($('contactsMount'), contactRenderOpts());
  if (picked && picked.hubspot_id) state.contactId = picked.hubspot_id;
  else state.contactId = '';
}

function paintContactList() {
  paintContacts();
}

function onContactJobs(jobs) {
  const result = acceptJobStore(jobs, contactFilterOpts(), state.contactId);
  if (state.view !== 'contacts') return;
  if (result.rowsChanged) {
    paintContactList();
    return;
  }
  if (!result.selectedJobsChanged || !state.contactId) return;
  const id = state.contactId;
  showContactSelection($('contactsMount'), {
    id,
    contact: contactRecord(id),
    jobs: contactJobs(id),
    phone: contactRowPhone(id),
  });
}

function applyContactFilters() {
  const changed = acceptContactFilters(contactFilterOpts());
  if (state.view !== 'contacts') return;
  syncContactFilters();
  if (!changed) return;
  paintContactList();
}

const PAYMENT_LISTS = [
  { key: 'invoice', label: 'Invoice' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'deposit', label: 'Deposit' },
];
const openPaymentLists = new Set();

function paymentKey(job) {
  const pay = String(job && job.payment || '').trim().toLowerCase();
  if (pay === 'unpaid') return 'unpaid';
  if (pay === 'deposit') return 'deposit';
  if (pay === 'invoice') return 'invoice';
  return '';
}

function paymentAmountText(job) {
  if (!job || job.amount == null || job.amount === '') return '';
  const n = Number(job.amount);
  if (!Number.isFinite(n)) return '';
  return formatMoney(n);
}

function paymentDay(job) {
  const iso = String(job && job.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return formatDay(iso);
}

function paymentPhone(job) {
  const raw = String((job && (job.mobile || job.phone_national)) || '');
  let digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.indexOf('852') === 0 && digits.length >= 11) digits = digits.slice(-8);
  if (digits.length > 8) digits = digits.slice(-8);
  if (digits.length === 8) return digits.slice(0, 4) + ' ' + digits.slice(4);
  return digits;
}

function togglePaymentList(key) {
  const id = String(key || '');
  if (!id) return;
  if (openPaymentLists.has(id)) openPaymentLists.delete(id);
  else openPaymentLists.add(id);
}

function paymentDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function paymentQueryMatch(job, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const name = String(job && job.client_name || '').toLowerCase();
  if (name.includes(q)) return true;
  const qDigits = paymentDigits(q);
  if (!qDigits) return false;
  const phones = [job && job.mobile, job && job.phone_national];
  return phones.some((phone) => {
    const digits = paymentDigits(phone);
    return !!(digits && digits.includes(qDigits));
  });
}

function paymentRows(query) {
  const groups = { unpaid: [], deposit: [], invoice: [] };
  allJobs().forEach((job) => {
    if (!job || job.deleted === true || job.deleted === 'true') return;
    if (isCrewNote(job) || isCompanyDay(job) || isCancelledJob(job)) return;
    const key = paymentKey(job);
    if (!key || !paymentQueryMatch(job, query)) return;
    groups[key].push(job);
  });
  const byRow = (a, b) => {
    const byDate = String(a.date || '').localeCompare(String(b.date || ''));
    if (byDate) return byDate;
    return String(a.client_name || '').localeCompare(String(b.client_name || ''));
  };
  PAYMENT_LISTS.forEach((list) => groups[list.key].sort(byRow));
  return groups;
}

function paymentsListHtml(list, rows) {
  const open = openPaymentLists.has(list.key);
  const count = rows.length;
  const body = !open
    ? ''
    : (count
      ? `<table class="pay-table"><thead><tr><th class="pay-client">Client</th><th class="pay-date">Date</th><th class="pay-amount">Amount</th><th class="pay-phone">Phone</th></tr></thead><tbody>${
        rows.map((job) => {
          const amount = paymentAmountText(job);
          const phone = paymentPhone(job);
          return `<tr data-job="${esc(job.job_id)}"><td class="pay-client">${esc(clientCardName(job.client_name))}</td><td class="pay-date">${esc(paymentDay(job))}</td><td class="pay-amount">${amount ? esc(amount) : ''}</td><td class="pay-phone">${phone ? esc(phone) : ''}</td></tr>`;
        }).join('')
      }</tbody></table>`
      : '<p class="pay-empty">No jobs</p>');
  return `<section class="pay-list is-${list.key}${open ? ' is-open' : ''}">
    <button type="button" class="pay-list-head" data-payment-toggle="${esc(list.key)}" aria-expanded="${open ? 'true' : 'false'}">
      <span class="pay-chevron" aria-hidden="true"></span>
      <span class="pay-list-name">${esc(list.label)}</span>
      <span class="pay-list-count">${count}</span>
    </button>
    ${body}
  </section>`;
}

function paintPayments() {
  const mount = $('paymentsMount');
  if (!mount) return;
  const input = $('paymentsSearch');
  if (input && input.value !== state.payQuery) input.value = state.payQuery;
  const groups = paymentRows(state.payQuery);
  mount.innerHTML = PAYMENT_LISTS.map((list) => paymentsListHtml(list, groups[list.key])).join('');
}

const stackRewriteTries = new Map();
const stackRewriteSig = new Map();
let rewritingStacks = false;

function rewriteVisibleStackOrders() {
  if (rewritingStacks || state.view !== 'board' || !isStoreReady()) return;
  const dates = visibleDates();
  const teams = visibleBoardTeams();
  if (!dates.length || !teams.length) return;
  rewritingStacks = true;
  try {
    const jobs = allJobs();
    for (const date of dates) {
      for (const team of teams) {
        const key = date + '|' + team;
        const day = [];
        for (const job of jobs) {
          if (!job || job.deleted) continue;
          if (isCrewNote(job) || isCompanyDay(job) || isCancelledJob(job)) continue;
          if (job.date !== date || job.team_lead !== team) continue;
          day.push(job);
        }
        const sig = day.map((job) => job.job_id).sort().join('|');
        const writes = chronoStackWrites(day);
        if (!writes.length) {
          stackRewriteSig.set(key, sig);
          continue;
        }
        if (stackRewriteSig.get(key) === sig) continue;
        const tries = stackRewriteTries.get(key) || 0;
        if (tries >= 2) continue;
        stackRewriteTries.set(key, tries + 1);
        for (const row of writes) {
          const prev = getJob(row.job_id);
          if (!prev) continue;
          writeJob({ ...prev, stack_order: row.stack_order }, null);
        }
      }
    }
  } finally {
    rewritingStacks = false;
  }
}

function paint() {
  const mount = $('boardMount');
  if (!mount) return;
  const jobs = filteredJobs();
  paintDateControl();
  paintWeekTabs();
  $('viewBoard').hidden = state.view !== 'board';
  $('viewJobs').hidden = state.view !== 'jobs';
  if ($('viewContacts')) $('viewContacts').hidden = state.view !== 'contacts';
  if ($('viewPayments')) $('viewPayments').hidden = state.view !== 'payments';
  const root = $('appRoot');
  if (root) root.dataset.view = state.view;
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('on', el.dataset.nav === state.view);
  });

  if (state.view === 'board') {
    rewriteVisibleStackOrders();
    paintBoard();
  } else if (state.view === 'jobs') {
    renderJobsList($('jobsMount'), jobs, state.query);
  } else if (state.view === 'contacts') {
    paintContacts();
  } else if (state.view === 'payments') {
    paintPayments();
  }
  syncFilterUi();
  syncSundayUi();
  focusJobOnBoard();
  syncRescheduleChrome();
  syncGhostChrome();
  schedulePulseClear();
  consumePendingJobLink();
}

function stripJobLink() {
  if (typeof history === 'undefined' || typeof history.replaceState !== 'function') return;
  if (typeof window === 'undefined' || !window.location) return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('date') && !url.searchParams.has('job')) return;
    url.searchParams.delete('date');
    url.searchParams.delete('job');
    const next = url.pathname + url.search + url.hash;
    history.replaceState({}, '', next);
  } catch (err) {}
}

function consumePendingJobLink() {
  if (!pendingJobLink || applyingJobLink) return;
  const job = getJob(pendingJobLink.jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  applyingJobLink = true;
  pendingJobLink = null;
  stripJobLink();
  state.view = 'board';
  state.mode = 'week';
  state.monday = mondayOf(job.date);
  syncCurrentWeekTab();
  state.day = job.date;
  if (isSunday(job.date)) state.showSunday = true;
  state.focusJobId = job.job_id;
  paint();
  abandonPlacement();
  openBooking(job);
  focusJobOnBoard();
  applyingJobLink = false;
}

function schedulePulseClear() {
  clearTimeout(schedulePulseClear._t);
  let next = Infinity;
  for (const job of allJobs()) {
    const remain = pulseRemaining(job);
    if (remain > 0 && remain < next) next = remain;
  }
  if (next < Infinity) {
    schedulePulseClear._t = setTimeout(() => paint(), next + 40);
  }
}

function focusJobOnBoard() {
  if (!state.focusJobId || state.view !== 'board') return;
  const el = document.querySelector(`#boardMount [data-job="${CSS.escape(state.focusJobId)}"]`);
  if (!el) return;
  el.classList.add('is-focus');
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function goToJob(job) {
  if (!job) return;
  state.view = 'board';
  state.mode = 'week';
  state.monday = mondayOf(job.date);
  syncCurrentWeekTab();
  state.day = job.date;
  if (isSunday(job.date)) state.showSunday = true;
  state.focusJobId = job.job_id;
  hideSearchHits();
  paint();
  renderJobModal($('modalRoot'), null);
  abandonPlacement();
  openBooking(job);
}

function hideSearchHits() {
  const box = $('searchHits');
  if (!box) return;
  box.hidden = true;
}

function startVanEdit(btn) {
  const date = btn.dataset.editVan;
  const team = btn.dataset.editVanTeam;
  const current = btn.dataset.vanValue || '';
  if (!date || !team) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'cell-van-input';
  input.value = current;
  input.setAttribute('aria-label', 'Who is on the van');
  btn.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  function finish(save) {
    if (done) return;
    done = true;
    if (save) {
      const next = input.value.trim();
      if (next !== current) {
        setTeamDayMembers(date, team, next);
        toast(next ? `Van: ${next}` : 'Van cleared');
        return;
      }
    }
    paint();
  }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('mousedown', (e) => e.stopPropagation());
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('blur', () => finish(true));
}

function startLunchEdit(btn) {
  const date = btn.dataset.editLunch;
  const team = btn.dataset.editLunchTeam;
  const current = btn.dataset.lunchValue || '';
  if (!date || !team) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'cell-lunch-input';
  input.value = current;
  input.placeholder = '14:00';
  input.setAttribute('aria-label', 'Lunch start');
  btn.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  function finish(save) {
    if (done) return;
    done = true;
    if (save) {
      const next = normalizeLunch(input.value);
      if (next !== current) {
        setTeamDayLunch(date, team, next);
        toast(next ? `Lunch ${next}` : 'Lunch cleared');
        return;
      }
    }
    paint();
  }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('mousedown', (e) => e.stopPropagation());
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('blur', () => finish(true));
}

let dayMarkMenuDate = '';

function dayMarkMenuEl() {
  let el = document.getElementById('dayMarkMenu');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'dayMarkMenu';
  el.className = 'day-mark-menu';
  el.hidden = true;
  document.body.appendChild(el);
  el.addEventListener('mousedown', (e) => e.stopPropagation());
  el.addEventListener('click', (e) => {
    const choice = e.target.closest('[data-day-mark-choice]');
    if (choice) {
      e.preventDefault();
      paintDayMarkForm(choice.dataset.dayMarkChoice);
      return;
    }
    if (e.target.closest('[data-day-mark-save]')) {
      e.preventDefault();
      saveDayMarkForm();
      return;
    }
    if (e.target.closest('[data-day-mark-clear]')) {
      e.preventDefault();
      applyDayMarkClear();
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.name !== 'dayMarkScope') return;
    const kind = (el.querySelector('[data-day-mark-kind]') || {}).dataset.dayMarkKind;
    if (kind === 'meeting') {
      paintDayMarkForm('meeting', {
        allDay: e.target.value === 'all',
        teams: tickedTeamsFromMenu(el),
        time: (el.querySelector('[data-day-mark-time]') || {}).value || '',
        end: (el.querySelector('[data-day-mark-end]') || {}).value || '',
      });
      return;
    }
    if (kind === 'building') {
      paintDayMarkForm('building', {
        allDay: e.target.value === 'all',
        teams: tickedTeamsFromMenu(el),
      });
    }
  });
  return el;
}

function closeDayMarkMenu() {
  const el = document.getElementById('dayMarkMenu');
  if (el) el.hidden = true;
  dayMarkMenuDate = '';
}

function teamTickHtml(ticked) {
  const on = new Set(ticked && ticked.length ? ticked : TEAMS);
  return `<div class="day-mark-teams">${TEAMS.map((t) => {
    const checked = on.has(t) ? ' checked' : '';
    return `<label class="day-mark-team"><input type="checkbox" data-day-mark-team value="${escAttr(t)}"${checked}>${escAttr(t)}</label>`;
  }).join('')}</div>`;
}

function escAttr(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;');
}

function paintDayMarkForm(kind, over) {
  const el = dayMarkMenuEl();
  const date = dayMarkMenuDate;
  if (!date) return;
  const state = dateMarkState(allJobs(), date);
  const same = state.kind === kind;
  const ticked = over && Array.isArray(over.teams) ? over.teams : TEAMS.slice();
  let body = '';
  if (kind === 'holiday') {
    const name = same && state.name ? state.name : 'Public holiday';
    body = `<label class="day-mark-field">Name
      <input type="text" data-day-mark-name value="${escAttr(name)}" aria-label="Public holiday name">
    </label>`;
  } else if (kind === 'meeting') {
    const allDay = over && over.allDay != null ? !!over.allDay : (same ? !!state.allDay : true);
    const time = over && over.time != null ? over.time : (same && !allDay ? state.time : '');
    const end = over && over.end != null ? over.end : (same && !allDay ? state.end : '');
    body = `${teamTickHtml(ticked)}
      <div class="day-mark-scope">
        <label><input type="radio" name="dayMarkScope" value="timed"${allDay ? '' : ' checked'}> Timed</label>
        <label><input type="radio" name="dayMarkScope" value="all"${allDay ? ' checked' : ''}> Whole day</label>
      </div>
      ${allDay ? '' : `<label class="day-mark-field">Start
        <input type="text" data-day-mark-time value="${escAttr(time)}" placeholder="09:00" aria-label="Team meeting start">
      </label>
      <label class="day-mark-field">End
        <input type="text" data-day-mark-end value="${escAttr(end)}" placeholder="10:30" aria-label="Team meeting end">
      </label>`}`;
  } else if (kind === 'building') {
    const allDay = over && over.allDay != null ? !!over.allDay : (same ? !!state.allDay : false);
    const time = same && !allDay ? state.time : '';
    body = `${teamTickHtml(ticked)}
      <div class="day-mark-scope">
        <label><input type="radio" name="dayMarkScope" value="timed"${allDay ? '' : ' checked'}> Timed</label>
        <label><input type="radio" name="dayMarkScope" value="all"${allDay ? ' checked' : ''}> Whole day</label>
      </div>
      ${allDay ? '' : `<label class="day-mark-field">Start
        <input type="text" data-day-mark-time value="${escAttr(time)}" placeholder="09:00" aria-label="Team building start">
      </label>`}`;
  } else {
    return;
  }
  el.innerHTML = `<div class="day-mark-choices">
      <button type="button" data-day-mark-choice="holiday"${kind === 'holiday' ? ' class="on"' : ''}>Public holiday</button>
      <button type="button" data-day-mark-choice="meeting"${kind === 'meeting' ? ' class="on"' : ''}>Team meeting</button>
      <button type="button" data-day-mark-choice="building"${kind === 'building' ? ' class="on"' : ''}>Team building</button>
    </div>
    <div class="day-mark-form" data-day-mark-kind="${kind}">
      ${body}
      <div class="day-mark-actions">
        <button type="button" class="primary-btn" data-day-mark-save>Save</button>
        <button type="button" class="ghost-btn" data-day-mark-clear>Clear</button>
      </div>
    </div>`;
  el.hidden = false;
  const focus = el.querySelector('[data-day-mark-name], [data-day-mark-time]');
  if (focus) {
    focus.focus();
    if (focus.select) focus.select();
  }
}

function tickedTeamsFromMenu(el) {
  return Array.from(el.querySelectorAll('[data-day-mark-team]:checked')).map((n) => n.value);
}

function saveDayMarkForm() {
  const el = dayMarkMenuEl();
  const date = dayMarkMenuDate;
  const form = el.querySelector('[data-day-mark-kind]');
  const kind = form && form.dataset.dayMarkKind;
  if (!date || !kind) return;
  const saved = boardScrollState();
  if (kind === 'holiday') {
    const name = String((el.querySelector('[data-day-mark-name]') || {}).value || '').trim();
    if (!name) {
      clearDateMark(date);
      toast('Cleared');
    } else {
      setDateMark(date, { kind: 'holiday', name });
      toast(name);
    }
  } else if (kind === 'meeting') {
    const teams = tickedTeamsFromMenu(el);
    if (!teams.length) {
      toast('Tick a team');
      return;
    }
    const allDay = !!(el.querySelector('input[name="dayMarkScope"][value="all"]') || {}).checked;
    if (allDay) {
      setDateMark(date, { kind: 'meeting', teams, allDay: true });
      toast('Team meeting');
    } else {
      const time = formatTime24((el.querySelector('[data-day-mark-time]') || {}).value);
      const end = formatTime24((el.querySelector('[data-day-mark-end]') || {}).value);
      if (!time) {
        toast('Start time is required');
        return;
      }
      if (!end) {
        toast('End time is required');
        return;
      }
      setDateMark(date, { kind: 'meeting', teams, time, end, allDay: false });
      toast(`Team meeting ${time}–${end}`);
    }
  } else if (kind === 'building') {
    const teams = tickedTeamsFromMenu(el);
    if (!teams.length) {
      toast('Tick a team');
      return;
    }
    const allDay = !!(el.querySelector('input[name="dayMarkScope"][value="all"]') || {}).checked;
    if (allDay) {
      setDateMark(date, { kind: 'building', teams, allDay: true });
      toast('Team building');
    } else {
      const time = formatTime24((el.querySelector('[data-day-mark-time]') || {}).value);
      if (!time) {
        toast('Start time is required');
        return;
      }
      setDateMark(date, { kind: 'building', teams, time, allDay: false });
      toast(`Team building ${time}`);
    }
  }
  closeDayMarkMenu();
  paint();
  restoreBoardScroll(saved);
}

function applyDayMarkClear() {
  const date = dayMarkMenuDate;
  if (!date) return;
  const saved = boardScrollState();
  clearDateMark(date);
  closeDayMarkMenu();
  toast('Cleared');
  paint();
  restoreBoardScroll(saved);
}

function openDayMarkMenu(head) {
  if (!isOfficeEmail(signedInEmail)) {
    toast('Only office can mark this date');
    return;
  }
  const date = head.dataset.dayMark;
  if (!date) return;
  const el = dayMarkMenuEl();
  dayMarkMenuDate = date;
  el.innerHTML = `<div class="day-mark-choices">
      <button type="button" data-day-mark-choice="holiday">Public holiday</button>
      <button type="button" data-day-mark-choice="meeting">Team meeting</button>
      <button type="button" data-day-mark-choice="building">Team building</button>
    </div>`;
  el.hidden = false;
  const rect = head.getBoundingClientRect();
  const width = Math.max(220, rect.width);
  let left = rect.left;
  if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(rect.bottom + 4)}px`;
  el.style.width = `${Math.round(width)}px`;
}

let rescheduleMode = null;
let rescheduleDest = null;
let ghostMode = null;
let ghostDest = null;
let keepTargetId = null;

function rescheduleDateLabel(iso) {
  const parts = String(iso || '').split('-');
  if (parts.length !== 3 || !parts[0]) return String(iso || '');
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function rescheduleTarget(e) {
  const node = e.target && e.target.closest ? e.target : null;
  if (!node) return null;
  const gap = node.closest('[data-week-hole], [data-week-open], [data-empty-slot], [data-book-date][data-book-team]');
  const cell = node.closest('[data-date][data-team]');
  const date = (gap && gap.dataset.bookDate) || (cell && cell.dataset.date) || '';
  const team = (gap && gap.dataset.bookTeam) || (cell && cell.dataset.team) || '';
  if (!date || !team) return null;
  const slot = gap && gap.dataset.slot != null && gap.dataset.slot !== '' ? Number(gap.dataset.slot) : NaN;
  return { date, team, slot: Number.isFinite(slot) ? slot : null };
}

function closeReschedulePopup() {
  const pop = $('reschedulePop');
  if (pop) pop.hidden = true;
}

function ensureReschedulePopup() {
  let pop = $('reschedulePop');
  if (pop) return pop;
  pop = document.createElement('div');
  pop.id = 'reschedulePop';
  pop.className = 'reschedule-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = `<div class="reschedule-pop-card">
      <p id="reschedulePopText"></p>
      <div class="reschedule-pop-actions">
        <button type="button" class="ghost-btn" id="reschedulePopCancel">Cancel</button>
        <button type="button" class="primary-btn" id="reschedulePopConfirm">Confirm</button>
      </div>
    </div>`;
  document.body.appendChild(pop);
  pop.addEventListener('click', (e) => {
    if (e.target !== pop) return;
    e.preventDefault();
    rescheduleDest = null;
    closeReschedulePopup();
  });
  pop.querySelector('#reschedulePopCancel').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    rescheduleDest = null;
    closeReschedulePopup();
  });
  pop.querySelector('#reschedulePopConfirm').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    finishRescheduleMove();
  });
  return pop;
}

function openRescheduleConfirm(target) {
  if (!rescheduleMode || !target) return;
  rescheduleDest = target;
  const pop = ensureReschedulePopup();
  const text = pop.querySelector('#reschedulePopText');
  const client = rescheduleMode.client || '—';
  const date = rescheduleDateLabel(target.date);
  const team = target.team;
  const time = shortTime({ time: rescheduleMode.time });
  if (text) text.textContent = `Move ${client} to ${date} with ${team}? Time stays ${time}.`;
  pop.hidden = false;
}

function sourceRescheduleCard(id) {
  let list = [];
  try {
    list = document.querySelectorAll(`#boardMount [data-job="${CSS.escape(id)}"]`);
  } catch (err) {
    list = document.querySelectorAll(`#boardMount [data-job="${id}"]`);
  }
  for (const el of list) {
    if (!el.closest('#rescheduleSticky')) return el;
  }
  return null;
}

function syncRescheduleSticky(mount) {
  const existing = $('rescheduleSticky');
  if (!mount) {
    if (existing) existing.remove();
    return;
  }
  const job = rescheduleMode ? getJob(rescheduleMode.jobId) : null;
  if (!job) {
    if (existing) existing.remove();
    return;
  }
  const sticky = existing || document.createElement('div');
  sticky.id = 'rescheduleSticky';
  sticky.className = 'reschedule-sticky week-cell';
  sticky.setAttribute('aria-hidden', 'true');
  sticky.innerHTML = boardCardHtml(job, hasTimeConflict(job, allJobs()), true);
  const button = sticky.querySelector('button');
  if (button) button.tabIndex = -1;
  mount.appendChild(sticky);
}

function syncRescheduleChrome() {
  const view = $('viewBoard');
  const mount = $('boardMount');
  const on = !!rescheduleMode;
  if (view) view.classList.toggle('is-reschedule', on);
  if (mount) mount.classList.toggle('is-reschedule', on);
  let banner = $('rescheduleBanner');
  if (!on) {
    if (banner) banner.remove();
    const sticky = $('rescheduleSticky');
    if (sticky) sticky.remove();
    document.querySelectorAll('#boardMount .is-reschedule').forEach((el) => el.classList.remove('is-reschedule'));
    return;
  }
  if (!banner && view && mount) {
    banner = document.createElement('div');
    banner.id = 'rescheduleBanner';
    banner.className = 'reschedule-banner';
    banner.innerHTML = '<p>Reschedule mode — click a cell to move this job. Time stays the same.</p><button type="button" id="rescheduleExit">Exit</button>';
    view.insertBefore(banner, mount);
    const exitBtn = banner.querySelector('#rescheduleExit');
    if (exitBtn) {
      exitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        leaveReschedule(true);
      });
    }
  }
  syncRescheduleSticky(mount);
  document.querySelectorAll('#boardMount .is-reschedule').forEach((el) => el.classList.remove('is-reschedule'));
  const card = sourceRescheduleCard(rescheduleMode.jobId);
  if (!card) return;
  card.classList.add('is-reschedule');
  const cell = card.closest('[data-date][data-team]');
  if (cell) cell.classList.add('is-reschedule');
}

function onRescheduleChoiceOutside(e) {
  const choice = $('rescheduleChoice');
  if (!choice) {
    document.removeEventListener('click', onRescheduleChoiceOutside, true);
    return;
  }
  const node = e.target && e.target.closest ? e.target : null;
  if (node && (node.closest('#rescheduleChoice') || node.closest('#rescheduleJob'))) return;
  closeRescheduleChoice();
}

function closeRescheduleChoice() {
  const choice = $('rescheduleChoice');
  if (choice) choice.remove();
  const btn = $('rescheduleJob');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.removeEventListener('click', onRescheduleChoiceOutside, true);
}

function jobNeedsReschedule(job) {
  return !!(job && (job.needs_reschedule === true || job.needs_reschedule === 'true'));
}

function markJobNeedsReschedule(jobId) {
  const job = getJob(jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  updateJob(jobId, { needs_reschedule: true });
}

function clearJobNeedsReschedule(jobId) {
  const job = getJob(jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  updateJob(jobId, { needs_reschedule: false });
}

function placeRescheduleChoice(choice, btn) {
  const margin = 8;
  const rect = btn.getBoundingClientRect();
  choice.style.top = '0px';
  choice.style.left = '0px';
  const box = choice.getBoundingClientRect();
  let left = rect.left;
  if (left + box.width > window.innerWidth - margin) left = window.innerWidth - box.width - margin;
  if (left < margin) left = margin;
  let top = rect.top - box.height - margin;
  if (top < margin) top = rect.bottom + margin;
  choice.style.top = `${Math.round(top)}px`;
  choice.style.left = `${Math.round(left)}px`;
}

function openRescheduleChoice(jobId, markedFlag) {
  const btn = $('rescheduleJob');
  const form = getBookingForm();
  const id = jobId || (form && form.job_id);
  if (!btn || !id) return;
  if ($('rescheduleChoice')) {
    closeRescheduleChoice();
    return;
  }
  const job = getJob(id);
  const marked = typeof markedFlag === 'boolean' ? markedFlag : jobNeedsReschedule(job);
  const choice = document.createElement('div');
  choice.id = 'rescheduleChoice';
  choice.className = 'reschedule-choice';
  choice.setAttribute('role', 'menu');
  choice.innerHTML = `<button type="button" id="rescheduleMark">${marked ? 'Unmark' : 'Mark'}</button><button type="button" id="rescheduleMove">Move</button>`;
  document.body.appendChild(choice);
  placeRescheduleChoice(choice, btn);
  btn.setAttribute('aria-expanded', 'true');
  setTimeout(() => {
    if ($('rescheduleChoice')) document.addEventListener('click', onRescheduleChoiceOutside, true);
  }, 0);
  choice.querySelector('#rescheduleMark').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeRescheduleChoice();
    if (marked) clearJobNeedsReschedule(id);
    else markJobNeedsReschedule(id);
  });
  choice.querySelector('#rescheduleMove').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeRescheduleChoice();
    abandonPlacement();
    closeBooking();
    startReschedule(id);
  });
}

function showRescheduleWeek(date, jobId) {
  state.view = 'board';
  state.mode = 'week';
  if (date) {
    state.monday = mondayOf(date);
    syncCurrentWeekTab();
    state.day = date;
    if (isSunday(date)) state.showSunday = true;
  }
  if (jobId) state.focusJobId = jobId;
}

function leaveReschedule(restore) {
  const snap = rescheduleMode;
  rescheduleMode = null;
  rescheduleDest = null;
  closeReschedulePopup();
  if (restore && snap) {
    const job = getJob(snap.jobId);
    if (job && (job.date !== snap.date || job.team_lead !== snap.team || String(job.time || '') !== String(snap.time || ''))) {
      updateJob(snap.jobId, {
        date: snap.date,
        team_lead: snap.team,
        time: snap.time,
      });
    }
    showRescheduleWeek(snap.date, snap.jobId);
    paint();
    return;
  }
  syncRescheduleChrome();
}

function startReschedule(jobId) {
  const job = getJob(jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  if (ghostMode) leaveGhost();
  rescheduleDest = null;
  closeReschedulePopup();
  rescheduleMode = {
    jobId: job.job_id,
    date: job.date,
    team: job.team_lead,
    time: job.time || '',
    client: clientCardName(job.client_name),
  };
  showRescheduleWeek(job.date, job.job_id);
  paint();
}

function finishRescheduleMove() {
  const snap = rescheduleMode;
  const dest = rescheduleDest;
  if (!snap || !dest) return;
  const job = getJob(snap.jobId);
  closeReschedulePopup();
  rescheduleDest = null;
  if (!job) {
    leaveReschedule(false);
    return;
  }
  const same = job.date === dest.date && job.team_lead === dest.team;
  if (!same && !canPlaceJobOnTeamDay(allJobs(), dest.date, dest.team, job)) return;
  rescheduleMode = null;
  syncRescheduleChrome();
  if (!same) {
    const slot = Number.isFinite(dest.slot)
      ? dest.slot
      : firstEmptySlotIndex(allJobs(), dest.date, dest.team, job.job_id);
    placeJobInSlot(job.job_id, dest.date, dest.team, slot);
    settlePlacedDay(dest.date, dest.team, job.job_id, slot);
  }
  const next = getJob(job.job_id) || job;
  showRescheduleWeek(next.date, next.job_id);
  paint();
  openBooking(next);
}

function closeGhostPopup() {
  const pop = $('ghostPop');
  if (pop) pop.hidden = true;
}

function closeKeepPopup() {
  const pop = $('keepPop');
  if (pop) pop.hidden = true;
}

function ensureGhostPopup() {
  let pop = $('ghostPop');
  if (pop) return pop;
  pop = document.createElement('div');
  pop.id = 'ghostPop';
  pop.className = 'reschedule-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = `<div class="reschedule-pop-card">
      <p id="ghostPopText"></p>
      <div class="reschedule-pop-actions">
        <button type="button" class="ghost-btn" id="ghostPopCancel">Cancel</button>
        <button type="button" class="primary-btn" id="ghostPopConfirm">Confirm</button>
      </div>
    </div>`;
  document.body.appendChild(pop);
  pop.addEventListener('click', (e) => {
    if (e.target !== pop) return;
    e.preventDefault();
    ghostDest = null;
    closeGhostPopup();
  });
  pop.querySelector('#ghostPopCancel').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ghostDest = null;
    closeGhostPopup();
  });
  pop.querySelector('#ghostPopConfirm').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    finishGhostPlace();
  });
  return pop;
}

function ensureKeepPopup() {
  let pop = $('keepPop');
  if (pop) return pop;
  pop = document.createElement('div');
  pop.id = 'keepPop';
  pop.className = 'reschedule-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = `<div class="reschedule-pop-card">
      <p id="keepPopText"></p>
      <div class="reschedule-pop-actions">
        <button type="button" class="ghost-btn" id="keepPopCancel">Cancel</button>
        <button type="button" class="primary-btn" id="keepPopConfirm">Confirm</button>
      </div>
    </div>`;
  document.body.appendChild(pop);
  pop.addEventListener('click', (e) => {
    if (e.target !== pop) return;
    e.preventDefault();
    keepTargetId = null;
    closeKeepPopup();
  });
  pop.querySelector('#keepPopCancel').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    keepTargetId = null;
    closeKeepPopup();
  });
  pop.querySelector('#keepPopConfirm').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    finishKeep();
  });
  return pop;
}

function openGhostConfirm(target) {
  if (!ghostMode || !target) return;
  ghostDest = target;
  const pop = ensureGhostPopup();
  const text = pop.querySelector('#ghostPopText');
  const client = ghostMode.client || '—';
  const date = rescheduleDateLabel(target.date);
  const team = target.team;
  const time = shortTime({ time: ghostMode.time });
  if (text) text.textContent = `Hold ${client} on ${date} with ${team}? Time stays ${time}.`;
  pop.hidden = false;
}

function sourceGhostCard(id) {
  let list = [];
  try {
    list = document.querySelectorAll(`#boardMount [data-job="${CSS.escape(id)}"]`);
  } catch (err) {
    list = document.querySelectorAll(`#boardMount [data-job="${id}"]`);
  }
  for (const el of list) {
    if (!el.closest('#ghostSticky')) return el;
  }
  return null;
}

function syncGhostSticky(mount) {
  const existing = $('ghostSticky');
  if (!mount) {
    if (existing) existing.remove();
    return;
  }
  const job = ghostMode ? getJob(ghostMode.jobId) : null;
  if (!job) {
    if (existing) existing.remove();
    return;
  }
  const sticky = existing || document.createElement('div');
  sticky.id = 'ghostSticky';
  sticky.className = 'ghost-sticky week-cell';
  sticky.setAttribute('aria-hidden', 'true');
  sticky.innerHTML = boardCardHtml(job, hasTimeConflict(job, allJobs()), true);
  const button = sticky.querySelector('button');
  if (button) button.tabIndex = -1;
  mount.appendChild(sticky);
}

function syncGhostChrome() {
  const view = $('viewBoard');
  const mount = $('boardMount');
  const on = !!ghostMode;
  if (view) view.classList.toggle('is-ghost-place', on);
  if (mount) mount.classList.toggle('is-ghost-place', on);
  let banner = $('ghostBanner');
  if (!on) {
    if (banner) banner.remove();
    const sticky = $('ghostSticky');
    if (sticky) sticky.remove();
    document.querySelectorAll('#boardMount .is-ghost-place').forEach((el) => el.classList.remove('is-ghost-place'));
    return;
  }
  if (!banner && view && mount) {
    banner = document.createElement('div');
    banner.id = 'ghostBanner';
    banner.className = 'ghost-banner';
    banner.innerHTML = '<p>Ghost hold — click a cell to place this appointment. Time stays the same.</p><button type="button" id="ghostExit">Exit</button>';
    view.insertBefore(banner, mount);
    const exitBtn = banner.querySelector('#ghostExit');
    if (exitBtn) {
      exitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        leaveGhost();
      });
    }
  }
  syncGhostSticky(mount);
  document.querySelectorAll('#boardMount .is-ghost-place').forEach((el) => el.classList.remove('is-ghost-place'));
  const card = sourceGhostCard(ghostMode.jobId);
  if (!card) return;
  card.classList.add('is-ghost-place');
  const cell = card.closest('[data-date][data-team]');
  if (cell) cell.classList.add('is-ghost-place');
}

function leaveGhost() {
  ghostMode = null;
  ghostDest = null;
  closeGhostPopup();
  syncGhostChrome();
}

function startGhost(jobId) {
  const job = getJob(jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  if (rescheduleMode) leaveReschedule(false);
  ghostDest = null;
  closeGhostPopup();
  ghostMode = {
    jobId: job.job_id,
    date: job.date,
    team: job.team_lead,
    time: job.time || '',
    client: clientCardName(job.client_name),
  };
  showRescheduleWeek(job.date, job.job_id);
  paint();
}

function finishGhostPlace() {
  const snap = ghostMode;
  const dest = ghostDest;
  if (!snap || !dest) return;
  closeGhostPopup();
  ghostDest = null;
  const result = createGhostJob(snap.jobId, dest);
  if (!result || !result.job) {
    if (result && result.error === 'That day is closed') toast('That day is closed');
    else if (result && result.error === 'missing') leaveGhost();
    else toast('Could not save');
    return;
  }
  ghostMode = null;
  syncGhostChrome();
  const job = result.job;
  showRescheduleWeek(job.date, job.job_id);
  paint();
  openBooking(job);
}

function openKeepConfirm(jobId) {
  const job = getJob(jobId);
  const other = job ? linkedGhostPartner(job, allJobs()) : null;
  if (!job || !other) return;
  keepTargetId = job.job_id;
  const pop = ensureKeepPopup();
  const text = pop.querySelector('#keepPopText');
  const name = clientCardName(other.client_name);
  const day = other.date ? formatDay(other.date) : '';
  const clock = shortTime(other);
  const when = [day, clock && clock !== '—' ? clock : ''].filter(Boolean).join(' ') || '—';
  const team = other.team_lead ? ' with ' + other.team_lead : '';
  if (text) text.textContent = `Keep this one? ${name} on ${when}${team} will be deleted.`;
  pop.hidden = false;
}

function finishKeep() {
  const id = keepTargetId;
  closeKeepPopup();
  if (!id) return;
  const result = keepLinkedJob(id);
  keepTargetId = null;
  if (!result || result.error || !result.kept) return;
  const form = getBookingForm();
  const root = $('bookingRoot');
  const open = root && root.classList.contains('open');
  if (open && form && form.job_id === result.removedId) {
    abandonPlacement();
    closeBooking();
  }
  else if (open && form && form.job_id === id) {
    const next = getJob(id);
    if (next) openBooking(next);
  }
  if (ghostMode && (ghostMode.jobId === id || ghostMode.jobId === result.removedId)) leaveGhost();
  if (rescheduleMode && (rescheduleMode.jobId === id || rescheduleMode.jobId === result.removedId)) leaveReschedule(false);
  paint();
}

function closeCardMenu() {
  const menu = $('cardMenu');
  if (menu) menu.remove();
  document.removeEventListener('click', onCardMenuOutside, true);
  document.removeEventListener('contextmenu', onCardMenuOutside, true);
  document.removeEventListener('scroll', closeCardMenu, true);
}

function onCardMenuOutside(e) {
  const menu = $('cardMenu');
  if (!menu) {
    document.removeEventListener('click', onCardMenuOutside, true);
    document.removeEventListener('contextmenu', onCardMenuOutside, true);
    return;
  }
  const node = e.target && e.target.closest ? e.target : null;
  if (node && node.closest('#cardMenu')) return;
  closeCardMenu();
}

function placeCardMenu(menu, x, y) {
  const margin = 4;
  const gap = 16;
  menu.style.top = '0px';
  menu.style.left = '0px';
  const box = menu.getBoundingClientRect();
  const width = box.width;
  const height = box.height;
  const maxLeft = Math.max(margin, window.innerWidth - width - margin);
  const maxTop = Math.max(margin, window.innerHeight - height - margin);
  let left = x + gap;
  if (left + width > window.innerWidth - margin) left = x - width - gap;
  left = Math.min(Math.max(left, margin), maxLeft);
  let top = Math.min(Math.max(y, margin), maxTop);
  const covers = (l, t) => x >= l && x <= l + width && y >= t && y <= t + height;
  if (covers(left, top)) {
    const below = y + gap;
    const above = y - height - gap;
    if (below + height <= window.innerHeight - margin) top = below;
    else if (above >= margin) top = above;
  }
  menu.style.top = `${Math.round(top)}px`;
  menu.style.left = `${Math.round(left)}px`;
}

function toggleJobTentative(jobId) {
  const job = getJob(jobId);
  if (!job || isCrewNote(job) || isCompanyDay(job)) return;
  updateJob(jobId, { status: job.status === 'tentative' ? 'confirmed' : 'tentative' });
}

function showSwapLine(text) {
  const host = $('viewBoard');
  if (!host) return;
  let line = $('swapDayNote');
  if (!line) {
    line = document.createElement('p');
    line.id = 'swapDayNote';
    host.insertBefore(line, host.firstChild);
  }
  line.textContent = text;
  line.style.margin = '0 0 8px';
  line.style.padding = '0';
  line.style.fontSize = '13px';
  line.style.fontWeight = '600';
  line.style.color = '#111827';
  line.style.opacity = '1';
  line.style.transition = 'opacity 0.4s ease';
  clearTimeout(showSwapLine._fade);
  clearTimeout(showSwapLine._gone);
  showSwapLine._fade = setTimeout(() => {
    if (line) line.style.opacity = '0';
  }, 3000);
  showSwapLine._gone = setTimeout(() => {
    if (line && line.parentNode) line.remove();
  }, 3400);
}

function openCardMenu(job, x, y, kind) {
  closeCardMenu();
  const marked = jobNeedsReschedule(job);
  const menu = document.createElement('div');
  menu.id = 'cardMenu';
  menu.className = 'card-menu';
  menu.setAttribute('role', 'menu');
  menu.dataset.swapDate = job && job.date ? job.date : '';
  menu.dataset.swapTeam = job && job.team_lead ? job.team_lead : '';
  menu.innerHTML = kind === 'day'
    ? dayMenuHtml(job && job.team_lead, knownBoardOrder())
    : cardMenuHtml(job, allJobs());
  document.body.appendChild(menu);
  placeCardMenu(menu, x, y);
  menu.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  setTimeout(() => {
    if ($('cardMenu')) {
      document.addEventListener('click', onCardMenuOutside, true);
      document.addEventListener('contextmenu', onCardMenuOutside, true);
      document.addEventListener('scroll', closeCardMenu, true);
    }
  }, 0);
  menu.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-card-act]') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const act = btn.getAttribute('data-card-act');
    const id = job.job_id;
    if (act === 'swap-day') {
      const list = menu.querySelector('.card-menu-swap');
      if (list) list.hidden = !list.hidden;
      btn.setAttribute('aria-expanded', list && !list.hidden ? 'true' : 'false');
      placeCardMenu(menu, x, y);
      return;
    }
    if (act === 'swap-team') {
      const date = menu.dataset.swapDate;
      const from = menu.dataset.swapTeam;
      const to = btn.getAttribute('data-team');
      closeCardMenu();
      const result = swapTeamDay(date, from, to);
      const form = getBookingForm();
      const root = $('bookingRoot');
      if (result && !result.error && form && form.job_id && root && root.classList.contains('open')) {
        const next = getJob(form.job_id);
        if (next && next.date === date) openBooking(next);
      }
      paint();
      if (result && !result.error) showSwapLine('Swapped ' + from + ' and ' + to + ' on ' + formatDay(date));
      return;
    }
    if (!id) {
      closeCardMenu();
      return;
    }
    closeCardMenu();
    if (act === 'move') {
      abandonPlacement();
      closeBooking();
      startReschedule(id);
      return;
    }
    if (act === 'mark') {
      if (marked) clearJobNeedsReschedule(id);
      else markJobNeedsReschedule(id);
      return;
    }
    if (act === 'tentative') {
      toggleJobTentative(id);
      return;
    }
    if (act === 'ghost') {
      abandonPlacement();
      closeBooking();
      startGhost(id);
      return;
    }
    if (act === 'keep') {
      openKeepConfirm(id);
      return;
    }
    if (act === 'flag') {
      toggleJobTimeFlag(id, btn.getAttribute('data-flag'));
      return;
    }
    if (act === 'cancel') {
      const current = getJob(id);
      if (!current) return;
      if (rescheduleMode && rescheduleMode.jobId === current.job_id) leaveReschedule(false);
      if (ghostMode && ghostMode.jobId === current.job_id) leaveGhost();
      const form = getBookingForm();
      if (form && form.job_id === current.job_id) {
        abandonPlacement();
        closeBooking();
      }
      cancelJobForArchive(current);
      paint();
      if ($('settingsRoot') && !$('settingsRoot').hidden) paintCancelledArchive();
      toast(`Cancelled ${current.client_name}`);
    }
  });
}

function dayMenuTarget(e) {
  const node = e.target && e.target.closest ? e.target : null;
  if (!node || node.closest('#boardMount .job-card[data-job]')) return null;
  const head = node.closest('#boardMount .day-col-team');
  if (head) {
    const col = head.closest('.day-col');
    const cell = col && col.querySelector('.roster-cell[data-date][data-team]');
    if (!cell) return null;
    return { date: cell.dataset.date, team: cell.dataset.team };
  }
  const cell = node.closest('#boardMount .roster-cell[data-date][data-team]');
  if (!cell) return null;
  return { date: cell.dataset.date, team: cell.dataset.team };
}

function onBoardContextMenu(e) {
  const card = e.target && e.target.closest ? e.target.closest('#boardMount .job-card[data-job]') : null;
  if (!card) {
    const day = dayMenuTarget(e);
    if (day && day.date && day.team) {
      e.preventDefault();
      e.stopPropagation();
      openCardMenu({ date: day.date, team_lead: day.team, status: 'confirmed' }, e.clientX, e.clientY, 'day');
      return;
    }
    closeCardMenu();
    return;
  }
  const job = getJob(card.dataset.job);
  if (!job || isCrewNote(job) || isCompanyDay(job)) {
    closeCardMenu();
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  openCardMenu(job, e.clientX, e.clientY);
}

function bindBoardClicks() {
  $('boardMount').addEventListener('contextmenu', onBoardContextMenu);
  $('boardMount').addEventListener('click', (e) => {
    if (consumeClickSuppress()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (rescheduleMode) {
      e.preventDefault();
      e.stopPropagation();
      const target = rescheduleTarget(e);
      if (target) openRescheduleConfirm(target);
      return;
    }
    if (ghostMode) {
      e.preventDefault();
      e.stopPropagation();
      const target = rescheduleTarget(e);
      if (target) openGhostConfirm(target);
      return;
    }
    const markVan = e.target.closest('[data-mark-van]');
    if (markVan) {
      e.preventDefault();
      e.stopPropagation();
      const on = markVan.getAttribute('aria-pressed') !== 'true';
      setTeamDayHighlight(markVan.dataset.markVan, markVan.dataset.markVanTeam, on);
      paint();
      return;
    }
    const dayFull = e.target.closest('[data-day-full]');
    if (dayFull) {
      e.preventDefault();
      e.stopPropagation();
      const on = dayFull.getAttribute('aria-pressed') !== 'true';
      if (!on && !isOfficeEmail(signedInEmail)) {
        toast('Only office can open a closed day');
        return;
      }
      const saved = boardScrollState();
      setTeamDayFull(dayFull.dataset.dayFull, dayFull.dataset.dayFullTeam, on);
      paint();
      restoreBoardScroll(saved);
      return;
    }
    const addSlot = e.target.closest('[data-add-slot]');
    if (addSlot) {
      e.preventDefault();
      e.stopPropagation();
      if (addSlot.disabled) return;
      const n = Number(addSlot.dataset.addSlotCount);
      const count = Number.isFinite(n) && n >= 1 ? Math.floor(n) : 5;
      if (count >= 24) return;
      setTeamDaySlots(addSlot.dataset.addSlot, addSlot.dataset.addSlotTeam, count + 1);
      paint();
      return;
    }
    const removeSlot = e.target.closest('[data-remove-slot]');
    if (removeSlot) {
      e.preventDefault();
      e.stopPropagation();
      if (removeSlot.disabled) return;
      const n = Number(removeSlot.dataset.removeSlotCount);
      const floor = Number(removeSlot.dataset.removeSlotFloor);
      const count = Number.isFinite(n) && n >= 1 ? Math.floor(n) : 5;
      const min = Number.isFinite(floor) && floor >= 1 ? Math.floor(floor) : 1;
      if (count <= min) return;
      setTeamDaySlots(removeSlot.dataset.removeSlot, removeSlot.dataset.removeSlotTeam, count - 1);
      paint();
      return;
    }
    const emptySlot = e.target.closest('[data-empty-slot]');
    if (emptySlot) {
      e.preventDefault();
      e.stopPropagation();
      if (emptySlot.classList.contains('is-locked')) return;
      const date = emptySlot.dataset.bookDate;
      const team = emptySlot.dataset.bookTeam;
      if (date && team && isTeamDayFull(allJobs(), date, team)) return;
      const slot = Number(emptySlot.dataset.slot);
      if (date && team) {
        pendingPlace = Number.isFinite(slot) ? slot : null;
        openBooking({ date, team_lead: team, stack_order: Number.isFinite(slot) ? slot : undefined });
      }
      return;
    }
    if (e.target.closest('[data-lunch-bar], [data-day-mark-bar]')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const lunchEdit = e.target.closest('[data-edit-lunch]');
    if (lunchEdit) {
      e.preventDefault();
      e.stopPropagation();
      startLunchEdit(lunchEdit);
      return;
    }
    const van = e.target.closest('[data-edit-van]');
    if (van) {
      e.preventDefault();
      e.stopPropagation();
      startVanEdit(van);
      return;
    }
    const chip = e.target.closest('[data-job]');
    if (chip) {
      abandonPlacement();
      const job = getJob(chip.dataset.job);
      if (job) openBooking(job);
      return;
    }
    const dayHead = e.target.closest('[data-day-mark]');
    if (dayHead) {
      e.preventDefault();
      e.stopPropagation();
      openDayMarkMenu(dayHead);
      return;
    }
    if (e.target.closest('.cell-status') && !e.target.closest('[data-day-full]')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const add = e.target.closest('[data-book-date][data-book-team]');
    if (!add || add.dataset.slot == null || add.dataset.slot === '') return;
    const date = add.dataset.bookDate;
    const team = add.dataset.bookTeam;
    if (!date || !team) return;
    if (isTeamDayFull(allJobs(), date, team)) return;
    const slot = Number(add.dataset.slot);
    if (!Number.isFinite(slot)) return;
    pendingPlace = slot;
    openBooking({
      date,
      team_lead: team,
      stack_order: slot,
    });
  });
}

let pendingPlace = null;
let dragJobId = '';
let dragKind = '';
let dragLunchFrom = null;
let dropHint = null;
let clearCaptureTimer = 0;

function hideWeekDropSlots() {
  document.querySelectorAll('#boardMount [data-week-drop-stack]').forEach((el) => el.remove());
}

function showWeekDropSlots() {
  hideWeekDropSlots();
  document.querySelectorAll('#boardMount .week-cell:not(.is-full)').forEach((cell) => {
    const chips = cell.querySelector('.job-chips');
    if (!chips) return;
    const html = weekDragSlotsHtml(allJobs(), cell.dataset.date, cell.dataset.team);
    if (!html) return;
    const wrap = document.createElement('div');
    wrap.setAttribute('data-week-drop-stack', '1');
    wrap.innerHTML = html;
    chips.appendChild(wrap);
  });
}

function clearDropTargets() {
  hideWeekDropSlots();
  document.querySelectorAll('#boardMount .drop-ok, #boardMount .is-dragging, #boardMount .drop-before, #boardMount .drop-after').forEach((el) => {
    el.classList.remove('drop-ok', 'is-dragging', 'drop-before', 'drop-after');
  });
  dropHint = null;
}

function highlightDropTarget(el) {
  document.querySelectorAll('#boardMount .drop-ok').forEach((node) => {
    if (node !== el) node.classList.remove('drop-ok');
  });
  if (el) el.classList.add('drop-ok');
}

function pointerDropEl(e) {
  const empty = e.target.closest('[data-empty-slot]');
  if (empty && !empty.classList.contains('is-locked')) return empty;
  if (dragKind === 'lunch') return e.target.closest('[data-job]');
  return null;
}

function slotFromPoint(e) {
  const emptyOver = e.target && e.target.closest ? e.target.closest('[data-empty-slot]') : null;
  if (!emptyOver || emptyOver.classList.contains('is-locked')) return null;
  const n = Number(emptyOver.dataset.slot);
  return Number.isFinite(n) ? n : null;
}

function laidSlotsFor(date, team) {
  const jobs = jobsForTeamDay(allJobs(), date, team);
  return layoutSlots(jobs, daySlotsOf(findCrewNote(allJobs(), date, team)));
}

function lunchTimeFromJob(job) {
  return normalizeLunch(job && job.time) || formatTime24(job && job.time) || '13:00';
}

function lunchTimeForEmptySlot(date, team, slot) {
  const laid = laidSlotsFor(date, team);
  let prev = null;
  const max = Number.isFinite(slot) ? slot : laid.length;
  for (let i = 0; i < max; i += 1) {
    if (laid[i]) prev = laid[i];
  }
  if (!prev) return '13:00';
  return lunchTimeFromJob(prev);
}

function placeLunch(date, team, time, slot) {
  const source = dragLunchFrom;
  setTeamDayLunch(date, team, time, slot);
  if (source && (source.date !== date || source.team !== team)) {
    setTeamDayLunch(source.date, source.team, '');
  }
  toast(`Lunch ${time}`);
}

function bindBoardDrag() {
  const mount = $('boardMount');
  const blank = $('blankAppt');
  if (blank) {
    blank.addEventListener('dragstart', (e) => {
      if (rescheduleMode || ghostMode) {
        e.preventDefault();
        return;
      }
      dragKind = 'job';
      dragJobId = beginDrag('new-appointment');
      dragLunchFrom = null;
      blank.classList.add('is-dragging');
      e.dataTransfer.setData('text/plain', 'new-appointment');
      e.dataTransfer.effectAllowed = 'copy';
      showWeekDropSlots();
    });
    blank.addEventListener('dragend', () => {
      armClickSuppress(300);
      blank.classList.remove('is-dragging');
      clearDropTargets();
      scheduleClearCapture();
    });
  }
  mount.addEventListener('dragstart', (e) => {
    if (rescheduleMode || ghostMode) {
      e.preventDefault();
      return;
    }
    const lunch = e.target.closest('[data-lunch-card]');
    if (lunch) {
      const cell = lunch.closest('[data-date][data-team]');
      dragKind = 'lunch';
      dragJobId = beginDrag('lunch');
      dragLunchFrom = cell ? { date: cell.dataset.date, team: cell.dataset.team } : null;
      lunch.classList.add('is-dragging');
      e.dataTransfer.setData('text/plain', 'lunch');
      e.dataTransfer.effectAllowed = 'move';
      showWeekDropSlots();
      return;
    }
    if (e.target.closest('[data-job]')) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
  });
  mount.addEventListener('dragend', () => {
    armClickSuppress(300);
    clearDropTargets();
    scheduleClearCapture();
  });
  mount.addEventListener('dragover', (e) => {
    if (rescheduleMode || ghostMode) return;
    const cell = e.target.closest('[data-date][data-team]');
    if (!cell || !dragJobId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragJobId === 'new-appointment' ? 'copy' : 'move';
    const over = pointerDropEl(e);
    highlightDropTarget(over);
    if (dragKind === 'lunch') {
      const emptyOver = e.target.closest('[data-empty-slot]');
      const jobOver = e.target.closest('[data-job]');
      const emptySlot = emptyOver ? Number(emptyOver.dataset.slot) : NaN;
      dropHint = {
        kind: 'lunch',
        jobId: jobOver ? jobOver.dataset.job : '',
        slot: Number.isFinite(emptySlot) ? emptySlot : null,
      };
      return;
    }
    const job = dragJobId === 'new-appointment' ? null : getJob(dragJobId);
    const sameStack = job && job.date === cell.dataset.date && job.team_lead === cell.dataset.team;
    dropHint = { slot: slotFromPoint(e, cell.dataset.date, cell.dataset.team, sameStack ? dragJobId : null) };
  });
  mount.addEventListener('drop', (e) => {
    if (rescheduleMode || ghostMode) {
      e.preventDefault();
      return;
    }
    const cell = e.target.closest('[data-date][data-team]');
    const id = resolveDropId(e.dataTransfer && e.dataTransfer.getData('text/plain'), capturedDragId() || dragJobId);
    const kind = dragKind || (id === 'lunch' ? 'lunch' : 'job');
    const hint = dropHint;
    armClickSuppress(300);
    clearDropTargets();
    $('blankAppt')?.classList.remove('is-dragging');
    e.preventDefault();
    e.stopPropagation();
    if (!cell || !id) {
      dragLunchFrom = null;
      finishDropCapture();
      return;
    }
    const date = cell.dataset.date;
    const team = cell.dataset.team;
    if (!date || !team) {
      dragLunchFrom = null;
      finishDropCapture();
      return;
    }
    if (kind === 'lunch' || id === 'lunch') {
      const overJob = hint && hint.jobId ? getJob(hint.jobId) : getJob(e.target.closest('[data-job]')?.dataset.job);
      if (overJob) {
        placeLunch(date, team, lunchTimeFromJob(overJob), null);
      } else {
        const slot = hint && Number.isFinite(hint.slot)
          ? hint.slot
          : Number(e.target.closest('[data-empty-slot]')?.dataset.slot);
        const time = lunchTimeForEmptySlot(date, team, slot);
        placeLunch(date, team, time, Number.isFinite(slot) ? slot : null);
      }
      dragLunchFrom = null;
      finishDropCapture();
      return;
    }
    dragLunchFrom = null;
    const existing = id === 'new-appointment' ? null : getJob(id);
    if (!canPlaceJobOnTeamDay(allJobs(), date, team, existing)) {
      finishDropCapture();
      return;
    }
    const hinted = hint && Number.isFinite(hint.slot) ? hint.slot : null;
    const slot = hinted != null
      ? hinted
      : slotFromPoint(e);
    if (!Number.isFinite(slot)) {
      finishDropCapture();
      return;
    }
    const result = applyJobDrop(id, {
      date,
      team,
      slot,
      placeJobInSlot,
      openBooking,
      getJob,
      toast(msg) { toast(msg); },
    });
    if (result === 'open') pendingPlace = slot;
    if (result === 'move') {
      settlePlacedDay(date, team, id, slot);
      state.monday = mondayOf(date);
      syncCurrentWeekTab();
      state.day = date;
      state.focusJobId = id;
      const moved = getJob(id);
      if (moved && hasTimeConflict(moved, allJobs())) {
        toast(`Moved — time conflict at ${shortTime(moved)}`);
      } else if (moved) {
        toast(`Moved to ${moved.team_lead} · ${formatDay(moved.date)}`);
      } else {
        toast('Moved');
      }
    }
    finishDropCapture();
  });
}

function bindBoardPointer() {
  const mount = $('boardMount');
  if (!mount) return;
  let ptrEl = null;
  let startX = 0;
  let startY = 0;
  let dragging = false;

  function underPoint(e) {
    if (typeof document.elementFromPoint !== 'function') return e.target;
    return document.elementFromPoint(e.clientX, e.clientY) || e.target;
  }

  function resetPtr() {
    ptrEl = null;
    dragging = false;
    startX = 0;
    startY = 0;
  }

  mount.addEventListener('pointerdown', (e) => {
    if (rescheduleMode || ghostMode) return;
    if (e.button != null && e.button !== 0) return;
    if (e.target.closest('[data-lunch-card], [data-lunch-bar], [data-day-mark-bar]')) return;
    const chip = e.target.closest('[data-job]');
    if (!chip || !chip.dataset.job) return;
    beginDrag(chip.dataset.job);
    dragKind = 'job';
    dragJobId = chip.dataset.job;
    dragLunchFrom = null;
    ptrEl = chip;
    startX = e.clientX;
    startY = e.clientY;
    dragging = false;
    if (typeof chip.setPointerCapture === 'function') chip.setPointerCapture(e.pointerId);
  });

  mount.addEventListener('pointermove', (e) => {
    const id = capturedDragId();
    if (!id || jobDropKind(id) !== 'job') return;
    if (!dragging) {
      if (!pointerMoved(e.clientX - startX, e.clientY - startY)) return;
      dragging = true;
      if (ptrEl) ptrEl.classList.add('is-dragging');
      showWeekDropSlots();
    }
    e.preventDefault();
    const under = underPoint(e);
    const cell = under && under.closest && under.closest('[data-date][data-team]');
    if (!cell) {
      highlightDropTarget(null);
      return;
    }
    const fake = { target: under };
    highlightDropTarget(pointerDropEl(fake));
    const job = getJob(id);
    const sameStack = job && job.date === cell.dataset.date && job.team_lead === cell.dataset.team;
    dropHint = { slot: slotFromPoint(fake, cell.dataset.date, cell.dataset.team, sameStack ? id : null) };
  });

  function finishPointer(e) {
    const id = capturedDragId();
    if (!id || jobDropKind(id) !== 'job') {
      resetPtr();
      return;
    }
    const moved = dragging;
    const under = underPoint(e);
    const cell = under && under.closest && under.closest('[data-date][data-team]');
    const overJob = under && under.closest && under.closest('[data-job]');
    const date = cell && cell.dataset.date;
    const team = cell && cell.dataset.team;
    const fake = { target: under || e.target };
    const job = getJob(id);
    const sameStack = job && date && team && job.date === date && job.team_lead === team;
    const slot = date && team
      ? (dropHint && Number.isFinite(dropHint.slot)
        ? dropHint.slot
        : slotFromPoint(fake, date, team, sameStack ? id : null))
      : undefined;
    if (ptrEl) ptrEl.classList.remove('is-dragging');
    clearDropTargets();
    if (moved && date && team) {
      const existing = getJob(id);
      if (!canPlaceJobOnTeamDay(allJobs(), date, team, existing)) {
        armClickSuppress(300);
        finishDropCapture();
        resetPtr();
        return;
      }
    }
    const result = pointerJobUp({
      moved,
      capturedId: id,
      overJobId: overJob && overJob.dataset.job,
      overDate: date,
      overTeam: team,
      slot,
      placeJobInSlot,
      openBooking,
      getJob,
    });
    if (result === 'open-new') pendingPlace = Number.isFinite(slot) ? slot : pendingPlace;
    if (result === 'open-job') abandonPlacement();
    if (result === 'move') {
      settlePlacedDay(date, team, id, slot);
      state.monday = mondayOf(date);
      syncCurrentWeekTab();
      state.day = date;
      state.focusJobId = id;
      const movedJob = getJob(id);
      if (movedJob && hasTimeConflict(movedJob, allJobs())) {
        toast(`Moved — time conflict at ${shortTime(movedJob)}`);
      } else if (movedJob) {
        toast(`Moved to ${movedJob.team_lead} · ${formatDay(movedJob.date)}`);
      } else {
        toast('Moved');
      }
    }
    if (result === 'move' || result === 'open-job') armClickSuppress(300);
    finishDropCapture();
    resetPtr();
  }

  mount.addEventListener('pointerup', finishPointer);
  mount.addEventListener('pointercancel', () => {
    if (ptrEl) ptrEl.classList.remove('is-dragging');
    clearDropTargets();
    finishDropCapture();
    resetPtr();
  });
}

function scheduleClearCapture() {
  if (clearCaptureTimer) clearTimeout(clearCaptureTimer);
  clearCaptureTimer = setTimeout(() => {
    dragJobId = '';
    dragKind = '';
    dragLunchFrom = null;
    clearCapturedDrag();
    clearCaptureTimer = 0;
  }, 400);
}

function finishDropCapture() {
  if (clearCaptureTimer) {
    clearTimeout(clearCaptureTimer);
    clearCaptureTimer = 0;
  }
  dragJobId = '';
  dragKind = '';
  clearCapturedDrag();
}

function closeFilterMenus(except) {
  document.querySelectorAll('.filter-dd').forEach((dd) => {
    if (dd === except) return;
    const btn = dd.querySelector('.filter-dd-btn');
    const menu = dd.querySelector('.filter-dd-menu');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (menu) menu.hidden = true;
  });
}



function closeUserMenu() {
  const menu = $('userMenu');
  const btn = $('userMenuBtn');
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function closeSettingsPanel() {
  const root = $('settingsRoot');
  if (root) {
    root.hidden = true;
    root.setAttribute('aria-hidden', 'true');
  }
}

function paintSeptemberLoad() {
  const block = $('septemberLoadBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail) && !septemberLoadDone();
  block.hidden = !show;
  const applyBtn = $('applySeptemberBtn');
  const planEl = $('septemberLoadPlan');
  if (!show || !septemberPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) septemberPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planSeptemberLines(septemberPending.plan).join('\n');
  }
  if (applyBtn) applyBtn.hidden = false;
}

function paintOctDecLoad() {
  const block = $('octDecLoadBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail);
  block.hidden = !show;
  const applyBtn = $('applyOctDecBtn');
  const planEl = $('octDecLoadPlan');
  if (!show || !octDecPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) octDecPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planOctDecLines(octDecPending.plan).join('\n');
  }
  if (applyBtn) applyBtn.hidden = false;
}

function paintCheckSeptember() {
  const block = $('checkSeptemberBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail);
  block.hidden = !show;
  const applyBtn = $('fixSeptemberBtn');
  const planEl = $('checkSeptemberPlan');
  if (!show || !checkSeptemberPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) checkSeptemberPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planCheckSeptemberLines(checkSeptemberPending).join('\n');
  }
  if (applyBtn) applyBtn.hidden = !(checkSeptemberPending.mismatchCount > 0);
}

function paintCleanTimes() {
  const block = $('cleanTimesBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail) && !timesCleanedDone();
  block.hidden = !show;
  const applyBtn = $('applyCleanTimesBtn');
  const planEl = $('cleanTimesPlan');
  if (!show || !cleanTimesPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) cleanTimesPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planCleanTimesLines(cleanTimesPending).join('\n');
  }
  if (applyBtn) applyBtn.hidden = false;
}

function paintCleanPhones() {
  const block = $('cleanPhonesBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail) && !phonesCleanedDone();
  block.hidden = !show;
  const applyBtn = $('applyCleanPhonesBtn');
  const planEl = $('cleanPhonesPlan');
  if (!show || !cleanPhonesPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) cleanPhonesPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planCleanPhonesLines(cleanPhonesPending).join('\n');
  }
  if (applyBtn) applyBtn.hidden = false;
}

function paintCleanAcs() {
  const block = $('cleanAcsBlock');
  if (!block) return;
  const show = isOwnerUser(signedInEmail) && !acsCleanedDone();
  block.hidden = !show;
  const applyBtn = $('applyCleanAcsBtn');
  const planEl = $('cleanAcsPlan');
  if (!show || !cleanAcsPending) {
    if (applyBtn) applyBtn.hidden = true;
    if (planEl) {
      planEl.hidden = true;
      planEl.textContent = '';
    }
    if (!show) cleanAcsPending = null;
    return;
  }
  if (planEl) {
    planEl.hidden = false;
    planEl.textContent = planCleanAcsLines(cleanAcsPending).join('\n');
  }
  if (applyBtn) applyBtn.hidden = false;
}

function paintTeamLeads() {
  const list = $('teamLeadsList');
  if (!list) return;
  const hidden = new Set(hiddenLeadNames().map((name) => name.toLowerCase()));
  list.innerHTML = knownLeadNames().map((name) => {
    const isHidden = hidden.has(name.toLowerCase());
    const label = isHidden ? 'Show' : 'Hide';
    return `<div class="team-leads-row${isHidden ? ' is-hidden' : ''}">`
      + `<span class="team-leads-name">${escAttr(name)}</span>`
      + `<button type="button" class="ghost-btn" data-lead-hide="${escAttr(name)}">${label}</button>`
      + `</div>`;
  }).join('');
}

function paintSettingsPanel() {
  const list = $('teamOrderList');
  if (list) {
    const order = teamOrder();
    list.innerHTML = order.map((name, i) => (
      `<div class="team-order-row">`
      + `<span class="team-order-name">${name}</span>`
      + `<button type="button" class="ghost-btn" data-move="-1" data-team="${name}"${i === 0 ? ' disabled' : ''} aria-label="Move ${name} up">Up</button>`
      + `<button type="button" class="ghost-btn" data-move="1" data-team="${name}"${i === order.length - 1 ? ' disabled' : ''} aria-label="Move ${name} down">Down</button>`
      + `</div>`
    )).join('');
  }
  paintTeamLeads();
  paintSeptemberLoad();
  paintOctDecLoad();
  paintCheckSeptember();
  paintCleanTimes();
  paintCleanPhones();
  paintCleanAcs();
  paintFractionalBuiltIns();
  paintCancelledArchive();
}

function paintFractionalBuiltIns() {
  const block = $('fractionalBuiltInBlock');
  if (!block) return;
  block.hidden = !isOwnerUser(signedInEmail);
}

function listFractionalBuiltIns() {
  if (!isOwnerUser(signedInEmail)) {
    toast('Only Jeff can list fractional built-ins');
    return;
  }
  const lines = [];
  for (const job of allJobs()) {
    const counts = parseAcs(job && job.acs);
    if (Number.isInteger(counts.B)) continue;
    lines.push([job.job_id, job.date, job.team_lead, job.client_name, job.acs]
      .map((v) => (v == null ? '' : String(v)))
      .join(' · '));
  }
  const el = $('fractionalBuiltInList');
  if (!el) return;
  el.hidden = false;
  el.textContent = lines.length ? lines.join('\n') : 'None';
}

const CANCELLED_ARCHIVE_KEY = 'be-ops-jobs';
let sessionCancelled = [];
let restoredCancelledIds = new Set();
let cancelledArchiveSeq = 0;

function cancelledFromStored(list) {
  return (Array.isArray(list) ? list : []).filter((job) => (
    job && job.job_id && isCancelledJob(job) && !isCrewNote(job) && !isCompanyDay(job)
  )).sort((a, b) => (
    String(b.date || '').localeCompare(String(a.date || ''))
    || String(a.client_name || '').localeCompare(String(b.client_name || ''))
  ));
}

function rememberCancelled(job) {
  if (!job || !job.job_id) return;
  const id = String(job.job_id);
  restoredCancelledIds.delete(id);
  sessionCancelled = sessionCancelled.filter((row) => String(row.job_id) !== id);
  sessionCancelled.push({ ...job, cancelled: true, deleted: true });
}

function forgetCancelled(id) {
  const key = String(id || '');
  sessionCancelled = sessionCancelled.filter((row) => String(row.job_id) !== key);
  restoredCancelledIds.add(key);
}

function readLocalCancelled() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CANCELLED_ARCHIVE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    const jobs = Array.isArray(data) ? data : (data && data.jobs) || [];
    return cancelledFromStored(jobs);
  } catch (err) {
    return [];
  }
}

function mergeCancelled(rows) {
  const map = new Map();
  sessionCancelled.forEach((job) => map.set(String(job.job_id), job));
  (rows || []).forEach((job) => map.set(String(job.job_id), job));
  return cancelledFromStored([...map.values()]).filter((job) => !restoredCancelledIds.has(String(job.job_id)));
}

async function loadCancelledArchive() {
  if (usingFirestore() && typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      const snap = await firebase.firestore().collection(JOBS_COLLECTION).where('cancelled', '==', true).get();
      const rows = snap.docs.map((doc) => {
        const data = doc.data() || {};
        return { ...data, job_id: data.job_id || doc.id };
      });
      return mergeCancelled(rows);
    } catch (err) {
      console.error(err);
    }
  }
  return mergeCancelled(readLocalCancelled());
}

export function cancelledArchiveHtml(rows) {
  const list = cancelledFromStored(rows).filter((job) => !restoredCancelledIds.has(String(job.job_id)));
  if (!list.length) return '<p class="september-load-plan">No cancelled jobs</p>';
  return list.map((job) => {
    const name = String(job.client_name || '').trim() || 'Job';
    const date = String(job.date || '');
    const team = String(job.team_lead || '');
    return `<div class="team-order-row" data-open-cancelled="${escAttr(job.job_id)}" style="cursor:pointer;grid-template-columns:minmax(0,1fr)">`
      + `<span class="team-order-name">${escAttr(name)} · ${escAttr(date)} · ${escAttr(team)}</span>`
      + `</div>`;
  }).join('');
}

function cancelledInfoLine(label, value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  return `<div class="kv"><dt>${escAttr(label)}</dt><dd>${escAttr(text)}</dd></div>`;
}

export function cancelledJobInfoHtml(job) {
  const name = String(job && job.client_name || '').trim() || 'Job';
  const typeId = jobTypeOf(job);
  const type = JOB_TYPES.find((item) => item.id === typeId);
  const district = DISTRICTS[job && job.district];
  const districtText = district ? `${district.short} · ${district.label}` : (job && job.district || '');
  const amount = job && job.amount != null && job.amount !== '' ? ('$' + Math.round(Number(job.amount)).toLocaleString('en-HK')) : '';
  return `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">`
    + `<button type="button" class="ghost-btn" data-archive-back="1">Back</button>`
    + `<button type="button" class="primary-btn" data-restore-job="${escAttr(job && job.job_id)}">Restore</button>`
    + `</div>`
    + `<h2 style="margin:12px 0 8px;font-size:20px">${escAttr(name)}</h2>`
    + cancelledInfoLine('Date', job && job.date)
    + cancelledInfoLine('Time', job && job.time)
    + cancelledInfoLine('Team', job && job.team_lead)
    + cancelledInfoLine('Phone', job && (job.mobile || job.phone))
    + cancelledInfoLine('Address', job && job.address)
    + cancelledInfoLine('District', districtText)
    + cancelledInfoLine('ACs', job && job.acs)
    + cancelledInfoLine('Type', type ? type.label : '')
    + cancelledInfoLine('Amount', amount === '$NaN' ? '' : amount)
    + cancelledInfoLine('Payment', job && job.payment)
    + cancelledInfoLine('Invoice', job && job.invoice)
    + cancelledInfoLine('Notes', notePlainText(job && job.notes))
    + cancelledInfoLine('Notes 2', notePlainText(job && job.notes_long));
}

export function restorePopupHtml(job) {
  const date = String(job && job.date || '');
  const team = String(job && job.team_lead || '');
  const name = String(job && job.client_name || '').trim() || 'Job';
  return `<div class="modal-bg" data-close-modal="1"></div>`
    + `<div class="modal" role="dialog" aria-label="Job restored">`
    + `<div class="modal-head"><h2 style="margin:0;font-size:20px">Restored</h2>`
    + `<button class="icon-btn" data-close-modal="1" type="button" aria-label="Close">✕</button></div>`
    + `<div class="modal-body"><p>${escAttr(name)} is back on ${escAttr(date)} with ${escAttr(team)}.</p>`
    + `<button class="primary-btn" data-close-modal="1" type="button">OK</button></div>`
    + `</div>`;
}

function showRestorePopup(job) {
  let el = document.getElementById('restorePopup');
  if (!el) {
    el = document.createElement('div');
    el.id = 'restorePopup';
    el.className = 'modal-root';
    el.style.zIndex = '100';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const hit = e.target && e.target.closest ? e.target.closest('[data-close-modal]') : null;
      if (!hit) return;
      el.classList.remove('open');
      el.innerHTML = '';
    });
  }
  el.classList.add('open');
  el.innerHTML = restorePopupHtml(job);
}

export function cancelJobForArchive(job) {
  if (!job || !job.job_id) return null;
  const marked = updateJob(job.job_id, { cancelled: true }) || { ...job, cancelled: true };
  const archived = { ...marked, cancelled: true, deleted: true, date: marked.date || job.date, team_lead: marked.team_lead || job.team_lead };
  rememberCancelled(archived);
  removeJob(job.job_id);
  return archived;
}

export function restoreCancelledJob(job) {
  if (!job || !job.job_id) return null;
  const date = job.date;
  const team = job.team_lead;
  forgetCancelled(job.job_id);
  const next = writeJob({ ...job, cancelled: false, deleted: false, date, team_lead: team }, 'saved');
  return next || { ...job, cancelled: false, deleted: false, date, team_lead: team };
}

function showUpdateReady(description) {
  if ($('updateReady')) return;
  const root = $('appRoot');
  if (!root) return;
  const bar = document.createElement('div');
  bar.id = 'updateReady';
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'display:flex;align-items:center;gap:12px;flex:0 0 auto;padding:6px 12px;background:#f8fafc;color:#334155;border-bottom:1px solid #d9e2ec;font-size:13px;line-height:1.35;';
  const text = document.createElement('p');
  text.style.cssText = 'margin:0;flex:1;min-width:0;';
  const label = document.createElement('strong');
  label.textContent = 'Update ready';
  label.style.cssText = 'font-weight:700;color:#0f172a;margin-right:6px;';
  text.appendChild(label);
  text.appendChild(document.createTextNode(description ? ' ' + String(description) : ''));
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost-btn';
  btn.id = 'updateRefresh';
  btn.textContent = 'Refresh';
  btn.addEventListener('click', () => { acceptUpdate(); });
  bar.appendChild(text);
  bar.appendChild(btn);
  root.insertBefore(bar, root.firstChild);
}

function runningAppCache() {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch (err) {
    return '';
  }
}

function runningCssCache() {
  try {
    const link = document.querySelector('link[rel="stylesheet"][href*="app.css"]');
    const href = link ? (link.getAttribute('href') || '') : '';
    const match = href.match(/app\.css\?v=(\d+)/);
    return match ? match[1] : '';
  } catch (err) {
    return '';
  }
}

let pendingDescription = '';
let liveConfirming = false;
let liveRetryTimer = 0;

function rememberUpdateNote(description) {
  if (description) pendingDescription = String(description);
}

function retryLiveConfirm() {
  if (liveRetryTimer || $('updateReady')) return;
  liveRetryTimer = setTimeout(() => {
    liveRetryTimer = 0;
    maybeShowLiveUpdate();
  }, 3000);
}

// A waiting worker is not proof the new app is published. Show the bar only after that check.
async function maybeShowLiveUpdate() {
  if ($('updateReady') || liveConfirming) return;
  liveConfirming = true;
  try {
    const indexRes = await fetch(new URL('../index.html', import.meta.url), { cache: 'no-store' });
    if (!indexRes.ok) return;
    const html = await indexRes.text();
    const jsMatch = String(html).match(/js\/app\.js\?v=(\d+)/);
    const cssMatch = String(html).match(/css\/app\.css\?v=(\d+)/);
    const liveJs = jsMatch ? Number(jsMatch[1]) : 0;
    const liveCss = cssMatch ? Number(cssMatch[1]) : 0;
    const runningJs = Number(runningAppCache());
    const runningCss = Number(runningCssCache());
    const jsNewer = runningJs > 0 && liveJs > runningJs;
    const cssNewer = runningCss > 0 && liveCss > runningCss;
    if (!jsNewer && !cssNewer) return;
    if (jsNewer) {
      const asset = await fetch(new URL('../js/app.js?v=' + liveJs, import.meta.url), { cache: 'no-store' });
      if (!asset.ok) {
        retryLiveConfirm();
        return;
      }
    }
    if (cssNewer) {
      const asset = await fetch(new URL('../css/app.css?v=' + liveCss, import.meta.url), { cache: 'no-store' });
      if (!asset.ok) {
        retryLiveConfirm();
        return;
      }
    }
    if ($('updateReady')) return;
    let description = pendingDescription;
    try {
      const noteRes = await fetch(new URL('../version.json', import.meta.url), { cache: 'no-store' });
      const data = await noteRes.json();
      const newest = data && Array.isArray(data.changes) ? data.changes[0] : null;
      if (newest && newest.description) description = String(newest.description);
    } catch (err) {}
    if ($('updateReady')) return;
    showUpdateReady(description);
  } catch (err) {
  } finally {
    liveConfirming = false;
  }
}

const armedWorkers = new WeakSet();
let reloadOnController = false;

function acceptUpdate() {
  const reload = () => { window.location.reload(); };
  if (!navigator.serviceWorker || !navigator.serviceWorker.getRegistration) {
    reload();
    return;
  }
  navigator.serviceWorker.getRegistration().then((reg) => {
    if (reg && reg.waiting) {
      reloadOnController = true;
      reg.waiting.postMessage({ type: 'skip-waiting' });
      return;
    }
    reload();
  }).catch(reload);
}

function watchWaitingWorker(reg) {
  const arm = (worker) => {
    if (!worker || armedWorkers.has(worker)) return;
    armedWorkers.add(worker);
    const onState = () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) maybeShowLiveUpdate();
    };
    if (worker.state === 'installed') onState();
    worker.addEventListener('statechange', onState);
  };
  const sync = () => {
    arm(reg.installing);
    arm(reg.waiting);
  };
  reg.addEventListener('updatefound', sync);
  sync();
  return sync;
}

function bindUpdateReady() {
  if (!('serviceWorker' in navigator)) return;
  if (document.documentElement.dataset.updateReady) return;
  document.documentElement.dataset.updateReady = '1';
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadOnController) return;
    reloadOnController = false;
    window.location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event && event.data;
    if (!data || data.type !== 'update-ready') return;
    rememberUpdateNote(data.description);
    maybeShowLiveUpdate();
  });
  const swUrl = new URL('../sw.js', import.meta.url);
  navigator.serviceWorker.register(swUrl, { updateViaCache: 'none' }).then((reg) => {
    const sync = watchWaitingWorker(reg);
    const look = () => {
      maybeShowLiveUpdate();
      reg.update().then(sync).catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') look();
    });
    look();
    setInterval(look, 60000);
  }).catch(() => {});
}

const WHATS_NEW_MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function whatsNewWhen(row) {
  const raw = String(row && row.date || '').trim();
  const named = raw.match(/^(\d{1,2})\s+([A-Za-z]{3})/);
  if (named) {
    const month = WHATS_NEW_MONTHS[named[2].toLowerCase()];
    if (month) return { day: Number(named[1]), month, year: 0 };
  }
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { day: Number(iso[3]), month: Number(iso[2]), year: Number(iso[1]) };
  return null;
}

function whatsNewGroups(changes, nowYear) {
  let year = Number(nowYear) || 2026;
  let prevMonth = 0;
  const groups = [];
  const byLabel = new Map();
  (Array.isArray(changes) ? changes : []).forEach((row) => {
    const when = whatsNewWhen(row);
    let y = year;
    let month = 0;
    let day = 0;
    if (when && when.year) {
      y = when.year;
      month = when.month;
      day = when.day;
      year = y;
      prevMonth = month;
    } else if (when) {
      if (prevMonth && when.month > prevMonth) year -= 1;
      y = year;
      month = when.month;
      day = when.day;
      prevMonth = month;
    }
    const label = when
      ? String(day).padStart(2, '0') + '.' + String(month).padStart(2, '0') + '.' + String(y % 100).padStart(2, '0')
      : String(row && row.date || '');
    let group = byLabel.get(label);
    if (!group) {
      group = { label, notes: [] };
      byLabel.set(label, group);
      groups.push(group);
    }
    group.notes.push({
      time: formatTime24(row && row.time),
      text: String(row && row.description || ''),
    });
  });
  groups.forEach((group) => {
    group.notes.forEach((note, index) => { note.index = index; });
    group.notes.sort((a, b) => {
      if (a.time !== b.time) {
        if (!a.time) return 1;
        if (!b.time) return -1;
        return a.time < b.time ? 1 : -1;
      }
      return a.index - b.index;
    });
  });
  return groups;
}

function whatsNewListHtml(changes, nowYear) {
  return whatsNewGroups(changes, nowYear).map((group) => {
    const notes = group.notes.map((note) => (
      '<p class="whats-new-note" style="margin:0;padding:0 0 0 1em;font-size:13px;line-height:1.35;color:#334155">'
      + (note.time ? esc(note.time) + ' ' : '')
      + esc(note.text)
      + '</p>'
    )).join('');
    return '<div class="whats-new-day">'
      + '<button type="button" data-whats-day aria-expanded="false" style="display:block;width:100%;margin:8px 0 0;padding:0;border:0;background:transparent;text-align:left;font:inherit;font-size:13px;font-weight:700;line-height:1.35;color:#0f172a;cursor:pointer">'
      + esc(group.label)
      + '</button>'
      + '<div class="whats-new-notes" hidden>' + notes + '</div>'
      + '</div>';
  }).join('');
}

function ensureWhatsNew() {
  if ($('whatsNewBtn')) return;
  const card = document.querySelector('#settingsRoot .settings-card');
  const head = card && card.querySelector('.settings-head');
  if (!card || !head) return;
  const block = document.createElement('section');
  block.className = 'settings-block';
  block.id = 'whatsNewBlock';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost-btn';
  btn.id = 'whatsNewBtn';
  btn.textContent = "What's new";
  const list = document.createElement('div');
  list.id = 'whatsNewList';
  list.hidden = true;
  block.appendChild(btn);
  block.appendChild(list);
  head.insertAdjacentElement('afterend', block);
  list.addEventListener('click', (e) => {
    const day = e.target && e.target.closest ? e.target.closest('[data-whats-day]') : null;
    if (!day) return;
    e.preventDefault();
    const notes = day.nextElementSibling;
    if (!notes) return;
    notes.hidden = !notes.hidden;
    day.setAttribute('aria-expanded', notes.hidden ? 'false' : 'true');
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    openWhatsNew();
  });
}

async function openWhatsNew() {
  const list = $('whatsNewList');
  if (!list) return;
  let changes = [];
  try {
    const res = await fetch(new URL('../version.json', import.meta.url), { cache: 'no-store' });
    const data = await res.json();
    changes = data && Array.isArray(data.changes) ? data.changes : [];
  } catch (err) {
    changes = [];
  }
  list.hidden = false;
  if (!changes.length) {
    list.textContent = 'None';
    return;
  }
  const today = String(hongKongToday() || '');
  const nowYear = Number(today.slice(0, 4)) || 2026;
  list.innerHTML = whatsNewListHtml(changes, nowYear);
}

function ensureCancelledArchiveButton() {
  if ($('cancelledArchiveBtn')) return;
  const card = document.querySelector('#settingsRoot .settings-card');
  if (!card) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost-btn';
  btn.id = 'cancelledArchiveBtn';
  btn.textContent = 'Cancelled jobs';
  btn.style.display = 'block';
  btn.style.marginTop = '16px';
  const board = $('boardPrefsBlock');
  if (board && board.parentNode === card) card.insertBefore(btn, board.nextSibling);
  else card.appendChild(btn);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    openCancelledArchive();
  });
}

function pickedCancelledJob(id) {
  const list = $('cancelledArchiveList');
  return ((list && list._rows) || []).find((row) => String(row.job_id) === id)
    || sessionCancelled.find((row) => String(row.job_id) === id)
    || readLocalCancelled().find((row) => String(row.job_id) === id);
}

function ensureCancelledArchiveModal() {
  let el = document.getElementById('cancelledArchive');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'cancelledArchive';
  el.className = 'modal-root';
  el.style.zIndex = '90';
  el.innerHTML = '<div class="modal-bg" data-close-archive="1"></div>'
    + '<div class="modal" role="dialog" aria-label="Cancelled jobs">'
    + '<div class="modal-head"><h2 style="margin:0;font-size:20px">Cancelled jobs</h2>'
    + '<button class="icon-btn" data-close-archive="1" type="button" aria-label="Close">✕</button></div>'
    + '<div class="modal-body">'
    + '<div id="cancelledArchiveList" class="team-order-list" style="max-height:240px;overflow:auto"></div>'
    + '<div id="cancelledJobInfo" hidden style="max-height:360px;overflow:auto"></div>'
    + '</div></div>';
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const openBtn = e.target && e.target.closest ? e.target.closest('[data-open-cancelled]') : null;
    if (openBtn) {
      e.preventDefault();
      const picked = pickedCancelledJob(String(openBtn.dataset.openCancelled || ''));
      if (!picked) return;
      showCancelledJob(picked);
      return;
    }
    const backBtn = e.target && e.target.closest ? e.target.closest('[data-archive-back]') : null;
    if (backBtn) {
      e.preventDefault();
      showCancelledList();
      return;
    }
    const restoreBtn = e.target && e.target.closest ? e.target.closest('[data-restore-job]') : null;
    if (restoreBtn) {
      e.preventDefault();
      const picked = pickedCancelledJob(String(restoreBtn.dataset.restoreJob || ''));
      if (!picked) return;
      const back = restoreCancelledJob(picked);
      showCancelledList();
      paint();
      paintCancelledArchive();
      if (back) showRestorePopup(back);
      return;
    }
    const close = e.target && e.target.closest ? e.target.closest('[data-close-archive]') : null;
    if (!close) return;
    el.classList.remove('open');
    showCancelledList();
  });
  return el;
}

function showCancelledList() {
  const list = $('cancelledArchiveList');
  const info = $('cancelledJobInfo');
  if (info) {
    info.hidden = true;
    info.style.display = 'none';
    info.innerHTML = '';
  }
  if (list) {
    list.hidden = false;
    list.style.display = '';
  }
}

function showCancelledJob(job) {
  const list = $('cancelledArchiveList');
  const info = $('cancelledJobInfo');
  if (!info || !job) return;
  if (list) {
    list.hidden = true;
    list.style.display = 'none';
  }
  info.hidden = false;
  info.style.display = 'block';
  info.innerHTML = cancelledJobInfoHtml(job);
}

function openCancelledArchive() {
  const el = ensureCancelledArchiveModal();
  el.classList.add('open');
  showCancelledList();
  paintCancelledArchive();
}

function paintCancelledRows(list, rows) {
  if (!list) return;
  list._rows = rows;
  list.innerHTML = cancelledArchiveHtml(rows);
}

function paintCancelledArchive() {
  ensureCancelledArchiveButton();
  const root = document.getElementById('cancelledArchive');
  if (!root || !root.classList.contains('open')) return;
  const list = $('cancelledArchiveList');
  if (!list) return;
  const seq = ++cancelledArchiveSeq;
  const apply = (rows) => {
    if (seq !== cancelledArchiveSeq) return;
    paintCancelledRows($('cancelledArchiveList'), rows);
  };
  if (usingFirestore() && typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    list.innerHTML = '<p class="september-load-plan">Loading…</p>';
    loadCancelledArchive().then(apply).catch((err) => {
      console.error(err);
      apply(mergeCancelled(readLocalCancelled()));
    });
    return;
  }
  apply(mergeCancelled(readLocalCancelled()));
}

function bindDrawerCancel() {
  if (document.documentElement && document.documentElement.dataset && document.documentElement.dataset.cancelArchive) return;
  if (document.documentElement && document.documentElement.dataset) document.documentElement.dataset.cancelArchive = '1';
  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest ? e.target : (e.target && e.target.parentElement);
    const btn = el && el.closest ? el.closest('#deleteBooking') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const form = getBookingForm();
    if (!form || !form.job_id) return;
    if (!confirm('Remove this job from the roster?')) return;
    const name = form.client_name;
    cancelJobForArchive(form);
    abandonPlacement();
    closeBooking();
    paint();
    if ($('settingsRoot') && !$('settingsRoot').hidden) paintCancelledArchive();
    toast(`Cancelled ${name || 'job'}`);
  }, true);
}

function openSettingsPanel() {
  closeFilterMenus();
  closeCalPopup();
  closeUserMenu();
  paintSettingsPanel();
  const root = $('settingsRoot');
  if (root) {
    root.hidden = false;
    root.setAttribute('aria-hidden', 'false');
  }
}

function toggleUserMenu() {
  const menu = $('userMenu');
  const btn = $('userMenuBtn');
  if (!menu || !btn) return;
  const open = menu.hidden;
  closeFilterMenus();
  closeCalPopup();
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function filterButtonLabel(singular, plural, selected, total, emptyMeansAll) {
  const n = selected.length;
  const allOn = emptyMeansAll ? n === 0 : n === total;
  return allOn ? `All ${plural}` : `${singular} · ${n}`;
}

function paintTeamFilterMenu() {
  const menu = $('teamFilterMenu');
  if (!menu) return;
  const order = knownBoardOrder();
  const key = order.join('|');
  if (menu.dataset.order === key) return;
  menu.dataset.order = key;
  menu.innerHTML = order.map((t) => `<label><input type="checkbox" value="${t}"> ${t}</label>`).join('');
}

function syncFilterUi() {
  paintTeamFilterMenu();
  const teamBtn = $('teamFilterBtn');
  if (teamBtn) {
    const vis = visibleBoardTeams();
    const total = knownBoardOrder().length;
    teamBtn.textContent = filterButtonLabel('Team', 'teams', vis, total, false);
    teamBtn.classList.toggle('is-subset', vis.length !== total);
  }
  const distBtn = $('districtFilterBtn');
  if (distBtn) {
    distBtn.textContent = filterButtonLabel('Area', 'areas', state.districts, Object.keys(DISTRICTS).length, true);
    distBtn.classList.toggle('is-subset', state.districts.length > 0);
  }
  const typeBtn = $('typeFilterBtn');
  if (typeBtn) {
    typeBtn.textContent = filterButtonLabel('Type', 'types', state.types, JOB_TYPES.length, true);
    typeBtn.classList.toggle('is-subset', state.types.length > 0);
  }
  document.querySelectorAll('#teamFilterMenu input[type="checkbox"]').forEach((el) => {
    el.checked = state.teams.includes(el.value);
  });
  document.querySelectorAll('#districtFilterMenu input[type="checkbox"]').forEach((el) => {
    el.checked = state.districts.includes(el.value);
  });
  document.querySelectorAll('#typeFilterMenu input[type="checkbox"]').forEach((el) => {
    el.checked = state.types.includes(el.value);
  });
}

function bindFilterDropdown(btnId, menuId, html) {
  const btn = $(btnId);
  const menu = $(menuId);
  if (!btn || !menu) return null;
  menu.innerHTML = html;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = btn.getAttribute('aria-expanded') === 'true';
    closeFilterMenus();
    if (!open) {
      btn.setAttribute('aria-expanded', 'true');
      menu.hidden = false;
    }
  });
  menu.addEventListener('click', (e) => e.stopPropagation());
  return menu;
}

function bindFilters() {
  const teamMenu = bindFilterDropdown(
    'teamFilterBtn',
    'teamFilterMenu',
    teamOrder().map((t) => `<label><input type="checkbox" value="${t}" checked> ${t}</label>`).join(''),
  );
  if (teamMenu) {
    teamMenu.dataset.order = teamOrder().join('|');
    teamMenu.addEventListener('change', (e) => {
      const input = e.target.closest('input[type="checkbox"]');
      if (!input) return;
      const t = input.value;
      if (input.checked) {
        teamFilterOff.delete(t.toLowerCase());
        if (!state.teams.includes(t)) state.teams = [...state.teams, t];
      } else {
        if (visibleBoardTeams().length <= 1) {
          input.checked = true;
          return;
        }
        teamFilterOff.add(t.toLowerCase());
        state.teams = state.teams.filter((x) => x !== t);
      }
      paint();
    });
  }

  const distMenu = bindFilterDropdown(
    'districtFilterBtn',
    'districtFilterMenu',
    Object.keys(DISTRICTS).map((d) => `<label><input type="checkbox" value="${d}"> ${d}</label>`).join(''),
  );
  if (distMenu) {
    distMenu.addEventListener('change', (e) => {
      const input = e.target.closest('input[type="checkbox"]');
      if (!input) return;
      const d = input.value;
      state.districts = input.checked
        ? (state.districts.includes(d) ? state.districts : [...state.districts, d])
        : state.districts.filter((x) => x !== d);
      paint();
    });
  }

  const typeMenu = bindFilterDropdown(
    'typeFilterBtn',
    'typeFilterMenu',
    JOB_TYPES.map((t) => `<label><input type="checkbox" value="${t.id}"> ${t.label}</label>`).join(''),
  );
  if (typeMenu) {
    typeMenu.addEventListener('change', (e) => {
      const input = e.target.closest('input[type="checkbox"]');
      if (!input) return;
      const t = input.value;
      state.types = input.checked
        ? (state.types.includes(t) ? state.types : [...state.types, t])
        : state.types.filter((x) => x !== t);
      paint();
    });
  }

  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('.filter-dd')) closeFilterMenus();
    if (!e.target.closest('#dateControl')) closeCalPopup();
    if (!e.target.closest('.auth-slot')) closeUserMenu();
    if (!e.target.closest('#dayMarkMenu') && !e.target.closest('[data-day-mark]')) closeDayMarkMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeFilterMenus();
    closeCalPopup();
    closeUserMenu();
    closeSettingsPanel();
    closeDayMarkMenu();
  });
  syncFilterUi();
}

let contactOptionSig = '';

function syncContactFilters() {
  const opts = contactFilterOptions();
  const sig = opts.stream.join('\n') + '\f' + opts.tag.join('\n') + '\f' + opts.language.join('\n');
  if (sig !== contactOptionSig) {
    contactOptionSig = sig;
    fillContactFilterSelect($('contactsStream'), opts.stream, state.contactStream, 'Stream');
    fillContactFilterSelect($('contactsTag'), opts.tag, state.contactTag, 'Tag');
    fillContactFilterSelect($('contactsLanguage'), opts.language, state.contactLanguage, 'Language');
  }
  const allBtn = $('contactsAllBtn');
  if (allBtn) {
    allBtn.classList.toggle('on', state.contactAll);
    allBtn.setAttribute('aria-pressed', state.contactAll ? 'true' : 'false');
  }
  const hasAddr = $('contactsHasAddress');
  if (hasAddr) hasAddr.checked = state.contactHasAddress;
  const sortSel = $('contactsSort');
  if (sortSel && sortSel.value !== state.contactSort) sortSel.value = state.contactSort;
}

function bindChrome() {
  bindDrawerCancel();
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const nav = el.dataset.nav;
      if (nav === 'contacts') {
        addContactsTab();
        $('contactsSearch')?.focus();
        return;
      }
      state.view = nav;
      if (nav === 'jobs') $('globalSearch')?.focus();
      if (nav === 'payments') $('paymentsSearch')?.focus();
      if (nav === 'board') {
        const cur = state.weekTabs.find((t) => t.id === state.weekTabId);
        if (tabIsContacts(cur)) {
          const week = [...state.weekTabs].reverse().find((t) => !tabIsContacts(t));
          if (week) {
            state.weekTabId = week.id;
            state.monday = week.monday;
          }
        }
      }
      paint();
    });
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a.contact-job');
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const job = getJob(a.dataset.job);
    if (job) {
      abandonPlacement();
      openJobWeekTab(job);
    }
  }, true);
  const userMenuBtn = $('userMenuBtn');
  if (userMenuBtn) {
    userMenuBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleUserMenu();
    });
  }
  bindDateControl();
  bindWeekTabs();
  $('newBooking').addEventListener('click', () => {
    abandonPlacement();
    const date = TODAY;
    const boardTeams = visibleBoardTeams();
    openBooking(newBookingPrefill({ date, boardTeams: boardTeams.length ? boardTeams : teamOrder() }));
  });
  const sundayBtn = $('sundayToggle');
  if (sundayBtn) {
    sundayBtn.addEventListener('click', () => {
      state.showSunday = !state.showSunday;
      paint();
    });
  }
  bindSearch();
  $('modalRoot').addEventListener('click', (e) => {
    const edit = e.target.closest('[data-edit-job]');
    if (edit) {
      const job = getJob(edit.dataset.editJob);
      renderJobModal($('modalRoot'), null);
      if (job) {
        abandonPlacement();
        openBooking(job);
      }
      return;
    }
    const cancel = e.target.closest('[data-cancel-job]');
    if (cancel) {
      const job = getJob(cancel.dataset.cancelJob);
      if (job && confirm('Remove this job from the roster?')) {
        cancelJobForArchive(job);
        renderJobModal($('modalRoot'), null);
        paint();
        if ($('settingsRoot') && !$('settingsRoot').hidden) paintCancelledArchive();
        toast(`Cancelled ${job.client_name}`);
      }
      return;
    }
    if (e.target.closest('[data-close-modal]')) renderJobModal($('modalRoot'), null);
  });
  $('jobsMount').addEventListener('click', (e) => {
    const row = e.target.closest('[data-job]');
    if (row) {
      const job = getJob(row.dataset.job);
      if (job) {
        abandonPlacement();
        openBooking(job);
      }
    }
  });
  const paymentsMount = $('paymentsMount');
  if (paymentsMount) {
    paymentsMount.addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-payment-toggle]');
      if (toggle) {
        e.preventDefault();
        togglePaymentList(toggle.getAttribute('data-payment-toggle'));
        paintPayments();
        return;
      }
      const row = e.target.closest('[data-job]');
      if (!row) return;
      const job = getJob(row.dataset.job);
      if (job) {
        abandonPlacement();
        openBooking(job);
      }
    });
  }
  const paymentsSearch = $('paymentsSearch');
  if (paymentsSearch) {
    paymentsSearch.addEventListener('input', (e) => {
      state.payQuery = e.target.value;
      if (state.view === 'payments') paintPayments();
    });
  }
  const contactsMount = $('contactsMount');
  if (contactsMount) {
    contactsMount.addEventListener('toggle', (e) => {
      if (e.target && e.target.classList && e.target.classList.contains('contact-jobs')) {
        state.contactJobsOpen = !!e.target.open;
      }
    }, true);
    contactsMount.addEventListener('click', (e) => {
      if (e.target.closest('a.contact-job')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.target.closest('details.contact-jobs')) {
        e.stopPropagation();
        return;
      }
      const copy = e.target.closest('[data-copy-phone]');
      if (copy) {
        e.preventDefault();
        e.stopPropagation();
        const num = copy.dataset.copyPhone || '';
        if (!num) return;
        const done = () => toast('Copied ' + num);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(num).then(done).catch(() => window.prompt('Copy phone', num));
        } else {
          window.prompt('Copy phone', num);
        }
        return;
      }
      const row = e.target.closest('[data-contact]');
      if (!row) return;
      const id = row.dataset.contact;
      if (!id) return;
      state.contactId = id;
      state.contactJobsOpen = false;
      showContactSelection(contactsMount, {
        id,
        contact: contactRecord(id),
        jobs: contactJobs(id),
        phone: contactRowPhone(id),
      });
    });
  }
  const contactsSearch = $('contactsSearch');
  if (contactsSearch) {
    contactsSearch.addEventListener('input', (e) => {
      state.contactQuery = e.target.value;
      applyContactFilters();
    });
  }
  const allBtn = $('contactsAllBtn');
  if (allBtn) {
    allBtn.addEventListener('click', () => {
      state.contactAll = !state.contactAll;
      applyContactFilters();
    });
  }
  const streamSel = $('contactsStream');
  if (streamSel) {
    streamSel.addEventListener('change', (e) => {
      state.contactStream = e.target.value;
      applyContactFilters();
    });
  }
  const tagSel = $('contactsTag');
  if (tagSel) {
    tagSel.addEventListener('change', (e) => {
      state.contactTag = e.target.value;
      applyContactFilters();
    });
  }
  const langSel = $('contactsLanguage');
  if (langSel) {
    langSel.addEventListener('change', (e) => {
      state.contactLanguage = e.target.value;
      applyContactFilters();
    });
  }
  const hasAddr = $('contactsHasAddress');
  if (hasAddr) {
    hasAddr.addEventListener('change', (e) => {
      state.contactHasAddress = !!e.target.checked;
      applyContactFilters();
    });
  }
  const sortSel = $('contactsSort');
  if (sortSel) {
    sortSel.addEventListener('change', (e) => {
      state.contactSort = e.target.value || 'name';
      applyContactFilters();
    });
  }
  document.addEventListener('click', (e) => {
    const node = e.target && e.target.closest ? e.target : null;
    if (node && node.closest && node.closest('#bookingRoot [data-close]')) abandonPlacement();
  }, true);
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'z') {
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      const result = e.shiftKey ? redo() : undo();
      if (result) toast(historyToast(result));
      return;
    }
    if (e.key === 'Escape') {
      const hits = $('searchHits');
      if (hits && !hits.hidden) {
        hideSearchHits();
        return;
      }
      abandonPlacement();
      closeBooking();
      renderJobModal($('modalRoot'), null);
    }
  });
  window.addEventListener('be:booked', (e) => {
    const job = e.detail;
    if (pendingPlace != null && job && job.job_id) {
      const chosen = Number.isFinite(Number(job.stack_order)) ? Math.floor(Number(job.stack_order)) : pendingPlace;
      settlePlacedDay(job.date, job.team_lead, job.job_id, chosen);
    }
    pendingPlace = null;
    state.monday = mondayOf(job.date);
    syncCurrentWeekTab();
    state.day = job.date;
    state.view = 'board';
    state.focusJobId = job.job_id;
    paint();
    toast(`${job.status === 'tentative' ? 'Tentative' : 'Saved'} ${clientCardName(job.client_name)} · ${job.team_lead} · ${job.date}`);
  });
  window.addEventListener('be:changed', () => paint());
  window.addEventListener('be:toast', (e) => toast(e.detail));
  window.addEventListener('be:reschedule', (e) => {
    const id = e.detail && e.detail.jobId;
    if (id) startReschedule(id);
  });
  window.addEventListener('be:reschedule-choice', (e) => {
    const detail = e.detail || {};
    if (!detail.jobId) return;
    const marked = typeof detail.marked === 'boolean' ? detail.marked : undefined;
    openRescheduleChoice(detail.jobId, marked);
  });
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function isTypingTarget(el) {
  const tag = el && el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el && el.isContentEditable);
}

function historyToast(result) {
  const noun = result.kind === 'move' ? 'move'
    : result.kind === 'edit' ? 'edit'
    : result.type === 'remove' ? 'cancel'
    : 'booking';
  return result.action === 'redo' ? `Redid ${noun}` : `Undid ${noun}`;
}

function bindSearch() {
  const input = $('globalSearch');
  const box = $('searchHits');
  if (!input || !box) return;
  input.addEventListener('input', () => {
    state.query = input.value;
    renderSearchHits(box, allJobs().filter((j) => !isCrewNote(j) && !isCompanyDay(j) && !isCancelledJob(j)), state.query);
    if (state.view === 'jobs') paint();
  });
  input.addEventListener('focus', () => {
    renderSearchHits(box, allJobs().filter((j) => !isCrewNote(j) && !isCompanyDay(j) && !isCancelledJob(j)), input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = box.querySelector('[data-jump-job]');
    if (!first) return;
    e.preventDefault();
    goToJob(getJob(first.dataset.jumpJob));
  });
  box.addEventListener('mousedown', (e) => {
    const btn = e.target.closest('[data-jump-job]');
    if (!btn) return;
    e.preventDefault();
    goToJob(getJob(btn.dataset.jumpJob));
  });
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest('.header-search')) return;
    hideSearchHits();
  });
}

function bindSettingsPanel() {
  const root = $('settingsRoot');
  if (root && !root.dataset.bound) {
    root.dataset.bound = '1';
    root.addEventListener('click', (e) => {
      if (e.target === root) closeSettingsPanel();
    });
    const card = root.querySelector('.settings-card');
    if (card) card.addEventListener('click', (e) => e.stopPropagation());
  }
  const closeBtn = $('settingsClose');
  if (closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = '1';
    closeBtn.addEventListener('click', () => closeSettingsPanel());
  }
  bindSeptemberLoad();
  bindOctDecLoad();
  bindCheckSeptember();
  bindCleanTimes();
  bindCleanPhones();
  bindCleanAcs();
  const fracBtn = $('listFractionalBuiltIns');
  if (fracBtn && !fracBtn.dataset.bound) {
    fracBtn.dataset.bound = '1';
    fracBtn.addEventListener('click', () => listFractionalBuiltIns());
  }
  const list = $('teamOrderList');
  if (list && !list.dataset.bound) {
    list.dataset.bound = '1';
    list.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-move]');
      if (!btn || btn.disabled) return;
      if (!signedInEmail) {
        toast('Sign in to save team order');
        return;
      }
      const name = btn.dataset.team;
      const delta = Number(btn.dataset.move);
      const current = teamOrder();
      const next = moveTeam(current, name, delta);
      if (next.join('\0') === current.join('\0')) return;
      const buttons = list.querySelectorAll('[data-move]');
      buttons.forEach((el) => { el.disabled = true; });
      try {
        await writeTeamOrder(next);
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not save team order');
        paintSettingsPanel();
      }
    });
  }
  const leads = $('teamLeadsList');
  if (leads && !leads.dataset.bound) {
    leads.dataset.bound = '1';
    leads.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-lead-hide]');
      if (!btn || btn.disabled) return;
      if (!signedInEmail) {
        toast('Sign in to hide a lead');
        return;
      }
      const name = btn.dataset.leadHide;
      const hiding = !hiddenLeadNames().some((item) => item.toLowerCase() === name.toLowerCase());
      const next = hiddenLeadNames().filter((item) => item.toLowerCase() !== name.toLowerCase());
      if (hiding) next.push(name);
      leads.querySelectorAll('[data-lead-hide]').forEach((el) => { el.disabled = true; });
      try {
        setHiddenLeads(next);
        syncTeamsForLeads();
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not hide that lead');
        paintSettingsPanel();
      }
    });
  }
  const addForm = $('teamLeadAdd');
  if (addForm && !addForm.dataset.bound) {
    addForm.dataset.bound = '1';
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!signedInEmail) {
        toast('Sign in to add a lead');
        return;
      }
      const input = $('teamLeadName');
      try {
        addLeadName(input ? input.value : '');
        if (input) input.value = '';
        syncTeamsForLeads();
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not add that lead');
      }
    });
  }
  ensureCancelledArchiveButton();
  ensureWhatsNew();
}

function bindSeptemberLoad() {
  const loadBtn = $('loadSeptemberBtn');
  const applyBtn = $('applySeptemberBtn');
  const file = $('septemberGlanceFile');
  if (loadBtn && file && !loadBtn.dataset.bound) {
    loadBtn.dataset.bound = '1';
    loadBtn.addEventListener('click', () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load September');
        return;
      }
      if (septemberLoadDone()) return;
      file.value = '';
      file.click();
    });
    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load September');
        return;
      }
      if (!usingFirestore()) {
        toast('Sign in to load September');
        return;
      }
      loadBtn.disabled = true;
      try {
        const text = await picked.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          septemberPending = null;
          toast('That file is not JSON');
          paintSeptemberLoad();
          return;
        }
        const checked = validateSeptemberGlance(data);
        if (!checked.ok) {
          septemberPending = null;
          toast(checked.error);
          paintSeptemberLoad();
          return;
        }
        const plan = planSeptemberLoad(allJobs(), checked.jobs, checked.crew);
        septemberPending = { jobs: checked.jobs, crew: checked.crew, plan };
        paintSeptemberLoad();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read that file');
      } finally {
        loadBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load September');
        return;
      }
      if (!septemberPending) return;
      applyBtn.disabled = true;
      if (loadBtn) loadBtn.disabled = true;
      try {
        const result = await applySeptemberLoad({
          jobs: septemberPending.jobs,
          crew: septemberPending.crew,
          deleteIds: septemberPending.plan.softDeletes,
        });
        markSeptemberLoadDone();
        septemberPending = null;
        toast(
          'Applied: ' + result.jobUpserts + ' job upserts, '
          + result.crewUpserts + ' crew upserts, '
          + result.softDeleted + ' live September jobs soft-deleted',
        );
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'September load failed');
      } finally {
        applyBtn.disabled = false;
        if (loadBtn) loadBtn.disabled = false;
      }
    });
  }
}

function bindOctDecLoad() {
  const loadBtn = $('loadOctDecBtn');
  const applyBtn = $('applyOctDecBtn');
  const file = $('octDecGlanceFile');
  if (loadBtn && file && !loadBtn.dataset.bound) {
    loadBtn.dataset.bound = '1';
    loadBtn.addEventListener('click', () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load Oct–Dec');
        return;
      }
      file.value = '';
      file.click();
    });
    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load Oct–Dec');
        return;
      }
      if (!usingFirestore()) {
        toast('Sign in to load Oct–Dec');
        return;
      }
      loadBtn.disabled = true;
      try {
        const text = await picked.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          octDecPending = null;
          toast('That file is not JSON');
          paintOctDecLoad();
          return;
        }
        const checked = validateOctDecGlance(data);
        if (!checked.ok) {
          octDecPending = null;
          toast(checked.error);
          paintOctDecLoad();
          return;
        }
        const live = await listJobsForTimeClean();
        const plan = planOctDecLoad(live, checked.jobs, checked.crew);
        octDecPending = { jobs: checked.jobs, crew: checked.crew, plan };
        paintOctDecLoad();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read that file');
      } finally {
        loadBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can load Oct–Dec');
        return;
      }
      if (!octDecPending) return;
      applyBtn.disabled = true;
      if (loadBtn) loadBtn.disabled = true;
      try {
        const result = await applyOctDecLoad({
          jobs: octDecPending.jobs,
          crew: octDecPending.crew,
          deleteIds: octDecPending.plan.softDeletes,
        });
        octDecPending = null;
        toast(
          'Applied: ' + result.jobUpserts + ' job upserts, '
          + result.crewUpserts + ' crew upserts, '
          + result.softDeleted + ' live jobs in that range soft-deleted',
        );
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Oct–Dec load failed');
      } finally {
        applyBtn.disabled = false;
        if (loadBtn) loadBtn.disabled = false;
      }
    });
  }
}

function bindCheckSeptember() {
  const checkBtn = $('checkSeptemberBtn');
  const applyBtn = $('fixSeptemberBtn');
  const file = $('checkSeptemberFile');
  if (checkBtn && file && !checkBtn.dataset.bound) {
    checkBtn.dataset.bound = '1';
    checkBtn.addEventListener('click', () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can check September');
        return;
      }
      file.value = '';
      file.click();
    });
    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can check September');
        return;
      }
      if (!usingFirestore()) {
        toast('Sign in to check September');
        return;
      }
      checkBtn.disabled = true;
      try {
        const text = await picked.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          checkSeptemberPending = null;
          toast('That file is not JSON');
          paintCheckSeptember();
          return;
        }
        const checked = validateSeptemberGlance(data);
        if (!checked.ok) {
          checkSeptemberPending = null;
          toast(checked.error);
          paintCheckSeptember();
          return;
        }
        const live = await listJobsForTimeClean();
        checkSeptemberPending = planCheckSeptember(checked.jobs, live);
        paintCheckSeptember();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read that file');
      } finally {
        checkBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can fix September');
        return;
      }
      if (!checkSeptemberPending || !checkSeptemberPending.mismatchCount) return;
      applyBtn.disabled = true;
      if (checkBtn) checkBtn.disabled = true;
      try {
        const result = await applySeptemberFixes(checkSeptemberPending.mismatches);
        checkSeptemberPending = null;
        toast('Fixed ' + result.written + ' September jobs');
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'September fix failed');
      } finally {
        applyBtn.disabled = false;
        if (checkBtn) checkBtn.disabled = false;
      }
    });
  }
}

function bindCleanTimes() {
  const planBtn = $('planCleanTimesBtn');
  const applyBtn = $('applyCleanTimesBtn');
  if (planBtn && !planBtn.dataset.bound) {
    planBtn.dataset.bound = '1';
    planBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job times');
        return;
      }
      if (timesCleanedDone()) return;
      if (!usingFirestore()) {
        toast('Sign in to clean job times');
        return;
      }
      planBtn.disabled = true;
      try {
        const live = await listJobsForTimeClean();
        const plan = planCleanTimes(live);
        cleanTimesPending = plan;
        paintCleanTimes();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read live jobs');
      } finally {
        planBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job times');
        return;
      }
      if (!cleanTimesPending) return;
      applyBtn.disabled = true;
      if (planBtn) planBtn.disabled = true;
      try {
        const arrows = cleanTimesPending.arrowLogs;
        const result = await applyCleanTimes(cleanTimesPending.updates);
        markTimesCleanedDone();
        cleanTimesPending = null;
        toast(
          'Applied: ' + result.written + ' job times cleaned, '
          + arrows + ' arrows became change-log rows',
        );
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Time clean failed');
      } finally {
        applyBtn.disabled = false;
        if (planBtn) planBtn.disabled = false;
      }
    });
  }
}

function bindCleanPhones() {
  const planBtn = $('planCleanPhonesBtn');
  const applyBtn = $('applyCleanPhonesBtn');
  if (planBtn && !planBtn.dataset.bound) {
    planBtn.dataset.bound = '1';
    planBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job phones');
        return;
      }
      if (phonesCleanedDone()) return;
      if (!usingFirestore()) {
        toast('Sign in to clean job phones');
        return;
      }
      planBtn.disabled = true;
      try {
        const live = await listJobsForTimeClean();
        const contacts = await listContactsForPhoneClean();
        cleanPhonesPending = planCleanPhones(live, contacts);
        paintCleanPhones();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read live jobs');
      } finally {
        planBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job phones');
        return;
      }
      if (!cleanPhonesPending) return;
      applyBtn.disabled = true;
      if (planBtn) planBtn.disabled = true;
      try {
        const result = await applyCleanPhones(cleanPhonesPending.updates);
        const one = cleanPhonesPending.oneMatches;
        markPhonesCleanedDone();
        cleanPhonesPending = null;
        toast(
          'Applied: ' + result.written + ' job phones updated, '
          + one + ' one-contact matches',
        );
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Phone clean failed');
      } finally {
        applyBtn.disabled = false;
        if (planBtn) planBtn.disabled = false;
      }
    });
  }
}

function bindCleanAcs() {
  const planBtn = $('planCleanAcsBtn');
  const applyBtn = $('applyCleanAcsBtn');
  if (planBtn && !planBtn.dataset.bound) {
    planBtn.dataset.bound = '1';
    planBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job ACs');
        return;
      }
      if (acsCleanedDone()) return;
      if (!usingFirestore()) {
        toast('Sign in to clean job ACs');
        return;
      }
      planBtn.disabled = true;
      try {
        const live = await listJobsForTimeClean();
        const plan = planCleanAcs(live);
        cleanAcsPending = plan;
        paintCleanAcs();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Could not read live jobs');
      } finally {
        planBtn.disabled = false;
      }
    });
  }
  if (applyBtn && !applyBtn.dataset.bound) {
    applyBtn.dataset.bound = '1';
    applyBtn.addEventListener('click', async () => {
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can clean job ACs');
        return;
      }
      if (!cleanAcsPending) return;
      applyBtn.disabled = true;
      if (planBtn) planBtn.disabled = true;
      try {
        const arrows = cleanAcsPending.arrowLogs;
        const result = await applyCleanAcs(cleanAcsPending.updates);
        markAcsCleanedDone();
        cleanAcsPending = null;
        toast(
          'Applied: ' + result.written + ' job ACs cleaned, '
          + arrows + ' arrows became change-log rows',
        );
        paint();
        paintSettingsPanel();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'ACS clean failed');
      } finally {
        applyBtn.disabled = false;
        if (planBtn) planBtn.disabled = false;
      }
    });
  }
}

function bindOwnerTools() {
  const settingsBtn = $('openSettings');
  const exportBtn = $('exportRoster');
  const importBtn = $('importHubspotCsv');
  const file = $('importHubspotFile');
  const jeff = isOwnerUser(signedInEmail);
  if (settingsBtn) settingsBtn.hidden = !signedInEmail;
  if (exportBtn) exportBtn.hidden = !jeff;
  if (importBtn) importBtn.hidden = !jeff;

  if (settingsBtn && !settingsBtn.dataset.bound) {
    settingsBtn.dataset.bound = '1';
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeUserMenu();
      if (!signedInEmail) {
        toast('Sign in to open Settings');
        return;
      }
      openSettingsPanel();
    });
  }

  if (exportBtn && !exportBtn.dataset.bound) {
    exportBtn.dataset.bound = '1';
    exportBtn.addEventListener('click', async () => {
      closeUserMenu();
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can export the roster');
        return;
      }
      if (!usingFirestore()) {
        toast('Sign in to export the live roster');
        return;
      }
      exportBtn.disabled = true;
      try {
        const result = await exportMasterRoster();
        toast('Exported ' + result.jobs + ' jobs');
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Export failed');
      } finally {
        exportBtn.disabled = false;
      }
    });
  }

  if (importBtn && file && !importBtn.dataset.bound) {
    importBtn.dataset.bound = '1';
    importBtn.addEventListener('click', () => {
      closeUserMenu();
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can import HubSpot contacts');
        return;
      }
      file.value = '';
      file.click();
    });
    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      if (!isOwnerUser(signedInEmail)) {
        toast('Only Jeff can import HubSpot contacts');
        return;
      }
      importBtn.disabled = true;
      try {
        const result = await importHubspotFile(picked);
        toast('Imported ' + result.count + ' contacts');
        paint();
      } catch (err) {
        console.error(err);
        toast((err && err.message) || 'Import failed');
      } finally {
        importBtn.disabled = false;
      }
    });
  }
}

bindFilters();
bindChrome();
bindSettingsPanel();
bindUpdateReady();
bindBoardClicks();
bindBoardDrag();
bindBoardPointer();
subscribe(onContactJobs);
subscribe(paint);
subscribeContacts(paintContacts);
subscribeSettings(() => {
  paint();
  const root = $('settingsRoot');
  if (root && !root.hidden) paintSettingsPanel();
});
subscribeHiddenLeads(() => {
  syncTeamsForLeads();
  paint();
  const root = $('settingsRoot');
  if (root && !root.hidden) paintSettingsPanel();
});

startScheduleAuth()
  .then(async (user) => {
    signedInEmail = (user && user.email) || '';
    bindOwnerTools();
    await initStore(user);
    await initSettingsStore();
    initHiddenLeads(signedInEmail);
    if (isOwnerUser(signedInEmail)) {
      await readSeptemberLoadDone();
      await readTimesCleanedDone();
      await readPhonesCleanedDone();
      await readAcsCleanedDone();
    }
    pendingJobLink = readJobLink(window.location.search);
    if (pendingJobLink) {
      state.view = 'board';
      state.mode = 'week';
      state.monday = mondayOf(pendingJobLink.date);
      syncCurrentWeekTab();
      state.day = pendingJobLink.date;
      if (isSunday(pendingJobLink.date)) state.showSunday = true;
    }
    paint();
    initContactsStore();
  })
  .catch((err) => {
    console.error(err);
    const el = document.getElementById('boardMount');
    if (el) {
      el.innerHTML = '<p style="padding:24px;color:#b91c1c">Could not start Booking. Sign in with an authorised Google account, then hard-refresh.</p>';
    }
  });
