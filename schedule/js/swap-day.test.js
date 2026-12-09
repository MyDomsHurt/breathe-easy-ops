import { cardMenuHtml, dayMenuHtml, swapTeamDay } from './booking.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, name, './' + name, '../' + name, 'schedule/' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const card = cardMenuHtml(
  { team_lead: 'Josh', date: '2026-12-10', status: 'confirmed' },
  [],
);
assert(card.indexOf('Swap day') === -1, '1 the card menu has no Swap day');
const moveAt = card.indexOf('data-card-act="move"');
const markAt = card.indexOf('data-card-act="mark"');
const tentativeAt = card.indexOf('data-card-act="tentative"');
const ghostAt = card.indexOf('data-card-act="ghost"');
const flagsAt = card.indexOf('card-menu-flags');
const earlyAt = card.indexOf('>Early start<');
const earlyFinishAt = card.indexOf('>Early finish<');
const lateAt = card.indexOf('>Late start<');
const lateFinishAt = card.indexOf('>Late finish<');
const collabAt = card.indexOf('>Collab<');
const cancelAt = card.indexOf('data-card-act="cancel"');
assert(moveAt !== -1 && card.indexOf('>Reschedule<') !== -1, '1 Reschedule');
assert(markAt !== -1 && card.indexOf('Flag to Reschedule') !== -1, '1 Flag to Reschedule');
assert(tentativeAt !== -1 && card.indexOf('Tentative') !== -1, '1 Tentative');
assert(ghostAt !== -1 && card.indexOf('Create ghost appointment') !== -1, '1 Create ghost appointment');
assert(moveAt < markAt && markAt < tentativeAt && tentativeAt < ghostAt && ghostAt < flagsAt, '1 card actions stay in order');
assert(flagsAt < earlyAt && earlyAt < earlyFinishAt && earlyFinishAt < lateAt && lateAt < lateFinishAt && lateFinishAt < collabAt && collabAt < cancelAt, '1 flags stay before Cancel');
const menu = dayMenuHtml('Josh', ['Josh', 'Matthew', 'Nick']);
assert(menu.indexOf('>Swap day<') !== -1, '1 the day menu shows Swap day');
assert(menu.indexOf('Reschedule') === -1 && menu.indexOf('Cancel') === -1 && menu.indexOf('Create ghost appointment') === -1, '1 the day menu shows only Swap day');
assert(menu.indexOf('Early start') === -1 && menu.indexOf('Collab') === -1, '1 the day menu has no flags');
assert(menu.indexOf('data-team="Matthew"') !== -1 && menu.indexOf('data-team="Nick"') !== -1, '1 other teams');
assert(menu.indexOf('data-team="Josh"') === -1, '1 the same team is not listed');
assert(menu.indexOf('card-menu-swap" hidden') !== -1, '1 the team list starts closed');
print('ok 1 swap item');

const updates = [];
const adds = [];
const removes = [];
const jobs = [
  { job_id: 'a1', date: '2026-12-10', team_lead: 'Josh', client_name: 'Ada', status: 'confirmed', time: '09:00', notes: 'keep', payment: 'FPS', collab: true, team_members: 'Josh + James' },
  { job_id: 'b1', date: '2026-12-10', team_lead: 'Matthew', client_name: 'Bo', status: 'tentative', time: '11:00', ghost: true, ghost_of: 'x', job_type: 'return', is_return: true, team_members: 'Matthew + Ken' },
  { job_id: 'c1', date: '2026-12-11', team_lead: 'Josh', client_name: 'Stay' },
  { job_id: 'd1', date: '2026-12-10', team_lead: 'Nick', client_name: 'Other' },
  { job_id: 'gone', date: '2026-12-10', team_lead: 'Josh', deleted: true, client_name: 'Deleted' },
  { job_id: 'crew-2026-12-10-josh', date: '2026-12-10', team_lead: 'Josh', source: 'team-day-crew', lunch: '13:00', team_members: 'Josh + James' },
  { job_id: 'crew-2026-12-10-matthew', date: '2026-12-10', team_lead: 'Matthew', source: 'team-day-crew', lunch: '12:30', team_members: 'Matthew + Ken' },
];
const io = {
  allJobs: () => jobs,
  updateJob: (id, patch) => {
    updates.push({ id, patch });
    return { job_id: id, ...patch };
  },
  addJob: (input) => {
    adds.push(input);
    return input;
  },
  removeJob: (id) => {
    removes.push(id);
  },
};
const result = swapTeamDay('2026-12-10', 'Josh', 'Matthew', io);
assert(result.teamA === 'Josh' && result.teamB === 'Matthew', '2 names');
const ada = updates.find((row) => row.id === 'a1');
const bo = updates.find((row) => row.id === 'b1');
assert(ada && ada.patch.team_lead === 'Matthew' && ada.patch.team_members === 'Josh + James', '2 Josh jobs move to Matthew');
assert(ada.patch.client_name === undefined && ada.patch.notes === undefined && ada.patch.payment === undefined && ada.patch.collab === undefined && ada.patch.time === undefined, '2 other fields stay');
assert(bo && bo.patch.team_lead === 'Josh' && bo.patch.ghost === undefined && bo.patch.is_return === undefined, '2 Matthew jobs move to Josh');
assert(!updates.find((row) => row.id === 'c1' || row.id === 'd1' || row.id === 'gone'), '2 other days, teams, and deleted jobs stay');
const joshNote = updates.find((row) => row.id === 'crew-2026-12-10-josh');
const mattNote = updates.find((row) => row.id === 'crew-2026-12-10-matthew');
assert(joshNote && joshNote.patch.lunch === '12:30' && joshNote.patch.team_lead === 'Josh', '2 lunch moves onto Josh');
assert(mattNote && mattNote.patch.lunch === '13:00' && mattNote.patch.team_lead === 'Matthew', '2 lunch moves onto Matthew');
assert(adds.length === 0 && removes.length === 0, '2 both notes are rewritten in place');
print('ok 2 both columns swap');

updates.length = 0;
const only = jobs.filter((job) => job.job_id !== 'crew-2026-12-10-matthew');
swapTeamDay('2026-12-10', 'Josh', 'Matthew', { ...io, allJobs: () => only });
assert(adds.length === 1 && adds[0].job_id === 'crew-2026-12-10-matthew' && adds[0].lunch === '13:00', '3 a one-sided lunch moves');
assert(removes.length === 1 && removes[0] === 'crew-2026-12-10-josh', '3 the old lunch note leaves');
assert(swapTeamDay('2026-12-10', 'Josh', 'Josh', io).error === 'missing', '3 the same team does not swap');
print('ok 3 one-sided day');

const appSrc = readSrc('app.js');
assert(appSrc.indexOf('function dayMenuTarget') !== -1, '4 day menu');
assert(appSrc.indexOf('dayMenuHtml') !== -1, '4 day menu html');
assert(appSrc.indexOf("e.clientY, 'day'") !== -1, '4 day right-click opens the day menu');
assert(appSrc.indexOf("kind === 'day'") !== -1, '4 day menu is separate');
assert(appSrc.indexOf(".closest('#boardMount .day-col-team')") !== -1, '4 team header');
assert(appSrc.indexOf(".closest('#boardMount .roster-cell[data-date][data-team]')") !== -1, '4 empty column');
assert(appSrc.indexOf("showSwapLine('Swapped ' + from + ' and ' + to + ' on ' + formatDay(date))") !== -1, '4 confirmation line');
assert(appSrc.indexOf('3000') !== -1, '4 the line waits three seconds');
assert(appSrc.indexOf("from './booking.js?v=90'") !== -1, '4 booking cache');
assert(appSrc.indexOf("from './board.js?v=47'") !== -1, '4 board cache');
print('ok 4 day menu wiring');

print('ok swap-day cases');
