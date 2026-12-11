import { fromScheduleJob } from '../../shared/job.js';
import { boardCardHtml } from './board.js';
import {
  cardMenuHtml,
  createGhostJob,
  ghostHoldLine,
  ghostJobInput,
  jobShowsGhostHold,
  keepLinkedJob,
  keepPatch,
  linkedGhostPartner,
} from './booking.js';
import { formatDay, shortTime } from './utils.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, name, './' + name, '../' + name, 'schedule/' + name, '../' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const src = {
  job_id: '2026-12-10-matthew-orig',
  client_name: 'Ada Lo',
  mobile: '+85261105262',
  phone_cc: '852',
  phone_national: '61105262',
  hubspot_id: '553205351145',
  hubspot_deal_id: 'deal-99',
  deal_id: 'deal-other',
  address: 'Flat F, 16/F, Tower 1, Park Central, 9 Tong Tak Street, Tseung Kwan O (TKO)',
  address_line1: 'Flat F, 16/F, Tower 1, Park Central',
  address_street: '9 Tong Tak Street',
  address_place: 'Tseung Kwan O',
  address_extra: 'walk-up',
  district: 'TKO',
  notes: 'gate code 12',
  notes_long: 'second note',
  amount: 1500,
  job_type: 'cleaning',
  acs: '2S',
  credit_note: 'CN-9',
  collab: true,
  earlyStart: true,
  invoice: 'INV-44',
  receipt: 'RCPT-7',
  payment: 'Paid',
  payment_status: 'PAID',
  status: 'confirmed',
  date: '2026-12-10',
  time: '13:00',
  team_lead: 'Matthew',
  team_members: 'Matthew, Josh',
  stack_order: 1,
  source: 'sheet',
  created_at: '2026-12-01T00:00:00.000Z',
  created_by: 'jeff',
  changes: [{ at: '2026-12-01T00:00:00.000Z', by: 'jeff', action: 'created', diffs: [] }],
  deleted: false,
  cancelled: false,
  week: 50,
  month: 12,
};

const raw = ghostJobInput(src, { date: '2026-12-11', team: 'Nick', slot: 2 });
assert(raw.job_id && raw.job_id !== src.job_id, '1 new job id');
assert(raw.job_id.indexOf('2026-12-11') === 0, '1 id uses the new date');
assert(raw.ghost === true, '1 ghost flag');
assert(raw.ghost_of === src.job_id, '1 links to the original');
assert(raw.status === 'tentative', '1 tentative');
assert(raw.client_name === 'Ada Lo', '1 client');
assert(raw.mobile === '+85261105262', '1 phone');
assert(raw.phone_cc === '852' && raw.phone_national === '61105262', '1 phone parts');
assert(raw.hubspot_id === '553205351145', '1 contact id is copied');
assert(raw.address === src.address, '1 address');
assert(raw.address_street === '9 Tong Tak Street', '1 street');
assert(raw.notes === 'gate code 12' && raw.notes_long === 'second note', '1 notes');
assert(raw.amount === 1500, '1 amount');
assert(raw.job_type === 'cleaning', '1 type');
assert(raw.acs === '2S', '1 acs');
assert(raw.credit_note === 'CN-9', '1 credit note');
assert(raw.collab === true && raw.earlyStart === true, '1 flags');
assert(raw.date === '2026-12-11' && raw.team_lead === 'Nick', '1 placement');
assert(raw.time === '13:00', '1 time stays');
assert(raw.stack_order === 2, '1 slot');
assert(raw.invoice === '' && raw.receipt === '' && raw.payment === '' && raw.payment_status === '', '1 commercial blanks');
assert(!('hubspot_deal_id' in raw) && !('deal_id' in raw), '1 deal ids omitted');
assert(!('source' in raw), '1 source omitted');
assert(!('created_at' in raw) && !('changes' in raw) && !('team_members' in raw), '1 audit and crew omitted');
assert(!('week' in raw) && !('deleted' in raw), '1 derived fields omitted');
print('ok 1 ghost copy drops deal, invoice, receipt, and payment');

const stored = fromScheduleJob(raw);
assert(stored.ghost === true && stored.ghost_of === src.job_id, '2 store keeps the link');
assert(stored.status === 'tentative', '2 store status');
assert(stored.invoice == null && stored.receipt == null && stored.payment == null, '2 store drops blank commercial');
assert(stored.payment_status == null, '2 store drops payment status');
assert(stored.hubspot_id === '553205351145', '2 store keeps the contact');
assert(stored.hubspot_deal_id == null && stored.deal_id == null, '2 store has no deal id');
assert(stored.credit_note === 'CN-9', '2 store keeps the credit note');
assert(stored.client_name === 'Ada Lo' && stored.amount === 1500, '2 store keeps booking fields');
assert(stored.source == null, '2 normalize leaves source empty until the store stamps local');
print('ok 2 canonical job keeps ghost and drops payment');

const added = [];
const created = createGhostJob(src.job_id, { date: '2026-12-12', team: 'Tiago', slot: null }, {
  getJob(id) { return id === src.job_id ? src : null; },
  allJobs() { return [src]; },
  canPlaceJobOnTeamDay() { return true; },
  firstEmptySlotIndex() { return 4; },
  addJob(input) {
    added.push(input);
    return fromScheduleJob(input);
  },
});
assert(added.length === 1, '3 one add');
assert(added[0].stack_order === 4, '3 empty slot ' + added[0].stack_order);
assert(added[0].team_lead === 'Tiago' && added[0].date === '2026-12-12', '3 dest');
assert(added[0].time === '13:00', '3 time stays on create');
assert(created.job && created.job.ghost === true, '3 created job is a ghost');
assert(created.job.job_id !== src.job_id, '3 created id');

let blocked = 0;
const closed = createGhostJob(src.job_id, { date: '2026-12-13', team: 'Nick' }, {
  getJob(id) { return id === src.job_id ? src : null; },
  allJobs() { return [src]; },
  canPlaceJobOnTeamDay() { return false; },
  addJob() { blocked += 1; return null; },
});
assert(closed.error === 'That day is closed', '3 closed day');
assert(blocked === 0, '3 closed day does not write');
const missing = createGhostJob('nope', { date: '2026-12-13', team: 'Nick' }, {
  getJob() { return null; },
  allJobs() { return []; },
  canPlaceJobOnTeamDay() { return true; },
  addJob() { blocked += 1; return null; },
});
assert(missing.error === 'missing' && blocked === 0, '3 missing source does not write');
print('ok 3 create writes one new job and skips a closed day');

const ghost = {
  job_id: 'ghost-1',
  client_name: 'Ada Lo',
  ghost: true,
  ghost_of: src.job_id,
  status: 'tentative',
  date: '2026-12-11',
  time: '13:00',
  team_lead: 'Nick',
  invoice: '',
  receipt: null,
  payment: '',
  payment_status: '',
  credit_note: '',
  amount: null,
  hubspot_deal_id: '',
  deleted: false,
};
const gone = {
  job_id: 'ghost-old',
  ghost: true,
  ghost_of: src.job_id,
  deleted: true,
  client_name: 'Ada Lo',
};
const otherJob = { job_id: 'other', client_name: 'Ben', deleted: false };
const jobs = [src, ghost, gone, otherJob];
assert(linkedGhostPartner(src, jobs).job_id === 'ghost-1', '4 original finds the hold');
assert(linkedGhostPartner(ghost, jobs).job_id === src.job_id, '4 hold finds the original');
assert(linkedGhostPartner(otherJob, jobs) == null, '4 unlinked job has no partner');
assert(linkedGhostPartner({ job_id: 'solo', ghost: true, ghost_of: 'missing' }, jobs) == null, '4 missing original has no partner');
print('ok 4 partner lookup skips a deleted hold');

const keepGhost = keepPatch(ghost, src);
assert(keepGhost.ghost === false && keepGhost.ghost_of === '', '5 clear the hold flag');
assert(keepGhost.invoice === 'INV-44', '5 copies a missing invoice');
assert(keepGhost.receipt === 'RCPT-7' && keepGhost.payment === 'Paid', '5 copies receipt and payment');
assert(keepGhost.payment_status === 'PAID', '5 copies payment status');
assert(keepGhost.credit_note === 'CN-9', '5 copies a missing credit note');
assert(keepGhost.amount === 1500, '5 copies a missing amount');
assert(keepGhost.hubspot_deal_id === 'deal-99', '5 copies a missing deal id');
assert(!('hubspot_id' in keepGhost), '5 does not treat the contact id as a deal');
assert(!('client_name' in keepGhost) && !('notes' in keepGhost), '5 does not rewrite booking fields');

const keepOriginal = keepPatch(src, ghost);
assert(keepOriginal.ghost === false && keepOriginal.ghost_of === '', '5 original link clears');
assert(!('invoice' in keepOriginal), '5 filled invoice stays');
assert(!('hubspot_deal_id' in keepOriginal), '5 filled deal id stays');
print('ok 5 keep copies only missing commercial fields');

const book = {};
book[src.job_id] = Object.assign({}, src);
book[ghost.job_id] = Object.assign({}, ghost, { invoice: '', hubspot_deal_id: '' });
book[otherJob.job_id] = Object.assign({}, otherJob);
const updated = [];
const removed = [];
const kept = keepLinkedJob(ghost.job_id, {
  getJob(id) { return book[id] || null; },
  allJobs() { return Object.keys(book).map((id) => book[id]); },
  updateJob(id, patch) {
    updated.push(id);
    book[id] = Object.assign({}, book[id], patch);
    return book[id];
  },
  removeJob(id) {
    removed.push(id);
    delete book[id];
  },
});
assert(updated.length === 1 && updated[0] === ghost.job_id, '6 only the clicked job is updated');
assert(removed.length === 1 && removed[0] === src.job_id, '6 the other job is deleted');
assert(book[ghost.job_id].ghost === false && book[ghost.job_id].ghost_of === '', '6 hold flag cleared');
assert(book[ghost.job_id].invoice === 'INV-44' && book[ghost.job_id].hubspot_deal_id === 'deal-99', '6 commercial fields copied onto the hold');
assert(book[otherJob.job_id].client_name === 'Ben', '6 a third job stays');
assert(kept.removedId === src.job_id, '6 removed id');

const book2 = {};
book2[src.job_id] = Object.assign({}, src, { ghost: false, ghost_of: '' });
book2[ghost.job_id] = Object.assign({}, ghost);
const updated2 = [];
const removed2 = [];
keepLinkedJob(src.job_id, {
  getJob(id) { return book2[id] || null; },
  allJobs() { return Object.keys(book2).map((id) => book2[id]); },
  updateJob(id, patch) {
    updated2.push({ id, patch });
    book2[id] = Object.assign({}, book2[id], patch);
    return book2[id];
  },
  removeJob(id) {
    removed2.push(id);
    delete book2[id];
  },
});
assert(updated2.length === 1 && updated2[0].id === src.job_id, '6 keeping the original updates only that job');
assert(!('invoice' in updated2[0].patch), '6 original invoice is not rewritten');
assert(removed2.length === 1 && removed2[0] === ghost.job_id, '6 keeping the original deletes the hold');
print('ok 6 keep deletes the other linked job only');

const plainMenu = cardMenuHtml(otherJob, jobs);
assert(plainMenu.indexOf('Create ghost appointment') !== -1, '7 menu offers a ghost');
assert(plainMenu.indexOf('Keep this one') === -1, '7 unlinked menu has no keep');
assert(plainMenu.indexOf('Reschedule') !== -1, '7 reschedule stays');
const linkedMenu = cardMenuHtml(ghost, jobs);
assert(linkedMenu.indexOf('Keep this one') !== -1, '7 linked menu offers keep');
assert(linkedMenu.indexOf('data-card-act="keep"') !== -1, '7 keep act');
assert(linkedMenu.indexOf('data-card-act="ghost"') !== -1, '7 ghost act');
print('ok 7 menu items');

const when = formatDay('2026-12-10') + ' ' + shortTime({ time: '13:00' });
assert(ghostHoldLine(ghost, src) === 'Hold for Ada Lo. Original is ' + when + '.', '8 hold line ' + ghostHoldLine(ghost, src));
assert(ghostHoldLine(ghost, null) === 'Hold for Ada Lo. Original is —.', '8 missing original');
assert(ghostHoldLine(src, ghost) === '', '8 a normal job has no hold line');
print('ok 8 drawer hold line');

const card = boardCardHtml(ghost, false, true);
assert(card.indexOf('is-ghost') !== -1, '9 ghost class');
assert(card.indexOf('>HOLD<') !== -1, '9 HOLD mark');
assert(card.indexOf('is-tentative') !== -1, '9 ghost is also tentative');
const pair = [src, ghost];
assert(jobShowsGhostHold(src, pair) === true, '9 original is linked');
assert(jobShowsGhostHold(ghost, pair) === true, '9 ghost is linked');
assert(jobShowsGhostHold(otherJob, pair) === false, '9 a third job is not a hold');
const originalCard = boardCardHtml(src, false, true, pair);
assert(originalCard.indexOf('is-ghost') !== -1 && originalCard.indexOf('>HOLD<') !== -1, '9 original card shows the hold');
const plainCard = boardCardHtml(Object.assign({}, src, { status: 'tentative' }), false, true, [src]);
assert(plainCard.indexOf('is-ghost') === -1 && plainCard.indexOf('HOLD') === -1, '9 a tentative card is not a hold');
print('ok 9 ghost card');

const bookingSrc = readSrc('booking.js');
const appSrc = readSrc('app.js');
const boardSrc = readSrc('board.js');
const css = readSrc('../css/app.css');
const html = readSrc('../index.html');
const commitAt = bookingSrc.indexOf('export function commitBooking');
const commitBody = bookingSrc.slice(commitAt, bookingSrc.indexOf('export function save'));
assert(commitBody.indexOf('ghost') === -1, '10 save does not mention ghost');
const finAt = appSrc.indexOf('function finishRescheduleMove');
const finBody = appSrc.slice(finAt, appSrc.indexOf('function closeGhostPopup'));
assert(finBody.indexOf('ghost') === -1, '10 reschedule move stays off the ghost path');
assert(finBody.indexOf('placeJobInSlot') !== -1, '10 reschedule still places the same job');
const clickAt = appSrc.indexOf('if (target) openRescheduleConfirm(target);');
assert(clickAt !== -1, '10 reschedule confirm stays');
const ghostClick = appSrc.indexOf('if (target) openGhostConfirm(target);');
assert(ghostClick > clickAt, '10 ghost confirm is its own branch');
assert(appSrc.indexOf('if (rescheduleMode || ghostMode)') !== -1, '10 drag waits while a hold is being placed');
const cancelAt = appSrc.indexOf("pop.querySelector('#keepPopCancel')");
const cancelBody = appSrc.slice(cancelAt, appSrc.indexOf("pop.querySelector('#keepPopConfirm')"));
assert(cancelBody.indexOf('keepLinkedJob') === -1 && cancelBody.indexOf('removeJob') === -1, '10 keep cancel does not write');
assert(appSrc.indexOf('Hold ${client} on ${date} with ${team}? Time stays ${time}.') !== -1, '10 placement confirm');
assert(appSrc.indexOf('will be deleted.') !== -1, '10 keep names the delete');
const orange = css.indexOf('#viewBoard.is-reschedule #boardMount .board-wrap');
const orangeBody = css.slice(orange, css.indexOf('#viewBoard.is-reschedule #boardMount .roster-cell'));
assert(orangeBody.indexOf('#fff7ed') !== -1 && orangeBody.indexOf('#fdba74') !== -1, '10 orange board tint stays');
assert(orangeBody.indexOf('#eff6ff') === -1, '10 orange rule is not blue');
assert(css.indexOf('background: #ffedd5') !== -1 && css.indexOf('#ea580c') !== -1, '10 orange cell stays');
const blue = css.indexOf('#viewBoard.is-ghost-place #boardMount .board-wrap');
const blueBody = css.slice(blue, blue + 220);
assert(blueBody.indexOf('#eff6ff') !== -1 && blueBody.indexOf('#93c5fd') !== -1, '10 blue board tint');
const cellAt = css.indexOf('#viewBoard.is-ghost-place #boardMount .roster-cell.is-ghost-place');
const cellBody = css.slice(cellAt, cellAt + 180);
assert(cellBody.indexOf('#dbeafe') !== -1 && cellBody.indexOf('#2563eb') !== -1, '10 blue cell');
assert(css.indexOf('#viewBoard.is-ghost-place #boardMount .roster-cell.is-full:not(.is-ghost-place)') !== -1, '10 closed days stay grey');
assert(css.indexOf('background: #e8eef3') !== -1, '10 grey stays');
assert(boardSrc.indexOf('is-ghost') !== -1 && boardSrc.indexOf('>HOLD<') !== -1, '10 card source');
const ghostYellow = css.slice(css.indexOf('.job-card.job-card-detailed.is-ghost.is-tentative,'), css.indexOf('.job-card.job-card-detailed.is-ghost,'));
assert(ghostYellow.indexOf('background: #fef08a') !== -1, '10 ghost timeslot uses the soft yellow');
const ghostRing = css.slice(css.indexOf('.job-card.job-card-detailed.is-ghost,'), css.indexOf('.job-card .ghost-hold'));
assert(ghostRing.indexOf('outline: 2px solid #9aafc2') !== -1, '10 both ghost cards share the ring');
assert(ghostRing.indexOf('background: #fef08a') !== -1, '10 both ghost cards share the yellow');
assert(ghostRing.indexOf('dashed') === -1, '10 the ring is solid');
const tentCard = css.slice(css.indexOf('.job-card.job-card-detailed.is-tentative {'), css.indexOf('.job-card-detailed .compact-row'));
assert(tentCard.indexOf('background: #fef08a') !== -1 && tentCard.indexOf('color: #713f12') !== -1, '10 tentative yellow is soft');
assert(tentCard.indexOf('padding:') === -1, '10 tentative padding stays');
const strip = css.slice(css.indexOf('.time-strip-seg.is-early-start'), css.indexOf('.job-card.job-card-detailed:hover'));
assert(strip.indexOf('#6fcf97') !== -1 && strip.indexOf('#8a7a72') !== -1, '10 status strip stays');
const deposit = css.slice(css.indexOf('.compact-pay.is-deposit'), css.indexOf('.compact-pay.is-invoice'));
assert(deposit.indexOf('background: #fbcfe8') !== -1 && deposit.indexOf('color: #9d174d') !== -1, '10 deposit is pink');
const invoice = css.slice(css.indexOf('.compact-pay.is-invoice'), css.indexOf('.week-cell .job-card.job-card-detailed {'));
assert(invoice.indexOf('#FFFF00') !== -1, '10 invoice yellow stays');
assert(invoice.indexOf('#fbcfe8') === -1, '10 invoice stays yellow');
assert(appSrc.indexOf("from './booking.js?v=97'") !== -1, '10 booking cache');
assert(appSrc.indexOf("from './board.js?v=64'") !== -1, '10 board cache');
assert(boardSrc.indexOf("from './booking.js?v=97'") !== -1, '10 board uses the same booking module');
assert(html.indexOf('js/app.js?v=205') !== -1, '10 app cache');
assert(html.indexOf('css/app.css?v=146') !== -1, '10 css cache');
const pulseCss = css.slice(css.indexOf('@keyframes be-job-pulse'), css.indexOf('.chip-top, .card-top'));
assert(pulseCss.indexOf('drop-shadow') !== -1 && pulseCss.indexOf('59, 130, 246') !== -1, '10 pulse is a soft blue glow');
assert(pulseCss.indexOf('background:') === -1 && pulseCss.indexOf('color:') === -1, '10 pulse does not restyle the card');
assert(boardSrc.indexOf('const PULSE_MS = 20000') !== -1, '10 pulse still fades after 20 seconds');
print('ok 10 reschedule tint, save, and cache stay apart from the hold');

print('ok ghost-hold cases');
