import { renderWeekBoard, rosterCellHtml } from './board.js';
import { CREW_SOURCE, crewNoteId } from './team-day.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

const date = '2026-09-22';
const team = 'Josh';

function job(id, extra) {
  return {
    job_id: id,
    date,
    team_lead: team,
    client_name: id,
    source: 'test',
    ...(extra || {}),
  };
}

function crew(over) {
  return {
    job_id: crewNoteId(date, team),
    date,
    team_lead: team,
    source: CREW_SOURCE,
    client_name: '',
    day_full: false,
    ...(over || {}),
  };
}

// 1. Week Open cell draws the default five clickable empty slots.
const openHtml = rosterCellHtml([], [], date, team, 'week', [], date);
assert(openHtml.indexOf('Open') !== -1, '1 Open');
assert((openHtml.match(/data-empty-slot/g) || []).length === 5, '1 five slots');
assert(openHtml.indexOf('empty-slot-slim') !== -1, '1 slim slots');
assert(openHtml.indexOf('is-locked') === -1, '1 open slots stay clickable');
assert(openHtml.indexOf('cell-add') !== -1, '1 missing +');
assert(openHtml.indexOf('data-add-slot') !== -1, '1 slot plus');
assert(openHtml.indexOf('data-remove-slot') !== -1, '1 slot minus');
print('ok 1 week Open has five empty slots');

// 2. Week has-jobs keeps the cards first and empty slots after them.
const two = [job('a', { stack_order: 0 }), job('b', { stack_order: 1 })];
const hasHtml = rosterCellHtml(two, two, date, team, 'week', two, date);
assert(hasHtml.indexOf('has-jobs') !== -1, '2 has-jobs');
assert(hasHtml.indexOf('data-job="a"') < hasHtml.indexOf('data-job="b"'), '2 card order');
assert(hasHtml.indexOf('data-job="b"') < hasHtml.indexOf('data-empty-slot'), '2 empties after cards');
assert((hasHtml.match(/data-empty-slot/g) || []).length === 3, '2 three blanks');
print('ok 2 week has-jobs keeps empties after the cards');

// 3. A Closed day keeps the job and lunch, and draws no empty-slot buttons.
const fullJobs = [job('a', { stack_order: 0, time: '09:00' }), crew({ day_full: true, lunch: '12:30' })];
const fullHtml = rosterCellHtml(fullJobs, fullJobs, date, team, 'week', fullJobs, date);
assert(fullHtml.indexOf('is-full') !== -1, '3 is-full');
assert(fullHtml.indexOf('data-job="a"') !== -1, '3 job stays');
assert(fullHtml.indexOf('lunch-card') !== -1, '3 lunch stays');
assert(fullHtml.indexOf('empty-slot') === -1, '3 no empty-slot');
assert(fullHtml.indexOf('data-empty-slot') === -1, '3 no empty button');
assert(fullHtml.indexOf('cell-add') === -1, '3 no header add');
const fullDay = rosterCellHtml(fullJobs, fullJobs, date, team, 'day', fullJobs, date);
assert(fullDay.indexOf('data-job="a"') !== -1, '3 day job stays');
assert(fullDay.indexOf('lunch-card') !== -1, '3 day lunch stays');
assert(fullDay.indexOf('empty-slot') === -1, '3 day no empty-slot');
assert(fullDay.indexOf('data-empty-slot') === -1, '3 day no empty button');
print('ok 3 Closed day keeps jobs and lunch and hides empty slots');

// 4. Day view still has empty-slot buttons.
const dayHtml = rosterCellHtml([], [], date, team, 'day', [], date);
assert(dayHtml.indexOf('empty-slot') !== -1, '4 day missing empty-slot');
assert(dayHtml.indexOf('data-empty-slot') !== -1, '4 day missing data-empty-slot');
print('ok 4 day view has empty-slot buttons');

// 5. Today’s day-col-head and today’s week cells have a today class.
const el = { innerHTML: '' };
renderWeekBoard(el, {
  jobs: [],
  days: ['2026-09-21', '2026-09-22', '2026-09-23'],
  teams: ['Josh'],
  today: '2026-09-22',
});
const html = el.innerHTML;
assert(html.indexOf('day-col-head today') !== -1 || html.indexOf('day-col-head  today') !== -1, '5 head today class');
assert(html.indexOf('data-day-mark="2026-09-22"') !== -1, '5 today head missing');
assert(html.indexOf('Holiday') === -1, '5 no Holiday word on unset dates');
assert(html.indexOf('day-mark-name') === -1, '5 no mark word on unset dates');
assert(/day-col-head[^>]*today/.test(html) || html.indexOf('class="day-col-head today') !== -1, '5 head class');
assert(html.indexOf('week-cell today') !== -1 || html.indexOf('week-cell  today') !== -1 || /week-cell[^"]*today/.test(html), '5 week cell today');
assert(html.indexOf('data-date="2026-09-21"') !== -1, '5 other day missing');
const i21 = html.indexOf('data-date="2026-09-21"');
const cell21 = html.slice(html.lastIndexOf('<div class="roster-cell', i21), i21);
assert(cell21.indexOf('today') === -1, '5 other cell has today: ' + cell21.slice(0, 80));
assert(html.indexOf('team-dot') === -1, '5 week team-dot');
assert(html.indexOf('--team:') === -1, '5 week --team');
print('ok 5 today class on head and today cells');

// 6. Week with no lunch has a header Lunch control; no lunch-card.
assert(openHtml.indexOf('data-edit-lunch') !== -1, '6 missing lunch add');
assert(openHtml.indexOf('>Lunch<') !== -1, '6 Lunch label');
assert(openHtml.indexOf('lunch-card') === -1, '6 lunch-card without lunch');
print('ok 6 week no-lunch has header Lunch');

// 7. Week with lunch keeps header Lunch HH:MM and a visual-only bar in the stack.
const withLunch = [job('a', { stack_order: 0 }), crew({ lunch: '13:00' })];
const lunchHtml = rosterCellHtml(withLunch, withLunch, date, team, 'week', withLunch, date);
assert(lunchHtml.indexOf('lunch-card') !== -1, '7 missing lunch-card');
assert(lunchHtml.indexOf('Lunch 13:00') !== -1, '7 header lunch time');
assert(lunchHtml.indexOf('cell-lunch is-empty') === -1, '7 empty Lunch with time set');
assert(lunchHtml.indexOf('data-lunch-value="13:00"') !== -1, '7 lunch value');
assert(lunchHtml.indexOf('data-lunch-bar') !== -1, '7 visual bar');
assert(lunchHtml.indexOf('data-lunch-card') === -1, '7 week lunch drag');
const barAt = lunchHtml.indexOf('lunch-card');
const barBit = lunchHtml.slice(barAt, barAt + 280);
assert(barBit.indexOf('data-edit-lunch') === -1, '7 bar is not editor');
assert(barBit.indexOf('13:00') !== -1, '7 bar time');
const stacked = [job('am', { time: '09:00', stack_order: 0 }), job('pm', { time: '16:00', stack_order: 1 }), crew({ lunch: '13:00' })];
const stackedHtml = rosterCellHtml(stacked, stacked, date, team, 'week', stacked, date);
const iAm = stackedHtml.indexOf('data-job="am"');
const iBar = stackedHtml.indexOf('lunch-card');
const iPm = stackedHtml.indexOf('data-job="pm"');
assert(iAm !== -1 && iBar !== -1 && iPm !== -1 && iAm < iBar && iBar < iPm, '7 bar between jobs');
print('ok 7 week with lunch has header time and visual bar');

print('ok quiet-week cases');
