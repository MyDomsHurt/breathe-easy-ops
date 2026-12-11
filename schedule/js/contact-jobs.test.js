import { CREW_SOURCE, crewNoteId } from './team-day.js';
import {
  contactJobFields,
  contactJobHref,
  contactJobLine,
  contactJobPay,
  contactJobsSummary,
  formatContactJobDate,
  isSundayDate,
  jobsForContact,
  readJobLink,
  splitJobsForContact,
} from './contact-jobs.js';
import { paneHtml, setContactJobTreeContact, toggleContactJobRow } from './contacts.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, name, './' + name, 'schedule/' + name, 'schedule/css/' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

function job(extra) {
  return Object.assign({
    job_id: '2026-09-22-josh-1',
    date: '2026-09-22',
    time: '09:00',
    team_lead: 'Josh',
    client_name: 'Ann Chan',
    mobile: '+85261105262',
    address: '31 Conduit Road',
    notes: 'gate code',
    invoice: 'Inv 12',
    acs: '2S',
    amount: 800,
    hubspot_id: '201',
  }, extra || {});
}

const contactId = '201';
const listed = jobsForContact([
  job(),
  job({ job_id: '2026-09-27-josh-2', date: '2026-09-27', time: '11:00', acs: '1W', amount: 400 }),
  job({ job_id: 'other', hubspot_id: '999' }),
  job({ job_id: 'empty', hubspot_id: '' }),
  job({ job_id: 'none', hubspot_id: null, client_name: 'Ann Chan', mobile: '+85261105262' }),
  job({
    job_id: crewNoteId('2026-09-22', 'Josh'),
    source: CREW_SOURCE,
    hubspot_id: '201',
  }),
  job({ job_id: 'gone', deleted: true, hubspot_id: '201' }),
], contactId);

assert(listed.length === 2, 'two matching jobs ' + listed.length);
assert(listed[0].date === '2026-09-27', 'newest date first');
assert(listed[1].date === '2026-09-22', 'older second');
assert(!listed.some((j) => j.job_id === 'other'), 'other id excluded');
assert(!listed.some((j) => j.job_id === 'empty' || j.job_id === 'none'), 'empty id excluded');
assert(!listed.some((j) => j.deleted), 'deleted excluded');
assert(!listed.some((j) => j.source === CREW_SOURCE), 'crew excluded');
print('ok 1 exact hubspot_id match; skip crew, deleted, empty, name/phone');

assert(jobsForContact([job()], '').length === 0, 'empty contact id');
assert(jobsForContact([job()], '201').length === 1, 'one match');
assert(jobsForContact([], '201').length === 0, 'empty list is empty');
print('ok 2 empty list when no matching jobs');

const today = '2026-10-06';
const grouped = splitJobsForContact([
  job({ job_id: 'next-late', date: '2026-10-20', time: '11:00', acs: '1W', amount: 400 }),
  job({ job_id: 'next-today', date: '2026-10-06', time: '09:00' }),
  job({ job_id: 'past-new', date: '2026-10-01', time: '14:00' }),
  job({ job_id: 'past-old', date: '2026-09-22', time: '09:00' }),
  job({ job_id: 'by-name', date: '2026-10-20', hubspot_id: '999', client_name: 'Jeff Lamb' }),
], contactId, today);
assert(grouped.next.map((j) => j.job_id).join(',') === 'next-today,next-late', 'next soonest first ' + grouped.next.map((j) => j.job_id));
assert(grouped.past.map((j) => j.job_id).join(',') === 'past-new,past-old', 'past newest first ' + grouped.past.map((j) => j.job_id));
assert(!grouped.next.some((j) => j.job_id === 'by-name') && !grouped.past.some((j) => j.job_id === 'by-name'), 'do not match jobs by name');
print('ok 2b next soonest; past newest; hubspot_id only');

const fields = contactJobFields(job());
assert(fields.date === '2026-09-22' && fields.time === '09:00', 'date time');
assert(fields.team === 'Josh' && fields.acs === '2S', 'team acs');
assert(fields.amount.indexOf('800') !== -1, 'amount ' + fields.amount);
const line = contactJobLine(job());
assert(line.indexOf('31 Conduit') === -1, 'no address');
assert(line.indexOf('gate code') === -1, 'no notes');
assert(line.indexOf('61105262') === -1, 'no phone');
assert(line.toLowerCase().indexOf('inv') === -1, 'no invoice');
assert(line.indexOf('Ann') === -1, 'no client name');
assert(fields.units === '2S', 'units');
assert(fields.day === '22 Sep 2026', 'day ' + fields.day);
assert(contactJobPay({ payment: 'Paid' }) === 'Paid', 'paid');
assert(contactJobPay({ payment: 'Unpaid' }) === 'Unpaid', 'unpaid');
assert(contactJobPay({ payment: '' }) === '', 'blank pay omitted');
print('ok 3 row is date, time, team, ACs, amount');

assert(contactJobHref(job()) === '/?date=2026-09-22&job=2026-09-22-josh-1', 'href');
const link = readJobLink('?date=2026-09-22&job=2026-09-22-josh-1');
assert(link && link.date === '2026-09-22' && link.jobId === '2026-09-22-josh-1', 'read link');
assert(readJobLink('') == null, 'no params');
assert(readJobLink('?date=2026-09-22') == null, 'date only');
assert(readJobLink('?job=x') == null, 'job only');
assert(isSundayDate('2026-09-27') === true, 'sunday');
assert(isSundayDate('2026-09-22') === false, 'tuesday');
print('ok 4 /?date=&job= link');

const contactsSrc = readSrc('contacts.js');
assert(contactsSrc.indexOf('<th>Name</th>') !== -1 && contactsSrc.indexOf('<th>Phone</th>') !== -1, 'table name phone');
assert(contactsSrc.indexOf('<th>Place</th>') === -1, 'place left the table');
assert(contactsSrc.indexOf('<th>Stream</th>') === -1, 'stream left the table');
assert(contactsSrc.indexOf('<th>Tag</th>') === -1, 'tag left the table');
assert(contactsSrc.indexOf('<th>Deals</th>') === -1, 'deals left the table');
assert(contactsSrc.indexOf('target="_blank"') === -1, 'job row does not open a browser tab');
assert(contactsSrc.indexOf('window.open') === -1, 'no window.open');
assert(contactsSrc.indexOf('job-tree') !== -1, 'list');
assert(contactsSrc.indexOf('data-job-tree') !== -1, 'row toggles in place');
assert(contactsSrc.indexOf('contact-jobs-list') === -1, 'old job list is gone');
assert(contactsSrc.indexOf('notes_long') === -1, 'technician notes are not notes 2');
assert(contactsSrc.indexOf('addJob') === -1 && contactsSrc.indexOf('updateJob') === -1, 'no job write');
assert(contactsSrc.indexOf('no job has this contact id') !== -1, 'zero jobs line');
assert(contactsSrc.indexOf("client_name") === -1, 'contacts paint does not match jobs by name');
print('ok 5 table Name and Phone only; jobs on the record');

const jeff = {
  first_name: 'Jeff',
  last_name: 'Lamb',
  hubspot_id: '501',
  phone: '+85261105262',
  address: '',
  address_territory: 'New Territories',
  owner: '',
  stream: '',
  tag: '',
  deals: null,
};
const jeffHtml = paneHtml(jeff, {
  today,
  jobs: [
    job({ job_id: 'name-only', date: '2026-10-20', hubspot_id: '999', client_name: 'Jeff Lamb' }),
  ],
});
assert(jeffHtml.indexOf('Jeff Lamb') !== -1, 'jeff name');
assert(jeffHtml.indexOf('501') !== -1, 'jeff hubspot id');
assert(jeffHtml.indexOf('New Territories') !== -1, 'jeff address line');
assert(jeffHtml.indexOf('no job has this contact id') !== -1, 'jeff zero jobs');
assert(jeffHtml.indexOf('—') === -1, 'no dash rows ' + jeffHtml);
assert(jeffHtml.indexOf('2026-10-20') === -1, 'name-matched job stays out');
assert(jeffHtml.indexOf('Stream') === -1 && jeffHtml.indexOf('Deals') === -1, 'empty fields omitted');
print('ok 5b Jeff Lamb record: HubSpot id, New Territories, no job, no dashes');

const hank = {
  first_name: 'Ming Han Hank Huang',
  last_name: '',
  hubspot_id: '553205351145',
  phone: '+85221519098',
};
const hankHtml = paneHtml(hank, {
  today,
  jobs: [
    job({
      job_id: 'hank-job',
      client_name: 'Ming Han Hank Huang',
      mobile: '+6421519098',
      phone_cc: '64',
      phone_national: '21519098',
      hubspot_id: '',
    }),
  ],
});
assert(hankHtml.indexOf('+6421519098') !== -1, 'hank pane shows +64');
assert(hankHtml.indexOf('+85221519098') === -1, 'hank pane does not force +852');
print('ok 5c Ming Han Hank Huang pane shows +64');

assert(formatContactJobDate('2026-03-25') === '25 Mar 2026', 'kwan last date ' + formatContactJobDate('2026-03-25'));
const kwan = {
  first_name: 'Jeff',
  last_name: 'Kwan',
  hubspot_id: '459344538322',
  address: 'House 8, 12 Foo Road, Sha Tin',
  address_street: '12 Foo Road',
  address_place: 'Sha Tin',
  deals: 4,
  revenue: 12000,
};
const kwanJob = job({
  job_id: '2026-03-25-matthew-1',
  date: '2026-03-25',
  time: '10:00',
  team_lead: 'Matthew',
  acs: '6S',
  amount: 4860,
  payment: 'Paid',
  notes: 'front gate',
  hubspot_id: '459344538322',
});
const kwanHtml = paneHtml(kwan, {
  today,
  jobs: [
    kwanJob,
    job({ job_id: 'name-only-kwan', date: '2026-03-25', hubspot_id: '999', client_name: 'Jeff Kwan', acs: '99S', amount: 1 }),
  ],
});
const kwanSum = contactJobsSummary([kwanJob], '459344538322');
assert(kwanSum.count === 1 && kwanSum.last === '2026-03-25' && kwanSum.total === 4860, 'kwan summary');
assert(kwanHtml.indexOf('Jeff Kwan') !== -1, 'kwan name');
assert(kwanHtml.indexOf('459344538322') !== -1, 'kwan hubspot id');
assert(kwanHtml.indexOf('House 8, 12 Foo Road, Sha Tin') !== -1, 'kwan address');
assert(kwanHtml.indexOf('1 job') !== -1, 'kwan 1 job');
assert(kwanHtml.indexOf('last 25 Mar 2026') !== -1, 'kwan last');
assert(kwanHtml.indexOf('total 4860') !== -1, 'kwan total');
assert(kwanHtml.indexOf('6S') !== -1, 'kwan units');
assert(kwanHtml.indexOf('10:00') !== -1, 'kwan time');
assert(kwanHtml.indexOf('Matthew') !== -1, 'kwan team');
assert(kwanHtml.indexOf('job-tree-row') !== -1, 'kwan row is a tree row');
assert(kwanHtml.indexOf('live-u-s') !== -1, 'units are chips');
assert(kwanHtml.indexOf('front gate') !== -1, 'one note line');
assert(kwanHtml.indexOf('Paid') !== -1, 'paid mark');
assert(kwanHtml.indexOf('job-tree-body" hidden') !== -1, 'detail starts closed');
function rowButton(html) {
  const at = html.indexOf('class="job-tree-row"');
  return html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at));
}
const kwanBtn = rowButton(kwanHtml);
assert(kwanBtn.indexOf('25 Mar 2026') !== -1 && kwanBtn.indexOf('10:00') !== -1, 'row is date and time');
assert(kwanBtn.indexOf('Matthew') === -1 && kwanBtn.indexOf('6S') === -1, 'row hides the detail');
assert(kwanBtn.indexOf('front gate') === -1 && kwanBtn.indexOf('Paid') === -1, 'row hides notes and payment');
assert(kwanHtml.indexOf('99S') === -1, 'do not match jobs by name');
assert(kwanHtml.indexOf('HubSpot') !== -1, 'deals labelled HubSpot');
assert(kwanHtml.indexOf('>Deals<') === -1, 'deals not the job count label');
assert(kwanHtml.indexOf('—') === -1, 'no dash rows on kwan');
print('ok 5c Jeff Kwan record: id, address, 1 job, last 25 Mar 2026, total 4860');

function treeItemHtml(html, id) {
  const mark = 'data-job-tree="' + id + '"';
  const at = html.indexOf(mark);
  assert(at !== -1, 'row ' + id);
  const start = html.lastIndexOf('<div class="job-tree-item', at);
  const next = html.indexOf('<div class="job-tree-item', at + mark.length);
  return html.slice(start, next === -1 ? html.length : next);
}

const nextKwan = job({
  job_id: '2026-11-01-nick-1',
  date: '2026-11-01',
  time: '08:30',
  team_lead: 'Nick',
  hubspot_id: '459344538322',
  acs: '',
  amount: '',
  payment: '',
  invoice: '',
  notes: '',
});
const thirdKwan = job({
  job_id: '2026-10-02-alun-1',
  date: '2026-10-02',
  time: '16:00',
  team_lead: 'Alun',
  hubspot_id: '459344538322',
});
setContactJobTreeContact('459344538322');
assert(toggleContactJobRow('2026-03-25-matthew-1') === true, 'open the first row');
assert(toggleContactJobRow('2026-11-01-nick-1') === true, 'open a second row');
const opened = paneHtml(kwan, { today, jobs: [kwanJob, nextKwan, thirdKwan] });
const openMatthew = treeItemHtml(opened, '2026-03-25-matthew-1');
const openNick = treeItemHtml(opened, '2026-11-01-nick-1');
const closedAlun = treeItemHtml(opened, '2026-10-02-alun-1');
assert(openMatthew.indexOf('aria-expanded="true"') !== -1 && openMatthew.indexOf(' hidden') === -1, 'first row stays open');
assert(openNick.indexOf('aria-expanded="true"') !== -1 && openNick.indexOf(' hidden') === -1, 'second row stays open');
assert(closedAlun.indexOf('aria-expanded="false"') !== -1 && closedAlun.indexOf(' hidden') !== -1, 'a third row stays closed');
assert(opened.indexOf('>Next<') !== -1 && opened.indexOf('>Past<') !== -1, 'next and past stay');
setContactJobTreeContact('someone-else');
const switched = paneHtml(kwan, { today, jobs: [kwanJob, nextKwan] });
assert(switched.indexOf('aria-expanded="true"') === -1, 'another contact starts closed');
print('ok 5d several rows stay open for this contact');

const rich = {
  first_name: 'Ada',
  last_name: 'Rich',
  hubspot_id: 'rich-1',
};
const richHtml = paneHtml(rich, {
  today,
  jobs: [
    job({
      job_id: 'rich-job',
      date: '2026-11-03',
      time: '15:00',
      team_lead: 'Tiago',
      hubspot_id: 'rich-1',
      job_type: 'return',
      address: '',
      address_line1: 'Flat 8',
      address_street: '88 Queens Road',
      address_place: 'Central',
      address_territory: 'HKI',
      acs: '2S 1W 1B',
      notes: 'call the office',
      notes_long: 'do not show as technician notes',
      technician_notes: ['coil cleaned', { text: 'filter changed' }],
      earlyStart: true,
      earlyFinish: false,
      lateFinish: 'true',
      transactions: [
        { amount: 1500, payment: 'Invoice', invoice: 'Inv 9', receipt: 'R 3', credit_note: 'CN 1' },
        { amount: 200, payment: 'PayMe', invoice: 'Inv 10', receipt: 'R 4', credit_note: '' },
      ],
    }),
  ],
});
const richBtn = rowButton(richHtml);
assert(richBtn.indexOf('3 Nov 2026') !== -1 && richBtn.indexOf('15:00') !== -1, 'rich row is date and time');
assert(richBtn.indexOf('Tiago') === -1 && richBtn.indexOf('Queens') === -1, 'rich row hides the block');
assert(richHtml.indexOf('Tiago') !== -1 && richHtml.indexOf('Return') !== -1, 'team and type');
assert(richHtml.indexOf('Flat 8, 88 Queens Road, Central, HKI') !== -1, 'full address');
assert(richHtml.indexOf('live-u-s') !== -1 && richHtml.indexOf('>2S<') !== -1, 'split chip');
assert(richHtml.indexOf('live-u-w') !== -1 && richHtml.indexOf('>1W<') !== -1, 'window chip');
assert(richHtml.indexOf('live-u-b') !== -1 && richHtml.indexOf('>1B<') !== -1, 'built-in chip');
assert(richHtml.indexOf('Early start') !== -1 && richHtml.indexOf('Late finish') !== -1, 'flags that are on');
assert(richHtml.indexOf('Early finish') === -1 && richHtml.indexOf('Late start') === -1, 'flags that are off');
assert((richHtml.match(/class="job-tree-money"/g) || []).length === 2, 'one grid per transaction');
assert(richHtml.indexOf('Invoice') !== -1 && richHtml.indexOf('PayMe') !== -1, 'payments');
assert(richHtml.indexOf('Inv 9') !== -1 && richHtml.indexOf('Inv 10') !== -1, 'invoices');
assert(richHtml.indexOf('R 3') !== -1 && richHtml.indexOf('R 4') !== -1, 'receipts');
assert(richHtml.indexOf('CN 1') !== -1, 'credit note');
assert(richHtml.indexOf('1,500') !== -1 && richHtml.indexOf('$200') !== -1, 'amounts');
assert(richHtml.indexOf('Office notes') !== -1 && richHtml.indexOf('call the office') !== -1, 'office notes');
assert(richHtml.indexOf('Technician notes') !== -1, 'technician label');
assert(richHtml.indexOf('coil cleaned') !== -1 && richHtml.indexOf('filter changed') !== -1, 'technician lines');
assert(richHtml.indexOf('do not show as technician notes') === -1, 'notes 2 stays out');
assert(richHtml.indexOf('Job ID') !== -1 && richHtml.indexOf('rich-job') !== -1, 'job id');
assert(richHtml.indexOf('—') === -1, 'no dash on a full row');
print('ok 5e expanded block keeps every filled field');

const sparse = {
  first_name: 'Ada',
  last_name: 'Sparse',
  hubspot_id: 'sparse-1',
};
const sparseHtml = paneHtml(sparse, {
  today,
  jobs: [
    {
      job_id: 'sparse-job',
      date: '2026-11-02',
      time: '07:30',
      team_lead: '',
      hubspot_id: 'sparse-1',
      job_type: 'inspection',
      address: '',
      acs: '',
      amount: '',
      payment: '',
      invoice: '',
      receipt: '',
      credit_note: '',
      notes: '   ',
      earlyStart: false,
    },
  ],
});
assert(sparseHtml.indexOf('Inspection') !== -1, 'type stays');
assert(sparseHtml.indexOf('>Team<') === -1, 'blank team is omitted');
assert(sparseHtml.indexOf('>Address<') === -1, 'blank address is omitted');
assert(sparseHtml.indexOf('Units') === -1 && sparseHtml.indexOf('live-u') === -1, 'blank units are omitted');
assert(sparseHtml.indexOf('Early start') === -1, 'off flags are omitted');
assert(sparseHtml.indexOf('Amount') === -1 && sparseHtml.indexOf('Payment') === -1, 'blank money is omitted');
assert(sparseHtml.indexOf('Office notes') === -1 && sparseHtml.indexOf('Technician notes') === -1, 'blank notes are omitted');
assert(sparseHtml.indexOf('Job ID') !== -1 && sparseHtml.indexOf('sparse-job') !== -1, 'job id stays');
assert(sparseHtml.indexOf('—') === -1, 'no dash on a sparse row');
print('ok 5f empty sections are omitted');

const listedHtml = paneHtml(kwan, { today, listed: true, jobs: [kwanJob] });
assert(listedHtml.indexOf('job-tree-row') !== -1, 'the open contact uses the tree');
assert(listedHtml.indexOf('contact-jobs-list') === -1, 'the open contact drops the old list');
assert(listedHtml.indexOf('25 Mar 2026') !== -1 && listedHtml.indexOf('10:00') !== -1, 'listed row keeps the date and time');
print('ok 5g the contact card list is the tree');

const appSrc = readSrc('app.js');
assert(appSrc.indexOf('readJobLink(window.location.search)') !== -1, 'boot reads params');
assert(appSrc.indexOf('consumePendingJobLink') !== -1, 'consume on boot paint');
assert(appSrc.indexOf('openBooking(job)') !== -1, 'existing openBooking');
assert(appSrc.indexOf('history.replaceState') !== -1, 'strip params');
assert(appSrc.indexOf("state.view = 'board'") !== -1, 'switch to board');
assert(appSrc.indexOf('a.contact-job') !== -1, 'contact job click is handled');
assert(appSrc.indexOf('function openJobWeekTab') !== -1, 'job row adds an in-app week tab');
assert(appSrc.indexOf('function addContactsTab') !== -1, 'Contacts nav opens a Contacts tab');
assert(appSrc.indexOf('goToJob') !== -1, 'goToJob still for search');
assert(appSrc.indexOf('showContactSelection') !== -1, 'contact click selects');
const clickAt = appSrc.indexOf("closest('[data-contact]')");
const clickBody = appSrc.slice(clickAt, appSrc.indexOf('const contactsSearch', clickAt));
assert(clickBody.indexOf('paint()') === -1, 'contact click does not paint');
assert(clickBody.indexOf('contactJobs(') !== -1, 'pane jobs from the contact index');
print('ok 6 boot URL reader; job row opens an in-app tab');

const html = readSrc('../index.html');
assert(html.indexOf('id="viewContacts"') !== -1, 'same contacts page');
assert(html.indexOf('js/app.js?v=203') !== -1, 'app cache');
assert(html.indexOf('css/app.css?v=145') !== -1, 'css cache');
assert(appSrc.indexOf("from './contacts.js?v=11'") !== -1, 'contacts cache');
assert(appSrc.indexOf("from './contact-jobs.js?v=4'") !== -1, 'contact-jobs cache');
const cssSrc = readSrc('../css/app.css');
assert(cssSrc.indexOf('.contact-pane .job-tree-body[hidden]') !== -1, 'closed body stays hidden');
assert(cssSrc.indexOf('.contact-pane .job-tree-chevron') !== -1, 'chevron');
assert(cssSrc.indexOf('.job-tree-sec + .job-tree-sec') !== -1, 'section hairline');
assert(cssSrc.indexOf('.job-tree-money + .job-tree-money') !== -1, 'money hairline');
assert(cssSrc.indexOf('minmax(200px, 280px) minmax(0, 1fr)') !== -1, 'table narrows; card fills');
assert(cssSrc.indexOf('minmax(260px, 340px)') === -1, 'old card max width gone');
assert(!/api\.hubapi|hubspot\.com|createDeal|writeDeal/.test(contactsSrc), 'no HubSpot writes in contacts');
assert(!/api\.hubapi|hubspot\.com|createDeal|writeDeal/.test(appSrc), 'no HubSpot writes in app');
print('ok 7 cache bump; no HubSpot write; no second page');

print('ok contact-jobs cases');
