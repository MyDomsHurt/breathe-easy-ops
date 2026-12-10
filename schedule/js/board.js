import { DISTRICTS, TEAM_META } from './config.js?v=4';
import { SLOT_DEFAULT, SLOT_MAX, SLOT_MIN, conflictingJobIds, daySlotsOf, jobsForTeamDay, slotIndex } from './capacity.js?v=5';
import { allDayMeeting, cellTeamMembers, findCrewNote, holidayNameOnDate, hongKongToday, isTeamDayFull, timedDayMark } from './team-day.js?v=5';
import { acsLabel, esc, formatDay, formatTime24, isWeekend, jobStatus, jobTypeOf, normalizeLunch, noteCardHtml, notePlainText, parseAcs, parseISO, shortTime, startMinutes } from './utils.js?v=4';
import { jobOnSiteMinutes } from './job-duration.js';
import { jobShowsGhostHold } from './booking.js?v=96';

function teamColor(name) {
  return TEAM_META[name]?.color || '#64748b';
}

function calendarDay() {
  return hongKongToday();
}

export function clientCardName(name) {
  const s = String(name == null ? '' : name).trim();
  return s || '—';
}

function hoverTitle(job) {
  return [clientCardName(job && job.client_name), job.time, job.acs, job.address, notePlainText(job && job.notes)]
    .filter((x) => x != null && String(x).trim() && String(x) !== '—')
    .join(' · ');
}

function isHi(value) {
  return value === true || value === 'true';
}

function proposedClock(job) {
  const raw = job && job.time_change != null ? String(job.time_change).trim() : '';
  if (!raw) return '';
  return formatTime24(raw) || raw;
}

const PULSE_MS = 20000;

export function pulseRemaining(job, now = Date.now()) {
  const rows = job && Array.isArray(job.changes) ? job.changes : [];
  const last = rows[rows.length - 1];
  if (!last) return 0;
  if (last.action !== 'created' && last.action !== 'saved' && last.action !== 'tentative' && last.action !== 'moved') return 0;
  const t = Date.parse(last.at);
  if (!Number.isFinite(t)) return 0;
  const remain = t + PULSE_MS - now;
  if (remain <= 0 || remain > PULSE_MS) return 0;
  return remain;
}

const DISTRICT_FALLBACK_BAR = '#D1D5DB';
const DISTRICT_CODES = Object.keys(DISTRICTS).sort((a, b) => b.length - a.length);

function districtKey(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (DISTRICTS[s]) return s;
  const up = s.toUpperCase();
  for (let i = 0; i < DISTRICT_CODES.length; i++) {
    if (DISTRICT_CODES[i].toUpperCase() === up) return DISTRICT_CODES[i];
  }
  return '';
}

function lastParenDistrictCode(text) {
  const up = String(text == null ? '' : text).toUpperCase();
  let bestAt = -1;
  let best = '';
  for (let i = 0; i < DISTRICT_CODES.length; i++) {
    const needle = '(' + DISTRICT_CODES[i].toUpperCase() + ')';
    let from = 0;
    while (from <= up.length) {
      const at = up.indexOf(needle, from);
      if (at < 0) break;
      if (at >= bestAt) {
        bestAt = at;
        best = DISTRICT_CODES[i];
      }
      from = at + 1;
    }
  }
  return best;
}

function districtCodeOf(job) {
  const fromField = districtKey(job && job.district);
  if (fromField) return fromField;
  return lastParenDistrictCode(job && job.address);
}

export function districtBarColor(job) {
  if (jobStatus(job) === 'tentative') return '#ca8a04';
  const code = districtCodeOf(job);
  const meta = code ? DISTRICTS[code] : null;
  return (meta && meta.border) || DISTRICT_FALLBACK_BAR;
}

function formatMobile(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.indexOf('852') === 0 && d.length >= 11) d = d.slice(-8);
  if (d.length > 8) d = d.slice(-8);
  if (d.length === 8) return d.slice(0, 4) + ' ' + d.slice(4);
  return d;
}

function badgeKind(token) {
  if (/WP/i.test(token)) return 'w';
  if (/^\d+(?:\.\d+)?S$/i.test(token)) return 's';
  if (/^\d+(?:\.\d+)?W$/i.test(token)) return 'w';
  if (/B/i.test(token)) return 'b';
  return 'x';
}

function liveAcsBadges(acs, extraCls) {
  const hold = extraCls ? ` ${extraCls}` : '';
  const raw = String(acs || '').trim();
  const label = acsLabel(parseAcs(raw));
  if (!label) return raw ? `<span class="compact-units${hold}">${esc(raw)}</span>` : '';
  const bits = label.split(/\s+/).filter(Boolean).map((tok) => (
    `<span class="live-u live-u-${badgeKind(tok)}">${esc(tok)}</span>`
  ));
  return `<span class="live-units${hold}">${bits.join('')}</span>`;
}

function compactTypeMark(job) {
  const t = jobTypeOf(job);
  if (t === 'return') return { label: 'Return', kind: 'return' };
  if (t === 'inspection') return { label: 'Inspection', kind: 'inspection' };
  if (t === 'other') return { label: 'Other', kind: 'other' };
  return null;
}

function compactPayMark(j) {
  const pay = String(j && j.payment || '').trim();
  if (!pay) return null;
  const lower = pay.toLowerCase();
  if (lower === 'free') return { label: 'Free', kind: 'free' };
  if (lower === 'unpaid') return { label: 'Unpaid', kind: 'unpaid' };
  if (lower === 'deposit') return { label: 'Deposit', kind: 'deposit' };
  if (lower === 'invoice') return { label: 'Invoice', kind: 'invoice' };
  return { label: 'Paid', kind: 'paid' };
}

function shortDistrictCode(district) {
  const fromKey = districtKey(district);
  if (fromKey) return fromKey;
  const raw = String(district == null ? '' : district).trim();
  if (!raw) return '';
  const key = raw.replace(/\s+/g, '').toUpperCase();
  if (key === 'NT' || /^NEW\s*TERRITORIES$/i.test(raw)) return 'N-T';
  if (key === 'NTW') return 'N-TW';
  if (key === 'SK') return 'S-K';
  if (key === 'LT') return 'L-T';
  if (key === 'LM') return 'L-M';
  return '';
}

function weekAddressLine(job) {
  let a = String(job && job.address || '').trim();
  const code = shortDistrictCode(job && job.district);
  if (code && !lastParenDistrictCode(a)) {
    a = a ? (a + ' (' + code + ')') : ('(' + code + ')');
  }
  return a;
}

function timeStripHtml(job) {
  const on = (key) => !!(job && (job[key] === true || job[key] === 'true'));
  const bits = [
    ['earlyStart', 'is-early-start'],
    ['earlyFinish', 'is-early-finish'],
    ['lateStart', 'is-late-start'],
    ['lateFinish', 'is-late-finish'],
  ];
  return '<span class="time-strip" aria-hidden="true">'
    + bits.map(([key, cls]) => '<span class="time-strip-seg' + (on(key) ? ' ' + cls : '') + '"></span>').join('')
    + '</span>';
}

export function boardCardHtml(job, conflict, week, jobs) {
  const hold = jobStatus(job) === 'tentative';
  const left = districtBarColor(job);
  const hi = job && job.highlight || {};
  const acsHold = isHi(hi.acs) ? 'is-hold' : '';
  const unitsBit = liveAcsBadges(job.acs, acsHold);
  const mobile = week ? '' : formatMobile(job.mobile);
  const addr = week ? weekAddressLine(job) : String(job.address || '').trim();
  const notes1 = noteCardHtml(job && job.notes);
  const notes2 = week ? '' : notePlainText(job && job.notes_long).trim();
  const collab = !!(job && (job.collab === true || job.collab === 'true'));
  const ghost = jobShowsGhostHold(job, jobs);
  const needsReschedule = !!(job && (job.needs_reschedule === true || job.needs_reschedule === 'true'));
  const typeMark = compactTypeMark(job);
  const payMark = compactPayMark(job);
  const typeBit = typeMark
    ? `<span class="compact-type is-${typeMark.kind}">${esc(typeMark.label)}</span>`
    : '';
  const payBit = payMark
    ? `<span class="compact-pay is-${payMark.kind}">${esc(payMark.label)}</span>`
    : '';
  const pulse = pulseRemaining(job) ? ' is-pulse' : '';
  const proposed = proposedClock(job);
  const timeCls = [conflict ? 'time-conflict' : '', isHi(hi.time) ? 'is-hold' : '', proposed ? 'is-time-change' : ''].filter(Boolean).join(' ');
  const timeText = proposed ? `${shortTime(job)} → ${proposed}` : shortTime(job);
  const name = clientCardName(job.client_name);
  const nameSpan = `<span class="compact-name${isHi(hi.client) ? ' is-hold' : ''}">${esc(name)}</span>${ghost ? '<span class="ghost-hold">HOLD</span>' : ''}`;
  const pills = `${typeBit}${payBit}`;
  const nameRow = week && pills
    ? `<div class="compact-name-row">${nameSpan}<span class="compact-pills">${pills}</span></div>`
    : nameSpan;
  const metaCol = week
    ? ''
    : `<div class="compact-col compact-col-meta">
        ${typeBit}
        ${payBit}
      </div>`;
  return `<button type="button" class="job-card job-card-detailed${hold ? ' is-tentative' : ''}${ghost ? ' is-ghost' : ''}${collab ? ' is-collab' : ''}${needsReschedule ? ' is-needs-reschedule' : ''}${proposed ? ' has-time-change' : ''}${pulse}" data-job="${esc(job.job_id)}" style="border-left:4px solid ${left};--district-bar:${left}" title="${esc(hoverTitle(job))}">
    <div class="compact-row">
      <div class="compact-col compact-col-time">
        <span class="compact-time${timeCls ? ` ${timeCls}` : ''}">${esc(timeText)}</span>
        ${unitsBit}
      </div>
      <div class="compact-col compact-col-main">
        ${nameRow}
        ${mobile ? `<p class="detailed-phone">${esc(mobile)}</p>` : ''}
        ${addr ? `<p class="compact-addr${isHi(hi.address) ? ' is-hold' : ''}">${esc(addr)}</p>` : ''}
        ${notes1 ? `<p class="compact-notes${isHi(hi.notes) ? ' is-hold' : ''}">${notes1}</p>` : ''}
        ${notes2 ? `<p class="detailed-notes2">${esc(notes2)}</p>` : ''}
      </div>
      ${metaCol}
    </div>
    ${timeStripHtml(job)}
  </button>`;
}

function lunchCardHtml(time, date, team) {
  return `<div class="lunch-card" draggable="true" data-lunch-card="1" data-edit-lunch="${esc(date)}" data-edit-lunch-team="${esc(team)}" data-lunch-value="${esc(time)}" title="Drag to move lunch, or click to set time">
    <span class="lunch-label">Lunch</span>
    <span class="lunch-time">${esc(time)}</span>
  </div>`;
}

function weekLunchBarHtml(time) {
  return `<div class="lunch-card" data-lunch-bar="1">
    <span class="lunch-label">Lunch</span>
    <span class="lunch-time">${esc(time)}</span>
  </div>`;
}

function weekMarkBarHtml(kind, time, name) {
  const clock = time ? `<span class="lunch-time">${esc(time)}</span>` : '';
  return `<div class="lunch-card" data-day-mark-bar="${esc(kind)}">
    <span class="lunch-label">${esc(name)}</span>
    ${clock}
  </div>`;
}

function markClockLabel(mark) {
  const start = normalizeLunch(mark && mark.time);
  if (!start) return '';
  const end = mark.end ? normalizeLunch(mark.end) : '';
  return end ? `${start}–${end}` : start;
}

function timedBarsForNote(lunchTime, note) {
  const bars = [];
  const lunch = normalizeLunch(lunchTime);
  if (lunch) {
    const mins = startMinutes({ time: lunch });
    if (mins != null) bars.push({ mins, key: 'lunch', html: weekLunchBarHtml(lunch) });
  }
  const mark = timedDayMark(note);
  if (mark) {
    const time = normalizeLunch(mark.time);
    const clock = markClockLabel(mark);
    if (time && clock) {
      const mins = startMinutes({ time });
      if (mins != null) bars.push({ mins, key: 'mark', html: weekMarkBarHtml(mark.kind, clock, mark.name) });
    }
  }
  bars.sort((a, b) => a.mins - b.mins || (a.key === 'lunch' ? -1 : 1));
  return bars;
}

function emptySlotHtml(date, team, index, slim, locked) {
  const cls = [slim ? 'empty-slot empty-slot-slim' : 'empty-slot', locked ? 'is-locked' : ''].filter(Boolean).join(' ');
  return `<button type="button" class="${cls}" data-book-date="${esc(date)}" data-book-team="${esc(team)}" data-empty-slot="1" data-slot="${index}" aria-label="Add booking"${locked ? ' disabled' : ''}></button>`;
}

export function weekClockJobs(jobs) {
  return (jobs || []).slice().sort((a, b) => {
    const ta = startMinutes(a);
    const tb = startMinutes(b);
    if (ta == null && tb == null) return String(a.job_id || '').localeCompare(String(b.job_id || ''));
    if (ta == null) return -1;
    if (tb == null) return 1;
    if (ta !== tb) return ta - tb;
    return String(a.job_id || '').localeCompare(String(b.job_id || ''));
  });
}

/** Earliest start first. A stored slot breaks ties when the times match. */
export function visualClockJobs(jobs) {
  return (jobs || []).filter((j) => j && j.job_id).slice().sort((a, b) => {
    const ta = startMinutes(a);
    const tb = startMinutes(b);
    if (ta != null && tb != null && ta !== tb) return ta - tb;
    if (ta != null && tb == null) return -1;
    if (ta == null && tb != null) return 1;
    const sa = slotIndex(a);
    const sb = slotIndex(b);
    if (sa != null && sb != null && sa !== sb) return sa - sb;
    if (sa != null && sb == null) return -1;
    if (sa == null && sb != null) return 1;
    return String(a.job_id || '').localeCompare(String(b.job_id || ''));
  });
}

/** Visual order only. A stored slot stays when it still follows time order. Nothing is written. */
export function assignOpeningSlots(jobs, note) {
  const taken = new Set();
  let highest = -1;
  let cursor = 0;
  const patches = [];
  for (const j of visualClockJobs(jobs)) {
    const storedSlot = slotIndex(j);
    let dest = cursor;
    if (storedSlot != null && storedSlot >= cursor && storedSlot < SLOT_MAX && !taken.has(storedSlot)) {
      dest = storedSlot;
    }
    if (dest >= SLOT_MAX) break;
    taken.add(dest);
    if (storedSlot !== dest) patches.push({ job_id: j.job_id, stack_order: dest });
    if (dest > highest) highest = dest;
    cursor = dest + 1;
  }
  const fit = Math.min(SLOT_MAX, Math.max(1, highest + 1));
  const stored = Number(note && note.day_slots);
  const hasStored = Number.isFinite(stored) && stored >= SLOT_MIN;
  let daySlots = null;
  if (!hasStored) daySlots = Math.min(SLOT_MAX, Math.max(SLOT_DEFAULT, fit));
  else if (Math.floor(stored) < fit) daySlots = fit;
  return { patches, daySlots };
}

function storedStackMatches(job, index) {
  if (!job || job.stack_order == null || job.stack_order === '') return false;
  const n = Number(job.stack_order);
  return Number.isFinite(n) && n === index;
}

/** Earliest job is 0, then 1, and so on. Nothing is written. */
export function chronoStackOrders(jobs) {
  return visualClockJobs(jobs).map((job, stack_order) => ({
    job_id: job.job_id,
    stack_order,
  }));
}

/** Replacements for a stack_order that is not already the chronological index. */
export function chronoStackWrites(jobs) {
  const byId = new Map();
  for (const job of jobs || []) {
    if (job && job.job_id) byId.set(job.job_id, job);
  }
  const writes = [];
  for (const row of chronoStackOrders(jobs)) {
    if (!storedStackMatches(byId.get(row.job_id), row.stack_order)) writes.push(row);
  }
  return writes;
}

const deliberateSlots = new Map();

export function rememberPlacement(jobId, slot) {
  const n = Number(slot);
  if (!jobId || !Number.isFinite(n) || n < 0) return;
  deliberateSlots.set(String(jobId), Math.floor(n));
}

function placedByUser(job, index) {
  if (!job) return false;
  const remembered = deliberateSlots.get(String(job.job_id));
  return remembered != null && remembered === index;
}

function breaksSlotsAbove(slots, index) {
  const job = slots[index];
  const t = startMinutes(job);
  if (t == null) return false;
  for (let i = 0; i < index; i += 1) {
    const above = slots[i];
    if (!above) continue;
    const at = startMinutes(above);
    if (at != null && t < at) return true;
  }
  return false;
}

function keepsClock(slots, job, dest, from) {
  const t = startMinutes(job);
  if (t == null) return false;
  let prev = null;
  let next = null;
  for (let i = 0; i < slots.length; i += 1) {
    if (i === from) continue;
    const other = slots[i];
    if (!other) continue;
    const m = startMinutes(other);
    if (m == null) continue;
    if (i < dest) prev = m;
    else if (i > dest && next == null) next = m;
  }
  if (prev != null && t < prev) return false;
  if (next != null && t > next) return false;
  return true;
}

/** Move one job that is earlier than a timed job above it, into the earliest empty slot that keeps clock order. */
export function clockOrderMove(slots, skipIds) {
  const skip = skipIds instanceof Set ? skipIds : new Set(skipIds || []);
  const list = slots || [];
  const taken = new Set();
  for (let i = 0; i < list.length; i += 1) if (list[i]) taken.add(i);
  for (let i = 0; i < list.length; i += 1) {
    const job = list[i];
    if (!job || skip.has(job.job_id) || placedByUser(job, i)) continue;
    if (!breaksSlotsAbove(list, i)) continue;
    for (let dest = 0; dest < list.length; dest += 1) {
      if (dest === i || taken.has(dest)) continue;
      if (!keepsClock(list, job, dest, i)) continue;
      return { job_id: job.job_id, stack_order: dest };
    }
  }
  return null;
}

function outOfOrderIds(slots) {
  const ids = new Set();
  let prev = null;
  for (const j of slots || []) {
    if (!j) continue;
    const m = startMinutes(j);
    if (m == null) continue;
    if (prev && m < prev.m) {
      ids.add(prev.job.job_id);
      ids.add(j.job_id);
    }
    prev = { job: j, m };
  }
  return ids;
}

function paintedSlots(jobs, note) {
  const ordered = visualClockJobs(jobs);
  const plan = assignOpeningSlots(ordered, note);
  const count = plan.daySlots != null ? plan.daySlots : daySlotsOf(note);
  const overlay = new Map();
  for (const patch of plan.patches) overlay.set(patch.job_id, patch.stack_order);
  const slots = Array(count).fill(null);
  for (const j of ordered) {
    const raw = overlay.has(j.job_id) ? overlay.get(j.job_id) : slotIndex(j);
    if (raw == null || raw < 0 || raw >= slots.length || slots[raw]) continue;
    slots[raw] = j;
  }
  return { slots, plan, count };
}

export function clockOrderMoveFor(jobs, note, placedId) {
  const painted = paintedSlots(jobs, note);
  const skip = new Set();
  if (placedId) skip.add(placedId);
  return clockOrderMove(painted.slots, skip);
}

function paintedFloor(slots) {
  let max = -1;
  for (let i = 0; i < slots.length; i += 1) if (slots[i]) max = i;
  return Math.max(SLOT_MIN, max + 1);
}

function firstPaintedEmpty(slots) {
  for (let i = 0; i < slots.length; i += 1) if (!slots[i]) return i;
  return slots.length;
}

function slotToolHtml(date, team, slots, floor) {
  const addOff = slots >= SLOT_MAX ? ' disabled' : '';
  const removeOff = slots <= floor ? ' disabled' : '';
  return `<button type="button" class="add-slot-btn" data-add-slot="${esc(date)}" data-add-slot-team="${esc(team)}" data-add-slot-count="${slots}" title="Add a slot"${addOff}>+</button><button type="button" class="add-slot-btn" data-remove-slot="${esc(date)}" data-remove-slot-team="${esc(team)}" data-remove-slot-count="${slots}" data-remove-slot-floor="${floor}" title="Remove an empty slot"${removeOff}>−</button>`;
}

function weekHoleHtml(date, team, leftover) {
  const h = Math.min(120, Math.max(28, Math.round(leftover * 0.7)));
  return `<button type="button" class="week-hole" style="--hole-min:${h}px" data-book-date="${esc(date)}" data-book-team="${esc(team)}" data-week-hole="1" aria-label="Open time"></button>`;
}

function renderWeekStack(slots, lunchTime, conflicts, date, team, full, note) {
  const bars = timedBarsForNote(lunchTime, note);
  const orderIds = outOfOrderIds(slots);
  const out = [];
  if (allDayMeeting(note)) out.push(weekMarkBarHtml('meeting', '', 'Team meeting'));
  let bi = 0;
  let prevTimed = null;
  let prevJob = null;
  let lastJob = -1;
  for (let i = 0; i < slots.length; i += 1) if (slots[i]) lastJob = i;
  let flushed = false;

  function placeDue(m) {
    while (bi < bars.length && (m == null || bars[bi].mins <= m)) {
      out.push(bars[bi].html);
      bi += 1;
    }
  }

  for (let i = 0; i < slots.length; i += 1) {
    const j = slots[i];
    if (!j) {
      if (i > lastJob && !flushed) {
        placeDue(null);
        flushed = true;
      }
      out.push(emptySlotHtml(date, team, i, true, full));
      continue;
    }
    const m = startMinutes(j);
    if (m != null) placeDue(m);
    if (!full && prevTimed != null && m != null && prevJob) {
      const leftover = m - (prevTimed + jobOnSiteMinutes(prevJob));
      const lunchHoldsNext = bars.some((bar) => bar.key === 'lunch' && bar.mins > prevTimed && bar.mins <= m && m <= bar.mins + 90);
      if (!lunchHoldsNext && leftover >= 30) out.push(weekHoleHtml(date, team, leftover));
    }
    out.push(boardCardHtml(j, conflicts.has(j.job_id) || orderIds.has(j.job_id), true));
    if (m != null) {
      prevTimed = m;
      prevJob = j;
    }
  }
  if (!flushed) placeDue(null);
  return out.join('');
}

function renderSlotStack(slots, lunchTime, conflicts, mode, full, date, team, lunchSlot, note) {
  const time = normalizeLunch(lunchTime);
  const lunchMins = time ? startMinutes({ time }) : null;
  const pin = Number.isFinite(Number(lunchSlot)) ? Number(lunchSlot) : null;
  const mark = timedDayMark(note);
  const markTime = mark ? normalizeLunch(mark.time) : '';
  const markMins = markTime ? startMinutes({ time: markTime }) : null;
  const markClock = mark ? markClockLabel(mark) : '';
  const week = mode === 'week';
  const orderIds = outOfOrderIds(slots);
  const renderJob = (j) => boardCardHtml(j, conflicts.has(j.job_id) || orderIds.has(j.job_id), week);
  const out = [];
  if (allDayMeeting(note)) out.push(weekMarkBarHtml('meeting', '', 'Team meeting'));
  let placedLunch = !time;
  let placedMark = !markTime;

  function placeMarkIfDue(jobMins) {
    if (placedMark || markMins == null) return;
    if (jobMins == null || markMins <= jobMins) {
      out.push(weekMarkBarHtml(mark.kind, markClock, mark.name));
      placedMark = true;
    }
  }

  function placeLunchIfDue(jobMins) {
    if (placedLunch || !time || pin != null) return;
    if (jobMins == null || lunchMins <= jobMins) {
      out.push(lunchCardHtml(time, date, team));
      placedLunch = true;
    }
  }

  function placeDue(jobMins) {
    const lunchDue = !placedLunch && time && pin == null && (jobMins == null || lunchMins <= jobMins);
    const markDue = !placedMark && markMins != null && (jobMins == null || markMins <= jobMins);
    if (lunchDue && markDue) {
      if (lunchMins <= markMins) {
        placeLunchIfDue(jobMins);
        placeMarkIfDue(jobMins);
      } else {
        placeMarkIfDue(jobMins);
        placeLunchIfDue(jobMins);
      }
    } else {
      placeLunchIfDue(jobMins);
      placeMarkIfDue(jobMins);
    }
  }

  for (let i = 0; i < slots.length; i += 1) {
    if (!placedLunch && pin != null && i === pin) {
      out.push(lunchCardHtml(time, date, team));
      placedLunch = true;
    }
    const j = slots[i];
    if (j) {
      const t = startMinutes(j);
      placeDue(t == null ? null : t);
      out.push(renderJob(j));
    } else {
      out.push(emptySlotHtml(date, team, i, week, full));
    }
  }
  placeDue(null);
  if (!placedLunch && time) out.push(lunchCardHtml(time, date, team));
  return out.join('');
}

export function weekDragSlotsHtml(allJobs, date, team) {
  return '';
}

export function weekLockBit(empty, full, count) {
  return full ? 'Closed' : 'Open';
}

export function weekCellTitle(date, empty, full, count) {
  const dow = parseISO(date).toLocaleDateString('en-HK', { weekday: 'short' });
  const day = Number(date.slice(8));
  return `${dow} ${day} · ${weekLockBit(empty, full, count)}`;
}

export function rosterCellHtml(allJobs, displayJobs, date, team, mode, lookupJobs, today) {
  return cellHtml(allJobs, displayJobs, date, team, mode, lookupJobs, today);
}

function cellHtml(allJobs, displayJobs, date, team, mode, lookupJobs, today) {
  const list = jobsForTeamDay(allJobs, date, team);
  const shown = jobsForTeamDay(displayJobs, date, team);
  const empty = list.length === 0;
  const conflicts = conflictingJobIds(list);
  const lookup = lookupJobs || allJobs;
  const note = findCrewNote(lookup, date, team);
  const lunch = normalizeLunch(note && note.lunch);
  const painted = paintedSlots(shown, note);
  const slots = painted.count;
  const todayIso = today || calendarDay();
  const full = isTeamDayFull(lookup, date, team, todayIso);
  const laid = painted.slots;
  const lunchSlotRaw = Number(note && note.lunch_slot);
  const lunchSlot = Number.isFinite(lunchSlotRaw) ? lunchSlotRaw : null;
  const week = mode === 'week';
  const body = week
    ? renderWeekStack(laid, lunch, conflicts, date, team, full, note)
    : renderSlotStack(laid, lunch, conflicts, mode, full, date, team, lunchSlot, note);
  const van = cellTeamMembers(lookup, date, team);
  const vanHi = isHi(note && note.highlight_members);
  const vanLabel = van || "Who's on";
  const lockBit = weekLockBit(empty, full, list.length);
  const dow = parseISO(date).toLocaleDateString('en-HK', { weekday: 'short' });
  const dayNum = Number(date.slice(8));
  const status = week
    ? `${esc(dow)} ${dayNum} · <button type="button" class="cell-lock" data-day-full="${esc(date)}" data-day-full-team="${esc(team)}" aria-pressed="${full ? 'true' : 'false'}">${esc(lockBit)}</button>`
    : esc(full ? 'Closed' : 'Open');
  const addBtn = full
    ? ''
    : `<button class="cell-add" data-book-date="${date}" data-book-team="${team}" data-slot="${firstPaintedEmpty(laid)}" type="button" aria-label="Add booking">+</button>`;
  const vanBtn = week
    ? `<button type="button" class="cell-van${van ? '' : ' is-empty'}${vanHi ? ' hi' : ''}" data-edit-van="${esc(date)}" data-edit-van-team="${esc(team)}" data-van-value="${esc(van)}" title="${esc(van ? van : 'Set who is on the van')}">${esc(vanLabel)}</button><button type="button" class="hold-chip${vanHi ? ' on' : ''}" data-mark-van="${esc(date)}" data-mark-van-team="${esc(team)}" aria-pressed="${vanHi ? 'true' : 'false'}" title="Mark who's on" style="width:14px;height:14px;padding:0"></button>`
    : `<button type="button" class="cell-van${van ? '' : ' is-empty'}${vanHi ? ' hi' : ''}" data-edit-van="${esc(date)}" data-edit-van-team="${esc(team)}" data-van-value="${esc(van)}" title="${esc(van ? van : 'Set who is on the van')}">${esc(vanLabel)}</button>
      <button type="button" class="hold-chip${vanHi ? ' on' : ''}" data-mark-van="${esc(date)}" data-mark-van-team="${esc(team)}" aria-pressed="${vanHi ? 'true' : 'false'}" title="Mark who's on">Mark</button>`;
  const weekLunchAdd = week
    ? `<button type="button" class="cell-lunch${lunch ? '' : ' is-empty'}" data-edit-lunch="${esc(date)}" data-edit-lunch-team="${esc(team)}" data-lunch-value="${esc(lunch)}" title="Set lunch start">${lunch ? `Lunch ${esc(lunch)}` : 'Lunch'}</button>`
    : '';
  const lunchRow = week
    ? ''
    : `<div class="cell-lunch-row">
      <button type="button" class="cell-lunch${lunch ? '' : ' is-empty'}" data-edit-lunch="${esc(date)}" data-edit-lunch-team="${esc(team)}" data-lunch-value="${esc(lunch)}" title="Set lunch start">${lunch ? `Lunch ${esc(lunch)}` : 'Lunch'}</button>
    </div>`;
  const floor = paintedFloor(laid);
  const slotTools = slotToolHtml(date, team, slots, floor);
  const dayTools = week ? '' : `<div class="cell-day-tools">
      <button type="button" class="day-full-btn${full ? ' on' : ''}" data-day-full="${esc(date)}" data-day-full-team="${esc(team)}" aria-pressed="${full ? 'true' : 'false'}">${full ? 'Closed' : 'Open'}</button>
    </div>`;
  const todayCls = date === todayIso ? ' today' : '';
  return `<div class="roster-cell ${empty ? 'empty' : 'has-jobs'}${full ? ' is-full' : ''} ${week ? 'week-cell' : 'day-cell'}${todayCls}" data-date="${date}" data-team="${team}">
    <div class="cell-top">
      <div class="cell-head-left">
        <span class="cell-status">${status}</span>
        ${addBtn}
        ${weekLunchAdd}
        ${slotTools}
      </div>
    </div>
    <div class="cell-van-row">
      ${vanBtn}
    </div>
    ${lunchRow}
    ${dayTools}
    <div class="job-chips">${body}</div>
  </div>`;
}

function dateMarkHeadHtml(lookup, date) {
  const name = holidayNameOnDate(lookup, date);
  if (!name) return '';
  return `<div class="day-mark-name">${esc(name)}</div>`;
}

export function renderWeekBoard(el, { jobs, chipJobs, days, teams, lookupJobs, today }) {
  const shown = chipJobs || jobs;
  const lookup = lookupJobs || jobs;
  const todayIso = today || calendarDay();
  const heads = days.map((d) => {
    const cls = [d === todayIso ? 'today' : '', isWeekend(d) ? 'weekend' : ''].join(' ');
    const [y, m, day] = d.split('-');
    return `<div class="day-col-head ${cls}" data-day-mark="${d}" role="button" tabindex="0">
      <div class="dom">${day}/${m}/${y.slice(2)}</div>
      ${dateMarkHeadHtml(lookup, d)}
    </div>`;
  }).join('');

  const rows = teams.map((team) => {
    const cells = days.map((date) => cellHtml(jobs, shown, date, team, 'week', lookup, todayIso)).join('');
    return `<div class="team-row-label">
      <strong>${team}</strong>
    </div>${cells}`;
  }).join('');

  el.innerHTML = `<div class="board-wrap"><div class="roster" style="--days:${days.length}">
    <div class="board-head">Team</div>${heads}
    ${rows}
  </div></div>`;
}

export function renderDayBoard(el, { jobs, chipJobs, date, teams, lookupJobs, today }) {
  const shown = chipJobs || jobs;
  const lookup = lookupJobs || jobs;
  const todayIso = today || calendarDay();
  const cols = teams.map((team) => {
    return `<div class="day-col">
      <div class="day-col-team" style="--team:${teamColor(team)}">
        <span class="team-dot" style="background:${teamColor(team)}"></span>
        <div>
          <strong>${team}</strong>
        </div>
      </div>
      ${cellHtml(jobs, shown, date, team, 'day', lookup, todayIso)}
    </div>`;
  }).join('');

  el.innerHTML = `<div class="board-wrap">
    <div class="day-roster-head" data-day-mark="${esc(date)}" role="button" tabindex="0">${formatDay(date, { weekday: 'long' })}${dateMarkHeadHtml(lookup, date)}</div>
    <div class="day-roster" style="--cols:${teams.length}">${cols}</div>
  </div>`;
}

