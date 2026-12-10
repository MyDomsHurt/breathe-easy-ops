import { renderWeekBoard, rosterCellHtml, weekCellTitle } from './board.js';
import { commitBooking } from './booking.js';
import { isOfficeEmail } from '../../shared/firebase-config.js';
import { COMPANY_SOURCE, CREW_SOURCE, canPlaceJobOnTeamDay, crewNoteId, holidayId, hongKongToday, isCompanyDay, isTeamDayFull } from './team-day.js';
import { emptyUnits } from './utils.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function blankForm(over = {}) {
  return {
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
    team_lead: '',
    job_type: 'cleaning',
    amount: '',
    payment: 'Unpaid',
    notes: '',
    notes_long: '',
    status: 'confirmed',
    invoice: '',
    stack_order: '',
    highlight: {},
    ...over,
  };
}

function memoryIo(jobs) {
  return {
    jobs,
    allJobs: () => jobs.slice(),
    allContacts: () => [],
    addJob(input) {
      const job = { ...input, job_id: input.job_id || ('job-' + (jobs.length + 1)) };
      jobs.push(job);
      return job;
    },
    updateJob(id, input) {
      const i = jobs.findIndex((j) => j.job_id === id);
      if (i < 0) fail('update missing ' + id);
      jobs[i] = { ...jobs[i], ...input, job_id: id };
      return jobs[i];
    },
  };
}

function crew(date, team, over = {}) {
  return {
    job_id: crewNoteId(date, team),
    date,
    team_lead: team,
    source: CREW_SOURCE,
    client_name: '',
    day_full: false,
    ...over,
  };
}

const today = '2026-10-05';
const date = '2026-12-15';
const past = '2026-09-22';
const team = 'Josh';

function weekHtml(jobs, day, when) {
  return rosterCellHtml(jobs, jobs, day, team, 'week', jobs, when || today);
}

function dayHtml(jobs, day, when) {
  return rosterCellHtml(jobs, jobs, day, team, 'day', jobs, when || today);
}

function toggleLock(jobs, day, on) {
  const id = crewNoteId(day, team);
  const i = jobs.findIndex((j) => j.job_id === id);
  const flags = on
    ? { day_full: true, day_locked: true, day_unlocked: false }
    : { day_full: false, day_locked: false, day_unlocked: false };
  if (i >= 0) jobs[i] = { ...jobs[i], ...flags };
  else jobs.push(crew(day, team, flags));
}

const jobs = [];

assert(/^\d{4}-\d{2}-\d{2}$/.test(hongKongToday()), 'today shape ' + hongKongToday());

// 1. Open week cell → close → title Closed, grey, no +, no empty slots.
let html = weekHtml(jobs, date);
assert(weekCellTitle(date, true, false, 0).indexOf('Open') !== -1, '1 title Open fn');
assert(html.indexOf('Open') !== -1, '1 Open in html');
assert(html.indexOf('cell-add') !== -1, '1 + present before lock');
assert((html.match(/data-empty-slot/g) || []).length === 5, '1 five open slots');
assert(html.indexOf('is-locked') === -1, '1 open blanks');
assert(html.indexOf('is-full') === -1, '1 not full yet');
toggleLock(jobs, date, true);
html = weekHtml(jobs, date);
assert(isTeamDayFull(jobs, date, team, today), '1 flag');
assert(html.indexOf('Closed') !== -1, '1 Closed in html');
assert(html.indexOf('Locked') === -1, '1 Locked gone');
assert(html.indexOf('is-full') !== -1, '1 grey is-full');
assert(html.indexOf('cell-add') === -1, '1 no +');
assert(html.indexOf('empty-slot') === -1, '1 no empty slots');
assert(html.indexOf('data-empty-slot') === -1, '1 no empty buttons');
assert(html.indexOf('is-locked') === -1, '1 no locked blanks');
print('ok 1 week close Closed no + no empty slots');

// 2. Toggle again → Open or count, + comes back.
toggleLock(jobs, date, false);
html = weekHtml(jobs, date);
assert(!isTeamDayFull(jobs, date, team, today), '2 flag off');
assert(html.indexOf('Open') !== -1, '2 Open');
assert(html.indexOf('>Open</button>') !== -1, '2 week Open is the button');
assert(html.indexOf('class="cell-lock"') !== -1, '2 week Open has cell-lock');
assert(html.indexOf('cell-add') !== -1, '2 + back');
assert((html.match(/data-empty-slot/g) || []).length === 5, '2 five slots');
assert(html.indexOf('is-full') === -1, '2 not full class');
assert(weekCellTitle(date, false, false, 4).indexOf('Open') !== -1, '2 Open with jobs');
assert(dayHtml(jobs, date).indexOf('>Open</button>') !== -1, '2 day Open');
print('ok 2 toggle open + back');

// 3. Locked day: header + and drop-on-empty do nothing. New booking → toast, no write.
toggleLock(jobs, date, true);
html = weekHtml(jobs, date);
assert(html.indexOf('cell-add') === -1, '3 no header +');
assert(!canPlaceJobOnTeamDay(jobs, date, team, null, today), '3 drop-on-empty blocked');
const io = memoryIo(jobs);
const before = jobs.length;
const r3 = commitBooking(blankForm({ date, team_lead: team, client_name: 'New' }), 'confirmed', io);
assert(r3.error === 'That day is closed', '3 toast ' + r3.error);
assert(!r3.job, '3 wrote');
assert(jobs.length === before, '3 count');
print('ok 3 locked blocks + drop and new save');

// 4. Job already on a locked day: same date and team save is allowed.
const live = {
  job_id: 'job-keep',
  date,
  team_lead: team,
  client_name: 'Priya',
  mobile: '',
  source: 'local',
};
jobs.push(live);
const r4 = commitBooking(blankForm({
  job_id: 'job-keep',
  date,
  team_lead: team,
  client_name: 'Priya Chen',
  mobile: '91234567',
}), 'confirmed', io);
assert(!r4.error, '4 error ' + r4.error);
assert(r4.job, '4 wrote');
assert(r4.job.client_name === 'Priya Chen', '4 name');
assert(String(r4.job.mobile || '').indexOf('91234567') !== -1, '4 phone ' + r4.job.mobile);
assert(r4.job.date === date && r4.job.team_lead === team, '4 stayed on team-day');
const r4new = commitBooking(blankForm({ date, team_lead: team, client_name: 'Ada' }), 'confirmed', io);
assert(r4new.error === 'That day is closed', '4 new still blocked');
assert(!r4new.job, '4 new wrote');
const openJob = {
  job_id: 'job-open-src',
  date: '2026-12-16',
  team_lead: 'Matthew',
  client_name: 'Ken',
  source: 'local',
};
jobs.push(openJob);
const r4move = commitBooking(blankForm({
  job_id: 'job-open-src',
  date,
  team_lead: team,
  client_name: 'Ken',
}), 'confirmed', io);
assert(r4move.error === 'That day is closed', '4 move onto closed');
assert(jobs.find((j) => j.job_id === 'job-open-src').date === '2026-12-16', '4 move wrote');
const satJobs = [{
  job_id: 'job-sat',
  date: past,
  team_lead: team,
  client_name: 'Sat',
  mobile: '',
  source: 'local',
}];
const ioSat = memoryIo(satJobs);
assert(isTeamDayFull(satJobs, past, team, today), '4 past closed');
const rSat = commitBooking(blankForm({
  job_id: 'job-sat',
  date: past,
  team_lead: team,
  client_name: 'Sat',
  mobile: '91234567',
}), 'confirmed', ioSat);
assert(!rSat.error, '4 past existing save ' + rSat.error);
assert(String(rSat.job.mobile || '').indexOf('91234567') !== -1, '4 past phone');
print('ok 4 same-day save on closed; new and move stay blocked');

// 5. Week Closed/Open word is the close control. Day-full-btn, +slot, −slot, Mark stay off week.
html = weekHtml(jobs, date);
assert(html.indexOf('Day full') === -1, '5 Day full');
assert(html.indexOf('class="cell-lock"') !== -1, '5 week Closed/Open is a button');
assert(html.indexOf('data-day-full="') !== -1, '5 week data-day-full');
assert(html.indexOf('data-day-full-team="') !== -1, '5 week data-day-full-team');
assert(html.indexOf('>Closed</button>') !== -1, '5 week word Closed is the button');
assert(html.indexOf('Locked') === -1, '5 week Locked gone');
assert(html.indexOf('day-full-btn') === -1, '5 week day-full-btn');
assert(html.indexOf('+ slot') === -1, '5 + slot');
assert(html.indexOf('− slot') === -1, '5 minus slot');
assert(html.indexOf('data-add-slot') !== -1, '5 week slot plus');
assert(html.indexOf('data-remove-slot') !== -1, '5 week slot minus');
assert(html.indexOf('>Mark<') === -1, '5 Mark');
const day = dayHtml(jobs, date);
assert(day.indexOf('day-full-btn') !== -1, '5 day view keeps close button');
assert(day.indexOf('>Closed</button>') !== -1, '5 day view label Closed');
assert(day.indexOf('Locked') === -1, '5 day Locked gone');
assert(day.indexOf('data-add-slot') !== -1, '5 day view keeps slot plus');
assert(day.indexOf('+ slot') === -1, '5 day plus is the short mark');
print('ok 5 week Closed/Open button, day tools stay');

// 6. Past team-day with no crew note is locked. Drop and save blocked.
const pastJobs = [];
assert(isTeamDayFull(pastJobs, past, team, today), '6 past locked with no note');
assert(!canPlaceJobOnTeamDay(pastJobs, past, team, null, today), '6 past drop blocked');
const pastHtml = weekHtml(pastJobs, past);
assert(pastHtml.indexOf('Closed') !== -1, '6 past paints Closed');
assert(pastHtml.indexOf('Locked') === -1, '6 past Locked gone');
assert(pastHtml.indexOf('is-full') !== -1, '6 past grey');
assert(pastHtml.indexOf('cell-add') === -1, '6 past no +');
assert(pastJobs.length === 0, '6 no crew note created');
const ioPast = memoryIo(pastJobs);
const r6 = commitBooking(blankForm({ date: past, team_lead: team, client_name: 'Ada' }), 'confirmed', ioPast);
assert(r6.error === 'That day is closed', '6 past save ' + r6.error);
assert(pastJobs.length === 0, '6 past no write');
print('ok 6 past day locked with no crew note');

// 7. day_unlocked beats the past-day rule and day_locked.
const unlocked = [crew(past, team, { day_unlocked: true, day_locked: true, day_full: true })];
assert(!isTeamDayFull(unlocked, past, team, today), '7 unlock beats past');
assert(canPlaceJobOnTeamDay(unlocked, past, team, null, today), '7 unlock allows place');
const unlockedHtml = weekHtml(unlocked, past);
assert(unlockedHtml.indexOf('Open') !== -1, '7 unlocked Open');
assert(unlockedHtml.indexOf('is-full') === -1, '7 unlocked not beige');
print('ok 7 unlock beats past and day_locked');

// 8. A day that was Full stays locked. day_locked also locks a future day.
const wasFull = [crew(date, team, { day_full: true })];
assert(isTeamDayFull(wasFull, date, team, today), '8 day_full still locks');
assert(!canPlaceJobOnTeamDay(wasFull, date, team, { date, team_lead: team }, today), '8 no save on Full');
const lockedOnly = [crew(date, team, { day_locked: true })];
assert(isTeamDayFull(lockedOnly, date, team, today), '8 day_locked locks future');
const openFuture = [];
assert(!isTeamDayFull(openFuture, date, team, today), '8 future open');
print('ok 8 Full stays locked; future open unless locked');

// 9. Drag off a locked day is blocked even when the dest is open.
const onLocked = { job_id: 'job-move', date, team_lead: team };
assert(!canPlaceJobOnTeamDay(wasFull, '2026-12-16', 'Matthew', onLocked, today), '9 drag off Full');
const fromPast = { job_id: 'job-old', date: past, team_lead: team };
assert(!canPlaceJobOnTeamDay([], date, team, fromPast, today), '9 drag off past');
assert(canPlaceJobOnTeamDay([], date, team, { job_id: 'job-open', date, team_lead: team }, today), '9 open to open');
print('ok 9 drag off locked source blocked');

// 10. Unlock is office only.
assert(isOfficeEmail('jefflamb1992@gmail.com'), '10 jeff office');
assert(!isOfficeEmail('joshua@breathe-easyhk.com'), '10 josh not office');
assert(!isOfficeEmail('matthewgross2001@gmail.com'), '10 tech not office');
print('ok 10 unlock office only');

// 11. Open Saturday is Open and not closed. Past Saturday is Closed because it is past.
const sat = '2026-12-19';
const satHtml = weekHtml([], sat);
assert(satHtml.indexOf('Open') !== -1, '11 sat Open');
assert(satHtml.indexOf('is-full') === -1, '11 sat not closed');
assert(satHtml.indexOf('weekend') === -1, '11 sat cell no weekend grey');
const pastSat = '2026-10-03';
const pastSatHtml = weekHtml([], pastSat);
assert(isTeamDayFull([], pastSat, team, today), '11 past sat closed by date');
assert(pastSatHtml.indexOf('Closed') !== -1, '11 past sat Closed');
assert(pastSatHtml.indexOf('is-full') !== -1, '11 past sat grey from Closed');
print('ok 11 Saturday colour follows Closed/Open');

function holidayNote(day, team, name, extra) {
  return crew(day, team, {
    day_mark: 'holiday',
    day_mark_name: name || 'Public holiday',
    day_mark_time: '',
    day_mark_all_day: false,
    client_name: '',
    mobile: '',
    amount: '',
    ...(extra || {}),
  });
}

const hDate = '2026-12-25';
const hJoshNote = holidayNote(hDate, 'Josh', 'Christmas', { lunch: '13:00' });
const hMattNote = holidayNote(hDate, 'Matthew', 'Christmas');
const hIggiNote = holidayNote(hDate, 'Iggi', 'Christmas');
const hJobs = [hJoshNote, hMattNote, hIggiNote];

assert(hJoshNote.job_id === crewNoteId(hDate, 'Josh'), '12 crew id');
assert(hJoshNote.source === CREW_SOURCE, '12 source team-day-crew');
assert(hJoshNote.client_name === '', '12 no client');
assert(!hJoshNote.mobile, '12 no phone');
assert(hJoshNote.amount === '', '12 no amount');
assert(hJoshNote.lunch === '13:00', '12 lunch stays on note');
assert(isTeamDayFull(hJobs, hDate, 'Josh', today), '12 josh closed by holiday');
assert(isTeamDayFull(hJobs, hDate, 'Matthew', today), '12 matthew closed by holiday');
assert(isTeamDayFull(hJobs, hDate, 'Iggi', today), '12 iggi closed by holiday');
assert(!isTeamDayFull(hJobs, '2026-12-24', 'Josh', today), '12 other date stays open');
assert(!canPlaceJobOnTeamDay(hJobs, hDate, 'Josh', null, today), '12 no new booking');
const leftover = [{
  job_id: holidayId(hDate),
  date: hDate,
  source: COMPANY_SOURCE,
  notes: 'Christmas',
  team_lead: '',
  client_name: '',
}];
assert(isCompanyDay(leftover[0]), '12 leftover is company-day');
assert(!isTeamDayFull(leftover, hDate, 'Josh', today), '12 leftover company-day is not the mark');
const hJosh = rosterCellHtml(hJobs, hJobs, hDate, 'Josh', 'week', hJobs, today);
const hMatt = rosterCellHtml(hJobs, hJobs, hDate, 'Matthew', 'week', hJobs, today);
assert(hJosh.indexOf('Closed') !== -1, '12 josh Closed');
assert(hJosh.indexOf('is-full') !== -1, '12 josh grey because Closed');
assert(hMatt.indexOf('Closed') !== -1, '12 matt Closed');
assert(hMatt.indexOf('is-full') !== -1, '12 matt grey because Closed');
assert(hJosh.indexOf('Christmas') === -1, '12 name not on team cell');
assert(hMatt.indexOf('Christmas') === -1, '12 name not on other cell');
const hBoard = { innerHTML: '' };
renderWeekBoard(hBoard, {
  jobs: hJobs,
  days: [hDate, '2026-12-26'],
  teams: ['Josh', 'Matthew'],
  today,
});
const hHead = hBoard.innerHTML;
assert(hHead.indexOf('>Christmas</div>') !== -1, '12 name on header');
assert(hHead.split('>Christmas</div>').length === 2, '12 name once on header');
assert(hHead.indexOf('data-day-mark="' + hDate + '"') !== -1, '12 date is the control');
assert(hHead.indexOf('Holiday') === -1, '12 no Holiday word on empty date');
assert(hHead.indexOf('data-holiday-date') === -1, '12 no holiday button');
assert(hHead.indexOf('class="day-col-head') !== -1, '12 head is not a nested button');
const emptyHead = hHead.slice(hHead.indexOf('data-day-mark="2026-12-26"'));
assert(emptyHead.indexOf('day-mark-name') === -1, '12 empty date has no mark word');
const ioH = memoryIo(hJobs);
const beforeH = hJobs.length;
const rH = commitBooking(blankForm({ date: hDate, team_lead: 'Josh', client_name: 'Ada' }), 'confirmed', ioH);
assert(rH.error === 'That day is closed', '12 save ' + rH.error);
assert(!rH.job, '12 wrote a booking');
assert(hJobs.length === beforeH, '12 no client job');
assert(!hJobs.some((j) => j.client_name === 'Ada' || j.client_name === 'Public holiday'), '12 no Public holiday booking');
print('ok 12 one holiday closes every team that date');

const opened = [
  holidayNote(hDate, 'Josh', 'Christmas', { day_unlocked: true }),
  holidayNote(hDate, 'Matthew', 'Christmas'),
];
assert(!isTeamDayFull(opened, hDate, 'Josh', today), '13 unlocked team Open');
assert(isTeamDayFull(opened, hDate, 'Matthew', today), '13 other team Closed');
const openCell = rosterCellHtml(opened, opened, hDate, 'Josh', 'week', opened, today);
const closedCell = rosterCellHtml(opened, opened, hDate, 'Matthew', 'week', opened, today);
assert(openCell.indexOf('Open') !== -1, '13 josh Open');
assert(openCell.indexOf('is-full') === -1, '13 josh white');
assert(closedCell.indexOf('Closed') !== -1, '13 matt Closed');
assert(closedCell.indexOf('is-full') !== -1, '13 matt grey');
const openedBoard = { innerHTML: '' };
renderWeekBoard(openedBoard, {
  jobs: opened,
  days: [hDate],
  teams: ['Josh', 'Matthew'],
  today,
});
assert(openedBoard.innerHTML.indexOf('>Christmas</div>') !== -1, '13 holiday name stays');
print('ok 13 one team Open stays white; holiday stays; others Closed');

const purpose = [crew(hDate, 'Nick', { day_full: true, day_locked: true })];
assert(isTeamDayFull(purpose, hDate, 'Nick', today), '14 purpose-closed stays Closed after holiday gone');
assert(!isTeamDayFull(purpose, hDate, 'Josh', today), '14 other team Open after holiday gone');
assert(isTeamDayFull([], past, 'Josh', today), '14 past stays Closed');
print('ok 14 clear holiday leaves purpose-closed Closed');

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, name, './' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}
const storeSrc = readSrc('store.js');
assert(storeSrc.indexOf('function setDateMark') !== -1, '15 setDateMark');
assert(storeSrc.indexOf('function clearDateMark') !== -1, '15 clearDateMark');
assert(storeSrc.indexOf('function setCompanyDay') === -1, '15 no setCompanyDay');
assert(storeSrc.indexOf('holiday-YYYY-MM-DD') === -1, '15 no holiday id write');
assert(storeSrc.indexOf("source: COMPANY_SOURCE") === -1, '15 no company-day write');
assert(storeSrc.indexOf("source: CREW_SOURCE") !== -1, '15 writes crew note');
assert(storeSrc.indexOf('day_mark: kind') !== -1, '15 mark on crew note');
assert(storeSrc.indexOf('lunch: prevNote && prevNote.lunch || null') !== -1, '15 lunch stays');
assert(storeSrc.indexOf('day_unlocked: !lockOn && (past || isClosingDayMark(prevNote))') !== -1, '15 open writes day_unlocked on closing mark');
assert(storeSrc.indexOf('Saturday') === -1, '15 no Saturday rule in store');
print('ok 15 store writes the mark on the crew note');

const meetAll = crew(hDate, 'Josh', {
  day_mark: 'meeting',
  day_mark_all_day: true,
  lunch: '13:00',
});
const meetAllJobs = [meetAll, { job_id: 'job-am', date: hDate, team_lead: 'Josh', client_name: 'Ada', time: '08:00', source: 'local' }];
assert(!isTeamDayFull(meetAllJobs, hDate, 'Josh', today), '16 whole-day meeting does not close');
assert(canPlaceJobOnTeamDay(meetAllJobs, hDate, 'Josh', null, today), '16 whole-day meeting still takes jobs');
const meetAllHtml = rosterCellHtml(meetAllJobs, meetAllJobs, hDate, 'Josh', 'week', meetAllJobs, today);
assert(meetAllHtml.indexOf('Open') !== -1, '16 whole-day meeting Open');
assert(meetAllHtml.indexOf('is-full') === -1, '16 whole-day meeting not grey');
assert(meetAllHtml.indexOf('Team meeting') !== -1, '16 whole-day meeting bar');
assert(meetAllHtml.indexOf('data-day-mark-bar="meeting"') !== -1, '16 whole-day meeting bar mark');
const meetBarAt = meetAllHtml.indexOf('data-day-mark-bar="meeting"');
const meetBar = meetAllHtml.slice(meetBarAt, meetAllHtml.indexOf('</div>', meetBarAt) + 6);
assert(meetBar.indexOf('lunch-time') === -1, '16 whole-day meeting no clock');
assert(meetAllHtml.indexOf('Lunch') !== -1, '16 lunch stays');
assert(meetAllHtml.indexOf('13:00') !== -1, '16 lunch time stays');
const meetAllBoard = { innerHTML: '' };
renderWeekBoard(meetAllBoard, {
  jobs: meetAllJobs,
  days: [hDate, '2026-12-26'],
  teams: ['Josh', 'Matthew'],
  today,
});
assert(meetAllBoard.innerHTML.indexOf('day-mark-name') === -1, '16 meeting not a word under the date');
assert(meetAllBoard.innerHTML.indexOf('Holiday') === -1, '16 no Holiday word');
print('ok 16 whole-day team meeting shows with no clock and does not close');

const meetNote = crew(hDate, 'Josh', {
  day_mark: 'meeting',
  day_mark_time: '09:00',
  day_mark_end: '10:30',
  day_mark_all_day: false,
  lunch: '13:00',
});
const meetJobs = [meetNote, { job_id: 'job-am', date: hDate, team_lead: 'Josh', client_name: 'Ada', time: '08:00', source: 'local' }];
assert(!isTeamDayFull(meetJobs, hDate, 'Josh', today), '16 timed meeting does not close');
assert(canPlaceJobOnTeamDay(meetJobs, hDate, 'Josh', null, today), '16 timed meeting still takes jobs');
const meetHtml = rosterCellHtml(meetJobs, meetJobs, hDate, 'Josh', 'week', meetJobs, today);
assert(meetHtml.indexOf('Open') !== -1, '16 timed meeting Open');
assert(meetHtml.indexOf('is-full') === -1, '16 timed meeting not grey');
assert(meetHtml.indexOf('Team meeting') !== -1, '16 timed meeting bar');
assert(meetHtml.indexOf('09:00–10:30') !== -1, '16 timed meeting range');
assert(meetHtml.indexOf('data-day-mark-bar="meeting"') !== -1, '16 timed meeting bar mark');
print('ok 16 timed team meeting shows 09:00–10:30 and still takes a job');

const buildAll = [crew(hDate, 'Josh', { day_mark: 'building', day_mark_all_day: true })];
assert(isTeamDayFull(buildAll, hDate, 'Josh', today), '17 whole-day building Closed');
assert(!isTeamDayFull(buildAll, hDate, 'Matthew', today), '17 unticked team Open');
const buildTimed = [crew(hDate, 'Josh', { day_mark: 'building', day_mark_time: '10:00', day_mark_all_day: false })];
assert(!isTeamDayFull(buildTimed, hDate, 'Josh', today), '17 timed building does not close');
const buildHtml = rosterCellHtml(buildTimed, buildTimed, hDate, 'Josh', 'week', buildTimed, today);
assert(buildHtml.indexOf('Team building') !== -1, '17 timed building bar');
assert(buildHtml.indexOf('10:00') !== -1, '17 timed building time');
print('ok 17 team building timed stays Open; whole day closes ticked only');

assert(storeSrc.indexOf("const closes = kind === 'holiday' || (kind === 'building' && allDay);") !== -1, '18 meeting allDay does not set Closed');
assert(storeSrc.indexOf('day_mark_end') !== -1, '18 stores end on crew note');
const appSrc = readSrc('app.js');
assert(appSrc.indexOf("same ? !!state.allDay : true") !== -1, '18 meeting opens Whole day');
assert(appSrc.indexOf('data-day-mark-end') !== -1, '18 meeting end field');
assert(appSrc.indexOf('End time is required') !== -1, '18 timed meeting needs end');
print('ok 18 Whole day meeting default; end stored; Closed stays off');

print('ok 18 week-lock cases');
