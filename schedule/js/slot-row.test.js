import { rosterCellHtml } from './board.js';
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

const early = job('early', { time: '09:00', stack_order: 0 });
const late = job('late', { time: '16:00', stack_order: 1 });
const html = rosterCellHtml([late, early], [late, early], date, team, 'week', [late, early], date);
assert(html.indexOf('data-job="early"') < html.indexOf('data-job="late"'), '2 draw order');
assert(html.indexOf('data-job="late"') < html.indexOf('data-empty-slot'), '2 blanks after the jobs');
assert(html.indexOf('week-hole') === -1, '2 no week hole');
assert(early.time === '09:00' && early.stack_order === 0 && late.stack_order === 1, '2 paint does not write the job');
const afternoon = job('aft', { time: '15:00', stack_order: 0 });
const aftHtml = rosterCellHtml([afternoon], [afternoon], date, team, 'week', [afternoon], date);
assert(aftHtml.indexOf('data-job="aft"') < aftHtml.indexOf('data-empty-slot'), '2 15:00 is first and blanks follow');
assert(afternoon.time === '15:00' && afternoon.stack_order === 0, '2 15:00 stays stored');
const loose = job('loose', { time: '11:00' });
const looseHtml = rosterCellHtml([loose], [loose], date, team, 'week', [loose], date);
assert(looseHtml.indexOf('data-job="loose"') === -1, '2 a job with no slot is not placed');
assert(loose.time === '11:00' && loose.stack_order == null, '2 no slot is not written');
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
assert(paintBody.indexOf('writeJob') === -1, '2 paint does not write a job record');
assert(appSrc.indexOf('function settlePlacedDay') === -1, '2 settle is gone');
assert(appSrc.indexOf('settlePlacedDay') === -1, '2 nothing settles a slot');
assert(appSrc.indexOf('writeOpeningSlots') === -1, '2 app does not write opening slots');
assert(appSrc.indexOf('rewriteVisibleStackOrders') === -1, '2 launch does not rewrite stack order');
assert(appSrc.indexOf('chronoStackWrites') === -1, '2 app does not queue a stack rewrite');
assert(boardSrc.indexOf('chronoStackOrders') === -1 && boardSrc.indexOf('chronoStackWrites') === -1, '2 the rewrite helper is gone');
assert(boardSrc.indexOf('function visualClockJobs') === -1, '2 time sort is gone');
assert(boardSrc.indexOf('assignOpeningSlots') === -1, '2 no visual slot assign');
assert(boardSrc.indexOf('clockOrderMove') === -1, '2 no clock move');
assert(boardSrc.indexOf('rememberPlacement') === -1, '2 no remembered slot');
assert(boardSrc.indexOf('weekHoleHtml') === -1, '2 no week hole');
assert(boardSrc.indexOf('week-hole') === -1, '2 no week hole markup');
const paintFn = appSrc.slice(appSrc.indexOf('function paint()'), appSrc.indexOf('function stripJobLink'));
assert(paintFn.indexOf('writeJob') === -1 && paintFn.indexOf('updateJob') === -1, '2 opening the board does not write a job');
assert(paintFn.indexOf('setTeamDaySlots') === -1, '2 opening the board does not write day slots');
print('ok 2 stored slots paint in that order and the blanks follow');

const kept = [
  job('pm', { time: '16:00', stack_order: 0 }),
  job('am', { time: '09:00', stack_order: 1 }),
];
const keptHtml = rosterCellHtml(kept, kept, date, team, 'week', kept, date);
assert(keptHtml.indexOf('data-job="pm"') < keptHtml.indexOf('data-job="am"'), '3 stored order');
assert(keptHtml.indexOf('week-hole') === -1, '3 no week hole');
assert(kept[0].time === '16:00' && kept[1].time === '09:00', '3 times stay');
assert(kept[0].stack_order === 0 && kept[1].stack_order === 1, '3 stored slots stay');
const gapped = [
  job('g-am', { time: '09:00', stack_order: 0 }),
  job('g-pm', { time: '16:00', stack_order: 2 }),
];
const gapHtml = rosterCellHtml(gapped, gapped, date, team, 'week', gapped, date);
assert(gapHtml.indexOf('data-job="g-am"') < gapHtml.indexOf('data-empty-slot') && gapHtml.indexOf('data-empty-slot') < gapHtml.indexOf('data-job="g-pm"'), '3 empty slot stays between stored slots');
assert(gapHtml.indexOf('week-hole') === -1, '3 the gap is a slot');
assert(gapped[0].stack_order === 0 && gapped[1].stack_order === 2, '3 stored slots stay on a gap');
const earlyEmpty = [job('only', { time: '16:00', stack_order: 2 })];
const earlyHtml = rosterCellHtml(earlyEmpty, earlyEmpty, date, team, 'week', earlyEmpty, date);
assert(earlyHtml.indexOf('data-empty-slot') !== -1 && earlyHtml.indexOf('data-empty-slot') < earlyHtml.indexOf('data-job="only"'), '3 empty early slot stays');
assert(earlyEmpty[0].time === '16:00' && earlyEmpty[0].stack_order === 2, '3 early empty does not write');
const twins = [
  job('twin-late', { time: '16:00', stack_order: 0 }),
  job('twin-early', { time: '09:00', stack_order: 0 }),
];
const twinHtml = rosterCellHtml(twins, twins, date, team, 'week', twins, date);
assert(twinHtml.indexOf('data-job="twin-early"') !== -1, '3 first stored job keeps the slot');
assert(twinHtml.indexOf('data-job="twin-late"') === -1, '3 a second job on the same slot is not moved');
assert(twins[0].stack_order === 0 && twins[1].stack_order === 0, '3 the collision does not write');
print('ok 3 stored slots stay, including an empty slot and a collision');

const seven = [];
for (let i = 0; i < 7; i += 1) seven.push(job('j' + i, { time: '09:0' + Math.min(i, 5), stack_order: i }));
const sevenHtml = rosterCellHtml(seven, seven, date, team, 'week', seven, date);
assert((sevenHtml.match(/data-job=/g) || []).length === 7, '4 every job');
assert((sevenHtml.match(/data-empty-slot/g) || []).length === 0, '4 no blank when seven slots are filled');
assert(seven.every((j, i) => j.stack_order === i && j.time === '09:0' + Math.min(i, 5)), '4 times and slots stay');
print('ok 4 a stored slot past five widens the painted row');

const parked = job('parked', { time: '09:00' });
const fixed = job('fixed', { time: '16:00', stack_order: 0 });
const gap = job('gap', { time: '11:00', stack_order: 2 });
assert(fixed.stack_order === 0 && gap.stack_order === 2 && parked.stack_order == null, '5 stored slots stay');
const mixJobs = [parked, fixed, gap];
const mixHtml = rosterCellHtml(mixJobs, mixJobs, date, team, 'week', mixJobs, date);
assert(mixHtml.indexOf('data-job="parked"') === -1, '5 a job with no slot stays off the row');
assert(mixHtml.indexOf('data-job="fixed"') < mixHtml.indexOf('data-empty-slot') && mixHtml.indexOf('data-empty-slot') < mixHtml.indexOf('data-job="gap"'), '5 stored order');
assert(mixHtml.indexOf('week-hole') === -1, '5 no week hole');
assert(fixed.time === '16:00' && gap.time === '11:00' && parked.time === '09:00', '5 times stay');
print('ok 5 a stored slot is the only order');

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

print('ok slot-row cases');
