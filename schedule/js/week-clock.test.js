import { districtBarColor, rosterCellHtml, weekClockJobs } from './board.js';
import { pointerJobUp } from './board-drag.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

const date = '2026-09-22';
const team = 'Josh';

function job(id, time, acs) {
  return {
    job_id: id,
    date,
    team_lead: team,
    client_name: id,
    time,
    acs: acs || '',
    source: 'test',
  };
}

function countClass(html, cls) {
  const re = new RegExp('class="' + cls + '"', 'g');
  return (html.match(re) || []).length;
}

function cssVars(html, name) {
  const re = new RegExp('--' + name + ':(\\d+)px', 'g');
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) out.push(Number(m[1]));
  return out;
}

// 1. 09:00 and 16:00 with no ACS (45 min work) still have one hole.
const latePair = [job('am', '09:00'), job('pm', '16:00')];
const html1 = rosterCellHtml(latePair, latePair, date, team, 'week', latePair, date);
assert(countClass(html1, 'week-hole') === 1, '1 hole count ' + countClass(html1, 'week-hole'));
assert(html1.indexOf('data-job="am"') < html1.indexOf('class="week-hole"'), '1 hole after 09:00');
assert(html1.indexOf('class="week-hole"') < html1.indexOf('data-job="pm"'), '1 hole before 16:00');
assert(html1.indexOf('data-empty-slot') < html1.indexOf('data-job="pm"'), '1 early blanks before 16:00');
assert((html1.match(/data-empty-slot/g) || []).length === 3, '1 three blanks');
print('ok 1 09:00 and 16:00 have one hole');

// 2. 09:00 and 10:00 with no ACS still have no hole (leftover 15).
const packed = [job('nine', '09:00'), job('ten', '10:00')];
const html2 = rosterCellHtml(packed, packed, date, team, 'week', packed, date);
assert(countClass(html2, 'week-hole') === 0, '2 unexpected hole');
assert(html2.indexOf('data-job="nine"') < html2.indexOf('data-job="ten"'), '2 order');
print('ok 2 09:00 and 10:00 have no hole');

// 3. Open day, no jobs → five clickable empty slots, no open-area block.
const html3 = rosterCellHtml([], [], date, team, 'week', [], date);
assert(html3.indexOf('Open') !== -1, '3 Open header');
assert(countClass(html3, 'week-open-area') === 0, '3 open area count');
assert((html3.match(/data-empty-slot/g) || []).length === 5, '3 five slots');
print('ok 3 empty Open day is five slots');

// 4. 16:00 listed before 09:00 in the data → 09:00 still draws above 16:00.
const reversed = [job('late', '16:00'), job('early', '09:00')];
const ordered = weekClockJobs(reversed);
assert(ordered[0].job_id === 'early' && ordered[1].job_id === 'late', '4 sort');
const html4 = rosterCellHtml(reversed, reversed, date, team, 'week', reversed, date);
assert(html4.indexOf('data-job="early"') < html4.indexOf('data-job="late"'), '4 draw order');
print('ok 4 clock order 09:00 above 16:00');

// 5. Pointer-up on a cell with a captured job → placeJobInSlot, not openBooking.
const placed = [];
const opened = [];
const r5 = pointerJobUp({
  moved: true,
  capturedId: 'job-abc',
  overDate: '2026-09-23',
  overTeam: 'Matthew',
  slot: 1,
  placeJobInSlot(id, d, t, slot) { placed.push({ id, d, t, slot }); },
  openBooking(payload) { opened.push(payload); },
  getJob(id) { return { job_id: id }; },
});
assert(r5 === 'move', '5 kind ' + r5);
assert(placed.length === 1 && placed[0].id === 'job-abc', '5 placeJobInSlot');
assert(opened.length === 0, '5 openBooking');
print('ok 5 pointer-up moves captured job');

// 6. 09:00 3S and 11:00 → no hole (135 work).
const split3 = [job('s3', '09:00', '3S'), job('eleven', '11:00')];
const html6 = rosterCellHtml(split3, split3, date, team, 'week', split3, date);
assert(countClass(html6, 'week-hole') === 0, '6 unexpected hole');
print('ok 6 09:00 3S and 11:00 have no hole');

// 7. 09:00 2C and 11:00 → no hole (105 work, 15 leftover).
const cass2 = [job('c2', '09:00', '2C'), job('eleven2', '11:00')];
const html7 = rosterCellHtml(cass2, cass2, date, team, 'week', cass2, date);
assert(countClass(html7, 'week-hole') === 0, '7 unexpected hole');
print('ok 7 09:00 2C and 11:00 have no hole');

// 8. 09:00 2W and 12:00 → one hole (90 work, 90 leftover).
const win2 = [job('w2', '09:00', '2W'), job('noon', '12:00')];
const html8 = rosterCellHtml(win2, win2, date, team, 'week', win2, date);
assert(countClass(html8, 'week-hole') === 1, '8 hole count ' + countClass(html8, 'week-hole'));
assert(html8.indexOf('data-job="w2"') < html8.indexOf('class="week-hole"'), '8 hole after 2W');
assert(html8.indexOf('class="week-hole"') < html8.indexOf('data-job="noon"'), '8 hole before 12:00');
print('ok 8 09:00 2W and 12:00 have one hole');

// 9. 09:00 11B next to 16:30 follows leftover (495 work overruns 16:30 → no hole).
const fat = [job('b11', '09:00', '11B'), job('late2', '16:30')];
const html9 = rosterCellHtml(fat, fat, date, team, 'week', fat, date);
assert(countClass(html9, 'week-hole') === 0, '9 unexpected hole');
assert(html9.indexOf('--job-min') === -1, '9 card sized from minutes');
assert(html8.indexOf('--job-min') === -1, '8 card sized from minutes');
print('ok 9 09:00 11B and 16:30 have no hole');

const allWeek = [html1, html2, html4, html6, html7, html8, html9].join('');
assert(allWeek.indexOf('--job-min') === -1, 'week card --job-min');
cssVars(allWeek, 'hole-min').forEach((n) => {
  assert(n <= 120, '--hole-min ' + n);
});
print('ok uniform cards; hole cap 120');

const tent = [Object.assign(job('t', '09:00'), { status: 'tentative' })];
const htmlT = rosterCellHtml(tent, tent, date, team, 'week', tent, date);
assert(htmlT.indexOf('is-tentative') !== -1, 'tentative class');
print('ok tentative class');

const marked = [Object.assign(job('m', '09:00', '2S'), {
  highlight: { client: true, time: true, acs: true, address: true, notes: true },
  address: '1 Road',
  notes: 'gate',
})];
const htmlM = rosterCellHtml(marked, marked, date, team, 'week', marked, date);
assert(htmlM.indexOf('compact-name is-hold') !== -1, 'client hold');
assert(htmlM.indexOf('compact-time is-hold') !== -1, 'time hold');
assert(htmlM.indexOf('live-units is-hold') !== -1 || htmlM.indexOf('compact-units is-hold') !== -1, 'acs hold');
assert(htmlM.indexOf('compact-addr is-hold') !== -1, 'address hold');
assert(htmlM.indexOf('compact-notes is-hold') !== -1, 'notes hold');
print('ok field-mark is-hold');

assert(html1.indexOf('Service') === -1, 'cleaning prints Service');
assert(html1.indexOf('compact-type') === -1, 'cleaning type tag');
assert(html1.indexOf('compact-pay') === -1, 'blank payment paints no pay pill');
assert(html1.indexOf('compact-pills') === -1, 'no reserved pills');
assert(html1.indexOf('compact-col-meta') === -1, 'week meta column');
const unpaid = [Object.assign(job('u', '09:00'), { payment: 'Unpaid' })];
const htmlUnpaid = rosterCellHtml(unpaid, unpaid, date, team, 'week', unpaid, date);
assert(htmlUnpaid.indexOf('compact-pay is-unpaid') !== -1, 'unpaid pill');
assert(htmlUnpaid.indexOf('compact-pills') !== -1, 'unpaid pills on name row');
assert(htmlUnpaid.indexOf('compact-col-meta') === -1, 'unpaid week meta column');
assert(htmlUnpaid.indexOf('compact-name-row') !== -1, 'unpaid name row');
const ret = [Object.assign(job('ret', '09:00'), { job_type: 'return' })];
const htmlRet = rosterCellHtml(ret, ret, date, team, 'week', ret, date);
assert(htmlRet.indexOf('compact-type is-return') !== -1, 'return type tag');
assert(htmlRet.indexOf('>Return<') !== -1, 'Return label');
const oldCollab = [Object.assign(job('col', '09:00'), { job_type: 'influencer' })];
const htmlOld = rosterCellHtml(oldCollab, oldCollab, date, team, 'week', oldCollab, date);
assert(htmlOld.indexOf('compact-type is-collab') === -1, 'old collab type tag');
assert(htmlOld.indexOf('>Collab<') === -1, 'old Collab label');
assert(htmlOld.indexOf(' is-collab') === -1, 'old type is not the flag');
const flagged = [Object.assign(job('yan', '09:00'), { collab: true, client_name: 'Yanyan' })];
const htmlFlag = rosterCellHtml(flagged, flagged, date, team, 'week', flagged, date);
assert(htmlFlag.indexOf(' is-collab') !== -1, 'collab flag paints the card');
assert(htmlFlag.indexOf('>Collab<') === -1, 'collab flag has no pill');
const paid = [Object.assign(job('p', '09:00'), { payment: 'Paid', receipt: 'r1' })];
const htmlPaid = rosterCellHtml(paid, paid, date, team, 'week', paid, date);
assert(htmlPaid.indexOf('compact-pay is-paid') !== -1, 'paid pill');
const fps = [Object.assign(job('fps', '09:00'), { payment: 'Bank Transfer/FPS' })];
const htmlFps = rosterCellHtml(fps, fps, date, team, 'week', fps, date);
assert(htmlFps.indexOf('compact-pay is-paid') !== -1, 'method paints Paid pill');
const free = [Object.assign(job('f', '09:00'), { payment: 'free' })];
const htmlFree = rosterCellHtml(free, free, date, team, 'week', free, date);
assert(htmlFree.indexOf('compact-pay is-free') !== -1, 'free pill');
assert(htmlFree.indexOf('>Free<') !== -1, 'Free label');
print('ok type and pay tags');

assert(districtBarColor({ district: 'N-T' }) === '#FFE599', 'N-T bar');
assert(districtBarColor({ district: 'HKN' }) === '#9FC5E8', 'HKN bar');
assert(districtBarColor({ district: 'HKS' }) === '#6FA8DC', 'HKS bar');
assert(districtBarColor({ district: 'KLN' }) === '#EA9999', 'KLN bar');
assert(districtBarColor({ district: 'N-TW' }) === '#F9CB9C', 'N-TW bar');
assert(districtBarColor({ district: 'TKO' }) === '#93C47D', 'TKO bar');
assert(districtBarColor({ district: 'S-K' }) === '#B6D7A8', 'S-K bar');
assert(districtBarColor({ district: 'L-T' }) === '#B4A7D6', 'L-T bar');
assert(districtBarColor({ district: 'L-M' }) === '#76A5AF', 'L-M bar');
assert(districtBarColor({ district: '', address: 'Kowloon (KLN)' }) === '#EA9999', 'Kowloon (KLN)');
assert(districtBarColor({ district: '', address: 'Hong Kong Island (HKN)' }) === '#9FC5E8', 'Hong Kong Island (HKN)');
assert(districtBarColor({ district: '', address: 'A (HKN) then (HKS)' }) === '#6FA8DC', 'last (CODE)');
assert(districtBarColor({ district: 'N-T', address: 'x (HKN)' }) === '#FFE599', 'stored district wins');
assert(districtBarColor({}) === '#D1D5DB', 'no code fallback');
assert(districtBarColor({ district: 'Mid-Levels', address: '' }) === '#D1D5DB', 'neighbourhood is not a code');
const parsed = { district: '', address: 'Tuen Mun (N-TW)' };
assert(districtBarColor(parsed) === '#F9CB9C', 'N-TW from address');
assert(parsed.district === '', 'paint does not write district');
assert(districtBarColor({ district: 'N-T', status: 'tentative' }) === '#ca8a04', 'tentative gold');
const htmlNt = rosterCellHtml(
  [Object.assign(job('nt', '09:00'), { district: 'N-T' })],
  [Object.assign(job('nt', '09:00'), { district: 'N-T' })],
  date, team, 'week',
  [Object.assign(job('nt', '09:00'), { district: 'N-T' })],
  date,
);
assert(htmlNt.indexOf('border-left:4px solid #FFE599') !== -1, 'week card N-T inline');
assert(htmlNt.indexOf('--district-bar:#FFE599') !== -1, 'week card N-T var');
const htmlDay = rosterCellHtml(
  [Object.assign(job('k', '09:00'), { address: 'Kowloon (KLN)' })],
  [Object.assign(job('k', '09:00'), { address: 'Kowloon (KLN)' })],
  date, team, 'day',
  [Object.assign(job('k', '09:00'), { address: 'Kowloon (KLN)' })],
  date,
);
assert(htmlDay.indexOf('border-left:4px solid #EA9999') !== -1, 'day card KLN from address');
print('ok district bar colours');

print('ok week-clock cases');
