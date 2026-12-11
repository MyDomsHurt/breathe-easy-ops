import { pulseRemaining, rosterCellHtml } from './board.js';
import { swapTeamDay, toggleJobTimeFlag } from './booking.js';
import { addJob, getJob, initStore, placeJobInSlot, updateJob } from './store.js?v=19';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, 'schedule/' + name, name, './' + name, '../' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const booking = readSrc('booking.js');
const appSrc = readSrc('app.js');
const html = readSrc('index.html');
assert(booking.indexOf('id="timeChangeInput"') !== -1, '1 time change input');
assert(booking.indexOf('id="timeChangeTentative"') !== -1, '1 tentative');
assert(booking.indexOf('id="timeChangeSave"') !== -1, '1 save');
assert(booking.indexOf('id="timeChangeClear"') !== -1, '1 clear');
assert(booking.indexOf('class="when-line"') !== -1, '1 one line');
assert(booking.indexOf('id="saveTentative"') !== -1, '1 bottom tentative stays');
assert(booking.indexOf('id="saveBooking"') !== -1, '1 bottom save stays');
assert(booking.indexOf('Proposed time ${from} was declined') !== -1, '1 decline sentence');
assert(appSrc.indexOf("from './booking.js?v=98'") !== -1, '1 booking cache');
assert(html.indexOf('js/app.js?v=206') !== -1, '1 app cache');
print('ok 1 drawer time change');

const date = '2026-12-15';
const team = 'Josh';
const proposed = [{
  job_id: 'tc',
  date,
  team_lead: team,
  client_name: 'A',
  time: '10:00',
  time_change: '11:30',
  acs: '',
  source: 'test',
  stack_order: 0,
}];
const card = rosterCellHtml(proposed, proposed, date, team, 'week', proposed, date);
assert(card.indexOf('10:00 → 11:30') !== -1, '2 arrow text');
assert(card.indexOf('is-time-change') !== -1, '2 yellow class');
assert(card.indexOf('has-time-change') !== -1, '2 card class');
const plain = [{
  job_id: 'plain',
  date,
  team_lead: team,
  client_name: 'B',
  time: '10:00',
  acs: '',
  source: 'test',
  stack_order: 0,
}];
const plainCard = rosterCellHtml(plain, plain, date, team, 'week', plain, date);
assert(plainCard.indexOf('→') === -1, '2 no arrow without a proposal');
print('ok 2 board 10:00 → 11:30');

await initStore(null);
const created = addJob({
  job_id: 'tc-1',
  date,
  team_lead: team,
  client_name: 'Time Change',
  time: '10:00',
  job_type: 'cleaning',
  status: 'confirmed',
});
assert(created && created.time === '10:00', '3 created');
const tent = updateJob('tc-1', { time_change: '11:30' });
assert(tent && tent.time === '10:00', '3 tentative keeps time');
assert(tent.time_change === '11:30', '3 stores proposal');
assert(!tent.audit_diffs, '3 audit diffs not stored');
const saved = updateJob('tc-1', { time: '11:30', time_change: '' });
assert(saved && saved.time === '11:30', '3 save writes time');
assert(!saved.time_change, '3 save clears proposal');
const saveRow = saved.changes[saved.changes.length - 1];
const timeDiff = (saveRow.diffs || []).find((d) => d.field === 'Time');
assert(timeDiff && timeDiff.from === '10:00' && timeDiff.to === '11:30', '3 log from to ' + JSON.stringify(saveRow && saveRow.diffs));
updateJob('tc-1', { time: '10:00', time_change: '11:30' });
const cleared = updateJob('tc-1', {
  time_change: '',
  audit_diffs: [{ field: 'Time change', from: '11:30', to: 'declined' }],
});
assert(cleared && cleared.time === '10:00', '3 clear keeps time');
assert(!cleared.time_change, '3 clear removes proposal');
assert(!cleared.audit_diffs, '3 clear does not store audit diffs');
const clearRow = cleared.changes[cleared.changes.length - 1];
const decline = (clearRow.diffs || []).find((d) => d.field === 'Time change' && d.to === 'declined');
assert(decline && decline.from === '11:30', '3 decline log');
assert(getJob('tc-1').time === '10:00', '3 stored time');
print('ok 3 tentative save clear');

const pulseDate = '2026-12-16';
const flaggedId = addJob({
  job_id: 'pulse-flag',
  date: pulseDate,
  team_lead: 'Josh',
  client_name: 'Flag',
  time: '09:00',
  notes: 'stay',
  payment: 'Cash',
  status: 'confirmed',
}).job_id;
const flagged = toggleJobTimeFlag(flaggedId, 'earlyStart');
assert(flagged && flagged.earlyStart === true, '4 early start is stored');
assert(flagged.client_name === 'Flag' && flagged.notes === 'stay' && flagged.time === '09:00' && flagged.payment === 'Cash', '4 a flag leaves the other fields');
const flagRow = flagged.changes[flagged.changes.length - 1];
assert(flagRow.action === 'saved', '4 a flag appends a saved change');
assert(pulseRemaining(flagged) > 0, '4 a flag pulses');
assert(pulseRemaining(flagged, Date.parse(flagRow.at) + 19999) > 0, '4 the glow is still on just before 20 seconds');
assert(pulseRemaining(flagged, Date.parse(flagRow.at) + 20000) === 0, '4 the glow ends at 20 seconds');
const marked = updateJob(flaggedId, { needs_reschedule: true });
assert(marked.needs_reschedule === true && marked.earlyStart === true, '4 mark stores the flag');
assert(marked.changes[marked.changes.length - 1].action === 'saved', '4 mark appends a saved change');
assert(pulseRemaining(marked) > 0, '4 mark pulses');
const unmarked = updateJob(flaggedId, { needs_reschedule: false });
assert(unmarked.needs_reschedule === false && unmarked.client_name === 'Flag', '4 unmark clears only that flag');
assert(unmarked.changes[unmarked.changes.length - 1].action === 'saved', '4 unmark appends a saved change');
assert(pulseRemaining(unmarked) > 0, '4 unmark pulses');
const collabOnly = updateJob(flaggedId, { collab: true });
assert(collabOnly.collab === true && collabOnly.notes === 'stay', '4 collab leaves the notes');
assert(collabOnly.changes[collabOnly.changes.length - 1].action === 'saved', '4 a collab write appends a saved change');
assert(pulseRemaining(collabOnly) > 0, '4 a collab write pulses');
const swapDate = '2026-12-18';
addJob({
  job_id: 'pulse-a',
  date: swapDate,
  team_lead: 'Josh',
  client_name: 'Ada',
  time: '10:00',
  notes: 'keep',
  payment: 'Cash',
  team_members: 'Josh + James',
  status: 'confirmed',
});
addJob({
  job_id: 'pulse-b',
  date: swapDate,
  team_lead: 'Matthew',
  client_name: 'Bo',
  time: '11:00',
  status: 'tentative',
  team_members: 'Matthew + Ken',
});
const swapped = swapTeamDay(swapDate, 'Josh', 'Matthew');
assert(swapped && !swapped.error && swapped.moved.length === 2, '4 both jobs move');
swapped.moved.forEach((job) => {
  const row = job.changes[job.changes.length - 1];
  assert(row.action === 'moved', '4 a swap appends moved');
  assert(pulseRemaining(job) > 0, '4 a swapped job pulses');
});
const ada = getJob('pulse-a');
const bo = getJob('pulse-b');
assert(ada.team_lead === 'Matthew' && ada.team_members === 'Josh + James' && ada.notes === 'keep' && ada.payment === 'Cash' && ada.client_name === 'Ada', '4 swap leaves Ada’s fields');
assert(bo.team_lead === 'Josh' && bo.team_members === 'Matthew + Ken' && bo.status === 'tentative' && bo.client_name === 'Bo', '4 swap leaves Bo’s fields');
addJob({
  job_id: 'pulse-drag',
  date: '2026-12-17',
  team_lead: 'Josh',
  client_name: 'Drag',
  time: '09:00',
  status: 'confirmed',
  stack_order: 0,
});
addJob({
  job_id: 'pulse-stay',
  date: '2026-12-17',
  team_lead: 'Nick',
  client_name: 'Stay',
  time: '10:00',
  status: 'confirmed',
  stack_order: 0,
});
const stayChanges = getJob('pulse-stay').changes.length;
const dragged = placeJobInSlot('pulse-drag', '2026-12-17', 'Nick', 0);
assert(dragged && dragged.team_lead === 'Nick', '4 drag moves the job');
assert(dragged.changes[dragged.changes.length - 1].action === 'moved', '4 drag still appends moved');
assert(pulseRemaining(dragged) > 0, '4 drag still pulses');
assert(getJob('pulse-stay').changes.length === stayChanges, '4 a stack shift does not add a pulse entry');
assert(getJob('pulse-stay').client_name === 'Stay', '4 the other job stays');
print('ok 4 pulse on save, flags, swap, and drag');

print('ok time-change cases');
