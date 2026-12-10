import { assignOpeningSlots, chronoStackOrders, chronoStackWrites, clockOrderMove, rememberPlacement, rosterCellHtml, visualClockJobs } from './board.js';
import { SLOT_DEFAULT, SLOT_MIN, daySlotsOf, slotFloor } from './capacity.js?v=5';
import { fromScheduleJob } from '../../shared/job.js';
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
    ...(over || {}),
  };
}

assert(SLOT_MIN === 1 && SLOT_DEFAULT === 5, 'bounds');
assert(daySlotsOf(null) === 5, 'missing note is 5');
assert(daySlotsOf({ day_slots: 1 }) === 1, 'stored 1');
assert(daySlotsOf({ day_slots: 5 }) === 5, 'stored 5');
assert(daySlotsOf({ day_slots: 25 }) === 24, 'cap 24');
assert(fromScheduleJob({ day_slots: 5 }).day_slots === 5, 'canonical 5');
assert(fromScheduleJob({ day_slots: 1 }).day_slots === 1, 'canonical 1');
assert(fromScheduleJob({ day_slots: 0 }).day_slots == null, 'canonical 0 drops');
assert(fromScheduleJob({ day_slots: 24 }).day_slots === 24, 'canonical 24');
print('ok 1 day_slots 1 to 24 persist and missing means 5');

const early = job('early', { time: '09:00' });
const late = job('late', { time: '16:00' });
const sorted = visualClockJobs([late, early]);
assert(sorted[0].job_id === 'early' && sorted[1].job_id === 'late', '2 sort');
const plan = assignOpeningSlots([late, early], null);
assert(plan.patches.length === 2, '2 patches');
assert(plan.patches[0].job_id === 'early' && plan.patches[0].stack_order === 0, '2 morning slot');
assert(plan.patches[1].job_id === 'late' && plan.patches[1].stack_order === 1, '2 late follows');
assert(plan.daySlots === 5, '2 default count');
assert(!('time' in plan.patches[0]), '2 patch has no time');
assert(early.time === '09:00' && late.time === '16:00', '2 times stay');
assert(early.stack_order == null && late.stack_order == null, '2 jobs not mutated');
const html = rosterCellHtml([late, early], [late, early], date, team, 'week', [late, early], date);
assert(html.indexOf('data-job="early"') < html.indexOf('data-job="late"'), '2 draw order');
assert(html.indexOf('data-job="late"') < html.indexOf('data-empty-slot'), '2 blanks after the jobs');
assert(early.time === '09:00' && late.stack_order == null, '2 paint does not write the job');
const afternoon = job('aft', { time: '15:00' });
const aftPlan = assignOpeningSlots([afternoon], null);
assert(aftPlan.patches.length === 1 && aftPlan.patches[0].stack_order === 0, '2 15:00 visual slot');
assert(afternoon.stack_order == null, '2 15:00 is not stored');
const aftHtml = rosterCellHtml([afternoon], [afternoon], date, team, 'week', [afternoon], date);
assert(aftHtml.indexOf('data-job="aft"') < aftHtml.indexOf('data-empty-slot'), '2 15:00 is first and blanks follow');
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
const boardSrc = readSrc('board.js');
const appSrc = readSrc('app.js');
assert(boardSrc.indexOf('queueOpening') === -1, '2 paint does not queue slots');
assert(boardSrc.indexOf('openingWrites') === -1, '2 no opening queue');
assert(boardSrc.indexOf('takeOpeningSlotWrites') === -1, '2 board does not take opening writes');
const paintAt = appSrc.indexOf('function paintBoard');
const paintEnd = appSrc.indexOf('function contactFilterOpts');
const paintBody = appSrc.slice(paintAt, paintEnd);
assert(paintBody.indexOf('writeOpeningSlots') === -1, '2 paint does not write slots');
assert(paintBody.indexOf('takeOpeningSlotWrites') === -1, '2 render does not take opening writes');
assert(paintBody.indexOf('settlePlacedDay') === -1, '2 paint does not settle a slot');
assert(paintBody.indexOf('clockOrderMove') === -1, '2 paint does not check clock order');
assert(paintBody.indexOf('updateJob') === -1, '2 paint does not write a job');
assert(paintBody.indexOf('rewriteVisibleStackOrders') === -1, '2 paint does not rewrite stack order');
assert(appSrc.indexOf('function settlePlacedDay') !== -1, '2 settle sits outside paint');
assert(appSrc.indexOf('writeOpeningSlots') === -1, '2 app does not write opening slots');
const rewriteAt = appSrc.indexOf('function rewriteVisibleStackOrders');
const rewriteBody = appSrc.slice(rewriteAt, appSrc.indexOf('function paint()', rewriteAt));
assert(rewriteAt !== -1 && rewriteBody.indexOf('chronoStackWrites') !== -1, '2 one pass assigns stack order');
assert(rewriteBody.indexOf('tries >= 2') !== -1, '2 the pass does not run on every paint');
assert(rewriteBody.indexOf('writeJob') !== -1, '2 the pass writes stack order');
assert(rewriteBody.indexOf('time:') === -1 && rewriteBody.indexOf('day_slots') === -1, '2 the pass does not change time or day slots');
const paintFn = appSrc.slice(appSrc.indexOf('function paint()'), appSrc.indexOf('function stripJobLink'));
assert(paintFn.indexOf('rewriteVisibleStackOrders()') !== -1, '2 the pass sits outside the cell paint');
print('ok 2 jobs paint from the earliest time and the blanks follow');

const kept = [
  job('pm', { time: '16:00', stack_order: 0 }),
  job('am', { time: '09:00', stack_order: 1 }),
];
const keptPlan = assignOpeningSlots(kept, { day_slots: 5 });
assert(keptPlan.patches.length === 1 && keptPlan.patches[0].job_id === 'pm', '3 later slot ignored ' + JSON.stringify(keptPlan.patches));
const keptHtml = rosterCellHtml(kept, kept, date, team, 'week', kept, date);
assert(keptHtml.indexOf('data-job="am"') < keptHtml.indexOf('data-job="pm"'), '3 time order');
assert(kept[0].time === '16:00' && kept[1].time === '09:00', '3 times stay');
assert(kept[0].stack_order === 0 && kept[1].stack_order === 1, '3 stored slots stay');
const gapped = [
  job('g-am', { time: '09:00', stack_order: 0 }),
  job('g-pm', { time: '16:00', stack_order: 2 }),
];
const gapPlan = assignOpeningSlots(gapped, { day_slots: 5 });
assert(gapPlan.patches.length === 0 && gapPlan.daySlots == null, '3 matching slots stay');
const gapHtml = rosterCellHtml(gapped, gapped, date, team, 'week', gapped, date);
assert(gapHtml.indexOf('data-job="g-am"') < gapHtml.indexOf('data-empty-slot') && gapHtml.indexOf('data-empty-slot') < gapHtml.indexOf('data-job="g-pm"'), '3 gap stays between the times');
const earlyEmpty = [job('only', { time: '16:00', stack_order: 2 })];
const earlyHtml = rosterCellHtml(earlyEmpty, earlyEmpty, date, team, 'week', earlyEmpty, date);
assert(earlyHtml.indexOf('data-empty-slot') !== -1 && earlyHtml.indexOf('data-empty-slot') < earlyHtml.indexOf('data-job="only"'), '3 empty early slot stays');
const orderedSlots = [job('nine', { time: '09:00', stack_order: 0 }), null, job('eleven', { time: '11:00', stack_order: 2 })];
assert(clockOrderMove(orderedSlots) == null, '3 in-order day is not moved');
const broken = [null, job('late-above', { time: '14:00', stack_order: 1 }), job('early-below', { time: '10:00', stack_order: 2 })];
const moved = clockOrderMove(broken);
assert(moved && moved.job_id === 'early-below' && moved.stack_order === 0, '3 moves into the empty slot ' + JSON.stringify(moved));
assert(broken[2].stack_order === 2, '3 the check does not write');
rememberPlacement('early-below', 2);
assert(clockOrderMove(broken) == null, '3 a job just placed stays');
const stuck = [job('pm2', { time: '16:00', stack_order: 0 }), job('am2', { time: '09:00', stack_order: 1 }), null];
assert(clockOrderMove(stuck) == null, '3 no empty slot keeps clock order');
print('ok 3 time order wins on paint, and a breaking check still moves once');

const seven = [];
for (let i = 0; i < 7; i += 1) seven.push(job('j' + i, { time: '09:0' + Math.min(i, 5) }));
const sevenPlan = assignOpeningSlots(seven, null);
assert(sevenPlan.daySlots === 7, '4 count ' + sevenPlan.daySlots);
assert(sevenPlan.patches.length === 7, '4 every job');
print('ok 4 more than five jobs widens the row');

const parked = job('parked', { time: '09:00' });
const fixed = job('fixed', { time: '16:00', stack_order: 0 });
const gap = job('gap', { time: '11:00', stack_order: 2 });
const mixed = assignOpeningSlots([parked, fixed, gap], { day_slots: 5 });
const mixedById = {};
mixed.patches.forEach((p) => { mixedById[p.job_id] = p.stack_order; });
assert(mixedById.parked === 0 && mixedById.fixed === 3 && mixedById.gap == null, '5 time order ' + JSON.stringify(mixed.patches));
assert(mixed.daySlots == null, '5 stored 5 already fits');
assert(fixed.stack_order === 0 && gap.stack_order === 2 && parked.stack_order == null, '5 stored slots stay');
const mixJobs = [parked, fixed, gap];
const mixHtml = rosterCellHtml(mixJobs, mixJobs, date, team, 'week', mixJobs, date);
assert(mixHtml.indexOf('data-job="parked"') < mixHtml.indexOf('data-job="gap"') && mixHtml.indexOf('data-job="gap"') < mixHtml.indexOf('data-job="fixed"'), '5 draw order');
print('ok 5 a later stored slot does not stay above an earlier job');

assert(slotFloor([], date, team) === 1, '6 empty floor');
assert(slotFloor(kept, date, team) === 2, '6 occupied floor');
const oneNote = [crew({ day_slots: 1 })];
const oneHtml = rosterCellHtml(oneNote, oneNote, date, team, 'week', oneNote, date);
assert((oneHtml.match(/data-empty-slot/g) || []).length === 1, '6 one slot');
const removeAt = oneHtml.indexOf('data-remove-slot');
const removeTag = oneHtml.slice(removeAt, oneHtml.indexOf('>', removeAt));
assert(removeTag.indexOf('disabled') !== -1, '6 minus stays when the only slot is empty of jobs but at the minimum');
const fullNote = [crew({ day_slots: 24 })];
const fullHtml = rosterCellHtml(fullNote, fullNote, date, team, 'day', fullNote, date);
assert((fullHtml.match(/data-empty-slot/g) || []).length === 24, '6 day 24');
const addAt = fullHtml.indexOf('data-add-slot');
const addTag = fullHtml.slice(addAt, fullHtml.indexOf('>', addAt));
assert(addTag.indexOf('disabled') !== -1, '6 plus stops at 24');
assert(fullHtml.indexOf('data-add-slot') < fullHtml.indexOf('job-chips'), '6 plus sits in the header');
print('ok 6 remove stops at 1 and add stops at 24');

const inverted = [
  job('pm', { time: '16:00', stack_order: 0 }),
  job('am', { time: '09:00', stack_order: 2 }),
];
const chrono = chronoStackOrders(inverted);
assert(chrono.length === 2 && chrono[0].job_id === 'am' && chrono[0].stack_order === 0, '7 earliest is 0');
assert(chrono[1].job_id === 'pm' && chrono[1].stack_order === 1, '7 next is 1');
assert(!('time' in chrono[0]), '7 order has no time');
assert(inverted[0].time === '16:00' && inverted[0].stack_order === 0, '7 stored job stays');
assert(inverted[1].time === '09:00' && inverted[1].stack_order === 2, '7 the sort does not write');
const chronoWrites = chronoStackWrites(inverted);
assert(chronoWrites.length === 2, '7 both old slots are replaced');
const packed = inverted.map((row) => {
  const next = chrono.find((item) => item.job_id === row.job_id);
  return { ...row, stack_order: next.stack_order };
});
const packedHtml = rosterCellHtml(packed, packed, date, team, 'week', [{ day_slots: 5 }, ...packed], date);
assert(packedHtml.indexOf('data-job="am"') < packedHtml.indexOf('data-job="pm"'), '7 time order');
assert(packedHtml.indexOf('data-job="pm"') < packedHtml.indexOf('data-empty-slot'), '7 blanks follow the last job');
const already = [
  job('nine', { time: '09:00', stack_order: 0 }),
  job('four', { time: '16:00', stack_order: 1 }),
];
assert(chronoStackWrites(already).length === 0, '7 a day already in time order is not written');
const lone = [job('late-only', { time: '16:00', stack_order: 2 })];
const loneWrites = chronoStackWrites(lone);
assert(loneWrites.length === 1 && loneWrites[0].stack_order === 0, '7 a late stored slot becomes 0');
assert(lone[0].time === '16:00' && lone[0].stack_order === 2, '7 the late job is not mutated');
print('ok 7 stack order follows the earliest time and blanks follow');

print('ok slot-row cases');
