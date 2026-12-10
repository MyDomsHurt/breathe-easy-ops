import { rosterCellHtml } from './board.js';
import { addJob, getJob, initStore, updateJob } from './store.js?v=18';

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
assert(appSrc.indexOf("from './booking.js?v=96'") !== -1, '1 booking cache');
assert(html.indexOf('js/app.js?v=202') !== -1, '1 app cache');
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

print('ok time-change cases');
