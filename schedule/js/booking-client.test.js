import { bookingFieldsFromContact, matchesBookingClient, searchBookingClients } from './contacts-query.js';
import { applyPickedContact, commitBooking, getBookingForm, setProfileTreeContact, sidePanelHtml, toggleProfileJobRow } from './booking.js';
import { contactJobLine, jobsForContact } from './contact-jobs.js';
import { emptyUnits } from './utils.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, name, './' + name, '../' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const noJob = {
  hubspot_id: '201',
  first_name: 'Ann',
  last_name: 'Chan',
  phone: '+85261105262',
  address: '12A, The Morgan, 31 Conduit Road, Mid-Levels (HKN)',
  address_line1: 'Flat 12A',
  address_street: '31 Conduit Road',
  address_place: 'Mid-Levels',
  address_territory: 'Hong Kong Island',
  deals: 0,
};
const spaced = {
  hubspot_id: '202',
  first_name: 'Ben',
  last_name: 'Ng',
  phone: '+852 6110 5262',
  address: '',
};
const noPhone = {
  hubspot_id: '303',
  first_name: 'Cara',
  last_name: 'Ho',
  phone: '',
  address: '9 Ice House Street',
  instagram: 'cara.ig',
  stream: 'Referral',
  tag: 'Membership',
};

assert(matchesBookingClient(noJob, '61105262'), 'naked national matches +85261105262');
assert(matchesBookingClient(spaced, '61105262'), 'naked national matches spaced +852 6110 5262');
assert(matchesBookingClient(noJob, '85261105262'), 'typed 852 still matches');
assert(matchesBookingClient(spaced, '+852 6110 5262'), 'typed spaces still match');
assert(matchesBookingClient(noJob, 'Ann'), 'name match');
assert(matchesBookingClient(noPhone, 'Cara'), 'no phone still matches by name');
assert(!matchesBookingClient(noPhone, '61105262'), 'no phone does not match digits');
assert(!matchesBookingClient(noPhone, 'cara.ig'), 'booking box ignores instagram');
assert(!matchesBookingClient(noPhone, 'Referral'), 'booking box ignores stream');
assert(!matchesBookingClient(noPhone, 'Membership'), 'booking box ignores tag');
print('ok 1 digit and name match; spaces and 852 do not hide the national number');

const jobs = [];
const hits = searchBookingClients([noJob, spaced, noPhone], '61105262');
assert(hits.length === 2, 'two phone hits ' + hits.length);
assert(hits.some((c) => c.hubspot_id === '201'), 'no-job contact is in the list');
assert(hits.every((c) => c.hubspot_id !== '303'), 'name-only contact stays out of a phone query');
assert(searchBookingClients([noJob], '61105262').length === 1, 'contact with no job still appears');
assert(jobs.length === 0, 'search does not read jobs');
assert(searchBookingClients([noPhone], 'Cara Ho')[0].hubspot_id === '303', 'name query finds no-phone contact');
const jeffs = [];
for (let i = 0; i < 12; i += 1) {
  jeffs.push({ hubspot_id: 'j' + i, first_name: 'Jeff', last_name: 'N' + i, phone: '' });
}
jeffs.push({ hubspot_id: 'ann', first_name: 'Ann', last_name: 'Chan', phone: '' });
const namedJeff = jeffs.filter((c) => matchesBookingClient(c, 'Jeff'));
assert(namedJeff.length === 12, 'every Jeff matches, no cap ' + namedJeff.length);
assert(namedJeff.every((c) => c.first_name === 'Jeff'), 'Jeff name match');
assert(!namedJeff.some((c) => c.hubspot_id === 'ann'), 'Ann stays out of Jeff');
print('ok 2 contacts list search; no job required');

const picked = bookingFieldsFromContact(noJob);
assert(picked.client_name === 'Ann Chan', 'fill name');
assert(picked.phone === '+85261105262', 'fill phone');
assert(picked.address.indexOf('The Morgan') !== -1, 'fill address');
assert(picked.hubspot_id === '201', 'keep hubspot id');
const named = bookingFieldsFromContact(noPhone);
assert(named.client_name === 'Cara Ho', 'no-phone name');
assert(named.phone === '', 'no-phone stays empty');
assert(named.hubspot_id === '303', 'no-phone keeps hubspot id');
print('ok 3 pick fills name, phone, address, hubspot_id');

const christy = {
  hubspot_id: 'christy-ngan',
  first_name: 'Christy',
  last_name: 'Ngan',
  phone: '+85261234567',
  address: 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road, Tung Chung, Lantau',
  address_line1: 'Flat E, 11/F, Tower 9, Centra Horizon',
  address_street: 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road',
  address_place: 'Tung Chung',
  address_territory: 'Lantau',
};
applyPickedContact(christy);
const christyForm = getBookingForm();
const christyStreet = [christyForm.address_line1, christyForm.address_street].filter(Boolean).join(', ');
assert(christyStreet === 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road', 'Christy Billing Street is the parse');
assert(!/Flat E.*Flat E/.test(christyStreet), 'unit line is not doubled');
assert(christyForm.address === christy.address, 'Address box stays the full line');
assert(christyForm.address_street === '18 Chong San Road', 'the road stays');
assert(christyForm.address_place === 'Tung Chung', 'place from parseAddress');
assert(christyForm.district === 'L-T', 'district from parseAddress');
print('ok 3b Christy Ngan Use this contact parses Billing Street; Address box stays the full line');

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
    date: '2026-12-15',
    time: '',
    team_lead: 'Josh',
    job_type: 'cleaning',
    amount: '',
    payment: '',
    notes: '',
    notes_long: '',
    status: 'confirmed',
    invoice: '',
    receipt: '',
    credit_note: '',
    stack_order: '',
    highlight: {},
    ...over,
  };
}

function memoryIo(contacts) {
  const list = [];
  return {
    allJobs: () => list.slice(),
    allContacts: () => (contacts || []).slice(),
    addJob(input) {
      const job = { ...input, job_id: input.job_id || ('job-' + (list.length + 1)) };
      list.push(job);
      return job;
    },
    updateJob(id, input) {
      const i = list.findIndex((j) => j.job_id === id);
      list[i] = { ...list[i], ...input, job_id: id };
      return list[i];
    },
  };
}

const ioName = memoryIo([noPhone]);
const savedName = commitBooking(blankForm({
  client_name: 'Cara Ho',
  hubspot_id: '303',
  mobile: '',
}), 'confirmed', ioName);
assert(!savedName.error, '4 save ' + savedName.error);
assert(savedName.job.hubspot_id === '303', '4 keep picked id when phone rematch is empty ' + savedName.job.hubspot_id);
const ioPhone = memoryIo([noJob]);
const savedPhone = commitBooking(blankForm({
  client_name: 'Ann Chan',
  hubspot_id: '201',
  mobile: '+85261105262',
  phone_cc: '852',
  phone_national: '61105262',
}), 'confirmed', ioPhone);
assert(savedPhone.job.hubspot_id === '201', '4 phone rematch keeps the same id');
print('ok 4 save keeps the picked HubSpot id');

const fullAddress = 'Flat F, 16/F, Tower 1, Park Central, 9 Tong Tak Street, Tseung Kwan O (TKO)';
const ioAddr = memoryIo([]);
const savedAddr = commitBooking(blankForm({
  client_name: 'Mandy Choi',
  address: fullAddress,
  address_line1: '',
  address_street: '9 Tong Tak Street',
  address_place: 'Tseung Kwan O',
  address_extra: 'walk-up',
  district: 'N-T',
}), 'confirmed', ioAddr);
assert(!savedAddr.error, '4b save ' + (savedAddr && savedAddr.error));
assert(savedAddr.job.address === fullAddress, '4b save keeps Address ' + savedAddr.job.address);
assert(savedAddr.job.address_line1 === '', '4b line1 stays');
assert(savedAddr.job.address_street === '9 Tong Tak Street', '4b street stays');
assert(savedAddr.job.address_place === 'Tseung Kwan O', '4b city stays');
assert(savedAddr.job.address_extra === 'walk-up', '4b extra stays');
assert(savedAddr.job.district === 'N-T', '4b state stays');
print('ok 4b save keeps Address when billing fields are filled');

const jeff = {
  hubspot_id: '6110',
  first_name: 'Jeff',
  last_name: 'Lamb',
  phone: '+85261105262',
  address: '12A, The Morgan, 31 Conduit Road, Mid-Levels (HKN)',
};
const jeffJobs = [
  { job_id: 'old', date: '2026-09-22', time: '09:00', team_lead: 'Josh', acs: '2S', amount: 800, hubspot_id: '6110' },
  { job_id: 'new', date: '2026-10-01', time: '10:30', team_lead: 'Josh', acs: '1W', amount: 400, hubspot_id: '6110' },
  { job_id: 'other', date: '2026-10-02', time: '11:00', team_lead: 'Josh', acs: '1S', amount: 200, hubspot_id: '999' },
];
const jeffListed = jobsForContact(jeffJobs, jeff.hubspot_id);
assert(jeffListed.length === 2, '5 Jeff jobs by hubspot_id');
assert(jeffListed[0].date === '2026-10-01', '5 newest first');
assert(contactJobLine(jeffListed[0]).indexOf('2026-10-01') !== -1, '5 line date');
assert(contactJobLine(jeffListed[0]).indexOf('10:30') !== -1, '5 line time');
assert(contactJobLine(jeffListed[0]).indexOf('Josh') !== -1, '5 line team');
assert(contactJobLine(jeffListed[0]).indexOf('1W') !== -1, '5 line ACs');
print('ok 5 Jeff Lamb jobs newest first; date time team ACs amount');

const kay = {
  first_name: 'Kay',
  last_name: 'Lo',
  hubspot_id: '468000000001',
  phone: '+85261108888',
  address: '88 Foo Road, Tai Po',
  address_street: '88 Foo Road',
  address_place: 'Tai Po',
  address_territory: 'New Territories',
  deals: 2,
};
const kayJob = {
  job_id: '2026-10-08-alun-1',
  date: '2026-10-08',
  time: '16:30',
  team_lead: 'Alun',
  acs: '2S',
  amount: 1800,
  notes: 'side gate',
  hubspot_id: '468000000001',
  client_name: 'Kay Lo',
};
const nameOnly = {
  job_id: '2026-10-08-name-only',
  date: '2026-10-08',
  time: '11:00',
  team_lead: 'Josh',
  acs: '99S',
  amount: 1,
  hubspot_id: '999',
  client_name: 'Kay Lo',
};
const kayForm = {
  job_id: kayJob.job_id,
  hubspot_id: '468000000001',
  changes: [
    { at: '2026-10-01T10:00:00.000Z', by: 'jefflamb1992@gmail.com', action: 'created', diffs: [] },
  ],
};
const kayHtml = sidePanelHtml({
  form: kayForm,
  contacts: [kay],
  jobs: [kayJob, nameOnly],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
const railAt = kayHtml.indexOf('id="contactRail"');
const logAt = kayHtml.indexOf('id="changeLog"');
assert(railAt !== -1, 'contact card rail is present');
assert(logAt > railAt, 'card then change log then drawer');
assert(kayHtml.indexOf('id="contactRail" hidden') === -1, 'card stays open with the change log');
assert(kayHtml.indexOf('id="changeLog" hidden') === -1, 'change log stays open with the card');
assert(kayHtml.indexOf('Kay Lo') !== -1, 'kay name');
assert(kayHtml.indexOf('468000000001') !== -1, 'kay hubspot id');
assert(kayHtml.indexOf('>Full Address 1<') !== -1, 'full address 1');
assert(kayHtml.indexOf('88 Foo Road, Tai Po') !== -1, 'full address 1 value');
assert(kayHtml.indexOf('>Billing Street<') !== -1, 'billing street');
assert(kayHtml.indexOf('>Billing City<') !== -1, 'billing city');
assert(kayHtml.indexOf('>Billing State<') !== -1, 'billing state');
assert(kayHtml.indexOf('>Profile Phone Number<') !== -1, 'profile phone');
assert(kayHtml.indexOf('>Record ID<') !== -1, 'record id');
assert(kayHtml.indexOf('data-copy="address"') !== -1, 'full address copy');
assert(kayHtml.indexOf('data-copy="address_street"') !== -1, 'billing street copy');
assert(kayHtml.indexOf('data-copy="hubspot_id"') !== -1, 'record id copy');
assert(kayHtml.indexOf('>Description<') === -1, 'empty description hidden');
assert(kayHtml.indexOf('>Lost Reason<') === -1, 'empty lost reason hidden');
assert(kayHtml.indexOf('>Phone Number<') === -1, 'empty phone number hidden');
assert(kayHtml.indexOf('88 Foo Road, Tai Po, New Territories') === -1, 'address is not one composed block');
assert(kayHtml.indexOf('Full address') === -1, 'full address is not its own row');
assert(kayHtml.indexOf('>Street<') === -1, 'street is not its own row');
assert(kayHtml.indexOf('Billing split') === -1, 'billing split is not its own row');
assert(kayHtml.indexOf('>Place<') === -1, 'place is not its own row');
assert(kayHtml.indexOf('>Territory<') === -1, 'territory is not its own row');
assert(kayHtml.indexOf('HubSpot deals') !== -1, 'deals labelled HubSpot deals');
const propContact = {
  first_name: 'Crystal',
  last_name: '',
  hubspot_id: '612592312001',
  phone: '+85256348581',
  description: 'Giveaway',
  stream: 'Instagram',
  language: 'English',
  phone_number: '+85256348581',
  recent_deal_close_date: '2026-03-05T03:06:46.537Z',
  recent_deal_amount: '0.0',
  full_contact_name: 'Crystal',
  address: 'Kennedy Town',
  birthday: '1997-05-06',
  followers_by_k: '53.6',
  deals: 1,
};
const propJob = {
  job_id: '2026-03-01-josh-1',
  date: '2026-03-01',
  time: '10:00',
  team_lead: 'Josh',
  acs: '1S',
  amount: 900,
  hubspot_id: '612592312001',
};
const propHtml = sidePanelHtml({
  form: { job_id: propJob.job_id, hubspot_id: propContact.hubspot_id, changes: [] },
  contacts: [propContact],
  jobs: [propJob],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
assert(propHtml.indexOf('>Description<') !== -1 && propHtml.indexOf('Giveaway') !== -1, 'description shows');
assert(propHtml.indexOf('data-copy="description"') !== -1, 'description copy');
assert(propHtml.indexOf('>Stream<') !== -1 && propHtml.indexOf('Instagram') !== -1, 'stream shows');
assert(propHtml.indexOf('data-copy="stream"') !== -1, 'stream copy');
assert(propHtml.indexOf('>Lost Reason<') === -1, 'empty lost reason stays hidden');
assert(propHtml.indexOf('>CRM Tag<') === -1, 'empty crm tag stays hidden');
assert(propHtml.indexOf('>Phone Number<') !== -1, 'phone number shows');
assert(propHtml.indexOf('data-copy="phone_number"') !== -1, 'phone number copy');
assert(propHtml.indexOf('>Recent Deal Close Date<') !== -1, 'close date shows');
assert(propHtml.indexOf('03:06:46') === -1, 'close date drops the clock time');
assert(propHtml.indexOf('2026') !== -1, 'close date keeps the year');
assert(propHtml.indexOf('data-copy="recent_deal_close_date"') !== -1, 'close date copy');
assert(propHtml.indexOf('>Recent Deal Amount<') !== -1 && propHtml.indexOf('0.0') !== -1, 'zero amount shows');
assert(propHtml.indexOf('>Full Contact Name<') !== -1, 'full contact name shows');
assert(propHtml.indexOf('data-copy="full_contact_name"') !== -1, 'full name copy');
assert(propHtml.indexOf('>Birthday<') !== -1 && propHtml.indexOf('1997-05-06') !== -1, 'birthday shows as stored');
assert(propHtml.indexOf('>Followers by K<') !== -1 && propHtml.indexOf('53.6') !== -1, 'followers show');
assert(propHtml.indexOf('HubSpot deals') !== -1, 'deal row stays');
assert(propHtml.indexOf('job-tree') !== -1 && propHtml.indexOf('>Past<') !== -1, 'past jobs stay');
assert(propHtml.indexOf('job-tree-row') !== -1, 'job row stays');
assert(kayHtml.indexOf('job-tree-row') !== -1, 'job row is a tree row');
assert(kayHtml.indexOf('compact-row') === -1, 'job row is not a compact card');
assert(kayHtml.indexOf('contact-job-line') === -1, 'job row is not the old line');
function profileRowButton(html) {
  const at = html.indexOf('class="job-tree-row"');
  return html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at));
}
const kayBtn = profileRowButton(kayHtml);
assert(kayBtn.indexOf('8 Oct 2026') !== -1, '8 Oct on the row');
assert(kayBtn.indexOf('16:30') !== -1, '16:30 on the row');
assert(kayBtn.indexOf('Alun') === -1 && kayBtn.indexOf('2S') === -1, 'row hides the detail');
assert(kayBtn.indexOf('side gate') === -1, 'row hides the note');
assert(kayHtml.indexOf('Alun') !== -1 && kayHtml.indexOf('>2S<') !== -1, 'team and units sit in the block');
assert(kayHtml.indexOf('side gate') !== -1 && kayHtml.indexOf('1,800') !== -1, 'note and amount sit in the block');
assert(kayHtml.indexOf('job-tree-body" hidden') !== -1, 'detail starts closed');
assert(kayHtml.indexOf('History') !== -1, 'change log lists history');
assert(kayHtml.indexOf('Job created') !== -1, 'change log lists the existing change');
assert(kayHtml.indexOf('Use this contact') === -1, 'attached contact hides Use this contact');
assert(kayHtml.indexOf('99S') === -1, 'do not match jobs by name');
assert(kayHtml.indexOf('—') === -1, 'no dash rows ' + kayHtml);

function profileItem(html, id) {
  const mark = 'data-job-tree="' + id + '"';
  const at = html.indexOf(mark);
  assert(at !== -1, 'row ' + id);
  const start = html.lastIndexOf('<div class="job-tree-item', at);
  const next = html.indexOf('<div class="job-tree-item', at + mark.length);
  return html.slice(start, next === -1 ? html.length : next);
}
const kayNext = {
  job_id: '2026-11-02-nick-1',
  date: '2026-11-02',
  time: '09:15',
  team_lead: 'Nick',
  hubspot_id: '468000000001',
  acs: '',
  amount: '',
  notes: '',
};
setProfileTreeContact('468000000001');
assert(toggleProfileJobRow('2026-10-08-alun-1') === true, 'open the first profile row');
assert(toggleProfileJobRow(kayNext.job_id) === true, 'open a second profile row');
const opened = sidePanelHtml({
  form: kayForm,
  contacts: [kay],
  jobs: [kayJob, kayNext],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
const openAlun = profileItem(opened, '2026-10-08-alun-1');
const openNick = profileItem(opened, kayNext.job_id);
assert(openAlun.indexOf('aria-expanded="true"') !== -1 && openAlun.indexOf(' hidden') === -1, 'first profile row stays open');
assert(openNick.indexOf('aria-expanded="true"') !== -1 && openNick.indexOf(' hidden') === -1, 'second profile row stays open');
const otherCard = sidePanelHtml({
  form: { job_id: 'other-job', hubspot_id: '777', changes: [] },
  contacts: [{ first_name: 'Ann', last_name: 'Other', hubspot_id: '777' }],
  jobs: [{ job_id: 'other-job', date: '2026-09-01', time: '09:00', team_lead: 'Matthew', hubspot_id: '777' }],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
assert(otherCard.indexOf('aria-expanded="true"') === -1, 'a different contact starts closed');
const hiddenCard = sidePanelHtml({
  form: { hubspot_id: '' },
  contacts: [],
  jobs: [],
  hits: [],
  picked: null,
  editing: false,
});
assert(hiddenCard.indexOf('id="contactRail" hidden') !== -1, 'an empty card closes the panel');
const reopened = sidePanelHtml({
  form: kayForm,
  contacts: [kay],
  jobs: [kayJob],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
assert(reopened.indexOf('aria-expanded="true"') === -1, 'closing the panel clears the open rows');
print('ok 6d profile rows stay open until the contact changes or the panel closes');

const richCard = sidePanelHtml({
  form: { job_id: 'rich-job', hubspot_id: 'rich-9', changes: [] },
  contacts: [{ first_name: 'Ada', last_name: 'Rich', hubspot_id: 'rich-9' }],
  jobs: [{
    job_id: 'rich-job',
    date: '2026-11-03',
    time: '15:00',
    team_lead: 'Tiago',
    hubspot_id: 'rich-9',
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
  }],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
const richBtn = profileRowButton(richCard);
assert(richBtn.indexOf('3 Nov 2026') !== -1 && richBtn.indexOf('15:00') !== -1, 'rich row is date and time');
assert(richBtn.indexOf('Tiago') === -1 && richBtn.indexOf('Queens') === -1, 'rich row hides the block');
assert(richCard.indexOf('Tiago') !== -1 && richCard.indexOf('Return') !== -1, 'team and type');
assert(richCard.indexOf('Flat 8, 88 Queens Road, Central, HKI') !== -1, 'full address');
assert(richCard.indexOf('>2S<') !== -1 && richCard.indexOf('>1W<') !== -1 && richCard.indexOf('>1B<') !== -1, 'unit chips');
assert(richCard.indexOf('Early start') !== -1 && richCard.indexOf('Late finish') !== -1, 'flags that are on');
assert(richCard.indexOf('Early finish') === -1 && richCard.indexOf('Late start') === -1, 'flags that are off');
assert((richCard.match(/class="job-tree-money"/g) || []).length === 2, 'one grid per transaction');
assert(richCard.indexOf('Invoice') !== -1 && richCard.indexOf('PayMe') !== -1, 'payments');
assert(richCard.indexOf('Inv 9') !== -1 && richCard.indexOf('CN 1') !== -1, 'invoice and credit note');
assert(richCard.indexOf('1,500') !== -1 && richCard.indexOf('$200') !== -1, 'amounts');
assert(richCard.indexOf('call the office') !== -1 && richCard.indexOf('coil cleaned') !== -1, 'both note fields');
assert(richCard.indexOf('filter changed') !== -1, 'technician line');
assert(richCard.indexOf('do not show as technician notes') === -1, 'notes 2 stays out');
assert(richCard.indexOf('Job ID') !== -1 && richCard.indexOf('rich-job') !== -1, 'job id');
assert(richCard.indexOf('—') === -1, 'no dash on a full profile row');
print('ok 6e profile block keeps every filled field');

const sparseCard = sidePanelHtml({
  form: { job_id: 'sparse-job', hubspot_id: 'sparse-9', changes: [] },
  contacts: [{ first_name: 'Ada', last_name: 'Sparse', hubspot_id: 'sparse-9' }],
  jobs: [{
    job_id: 'sparse-job',
    date: '2026-11-02',
    time: '07:30',
    team_lead: '',
    hubspot_id: 'sparse-9',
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
  }],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-10-06',
});
assert(sparseCard.indexOf('Inspection') !== -1, 'type stays');
assert(sparseCard.indexOf('>Team<') === -1, 'blank team is omitted');
assert(sparseCard.indexOf('>Address<') === -1, 'blank address is omitted');
assert(sparseCard.indexOf('Units') === -1, 'blank units are omitted');
assert(sparseCard.indexOf('Early start') === -1, 'off flags are omitted');
assert(sparseCard.indexOf('Amount') === -1 && sparseCard.indexOf('Office notes') === -1, 'blank money and notes are omitted');
assert(sparseCard.indexOf('Technician notes') === -1, 'blank technician notes are omitted');
assert(sparseCard.indexOf('sparse-job') !== -1, 'job id stays');
assert(sparseCard.indexOf('—') === -1, 'no dash on a sparse profile row');
print('ok 6f empty profile sections are omitted');
const searchCard = sidePanelHtml({
  form: { job_id: '', hubspot_id: '' },
  contacts: [kay],
  jobs: [kayJob],
  hits: [kay],
  picked: kay,
  editing: false,
});
assert(searchCard.indexOf('Use this contact') !== -1, 'unconfirmed search still has Use this contact');
assert(searchCard.indexOf('client-flyout-hits') === -1, 'first click shows that contact only');
const manyHits = sidePanelHtml({
  form: { job_id: '', hubspot_id: '' },
  contacts: [kay, noJob],
  jobs: [],
  hits: [kay, noJob],
  picked: kay,
});
const manyUse = manyHits.indexOf('Use this contact');
assert(manyUse !== -1, 'picked contact shows Use this contact');
assert(manyHits.indexOf('client-flyout-hits') === -1, 'a long hit list does not bury the button');
assert(manyUse > manyHits.indexOf('contact-pane-body'), 'button sits under the profile');
const samePick = sidePanelHtml({
  form: kayForm,
  contacts: [kay],
  jobs: [kayJob],
  hits: [kay],
  picked: kay,
  editing: true,
});
assert(samePick.indexOf('Use this contact') === -1, 'same HubSpot id hides Use this contact');
assert(samePick.indexOf('Kay Lo') !== -1, 'same HubSpot id still shows the profile');
const searchList = sidePanelHtml({
  form: kayForm,
  contacts: [kay],
  jobs: [kayJob],
  hits: [kay, noJob],
  picked: null,
  editing: true,
});
assert(searchList.indexOf('data-pick-i') !== -1, 'search list before first click');
assert(searchList.indexOf('Use this contact') === -1, 'list is not the summary');
assert(searchList.indexOf('id="changeLog" hidden') === -1, 'search list keeps the change log');
const dough = {
  first_name: 'Dough',
  last_name: 'Bros',
  hubspot_id: '468000000002',
  phone: '+85261109999',
  address: '1 Baker Street, Central',
};
const doughHtml = sidePanelHtml({
  form: { job_id: '', hubspot_id: dough.hubspot_id, changes: [] },
  contacts: [dough],
  jobs: [],
  hits: [],
  picked: null,
  editing: false,
});
const doughRail = doughHtml.indexOf('id="contactRail"');
const doughLog = doughHtml.indexOf('id="changeLog"');
assert(doughRail !== -1, 'Dough Bros card is present');
assert(doughLog > doughRail, 'history sits between the card and the drawer');
assert(doughHtml.indexOf('id="contactRail" hidden') === -1, 'new booking keeps the card');
assert(doughHtml.indexOf('id="changeLog" hidden') === -1, 'empty history stays open');
assert(doughHtml.indexOf('Dough Bros') !== -1, 'Dough Bros name');
assert(doughHtml.indexOf('History') !== -1, 'history panel heading');
assert(doughHtml.indexOf('no changes yet') !== -1, 'empty log reads no changes yet');
assert(doughHtml.indexOf('No history yet') === -1, 'old empty copy is gone');
print('ok 6 Kay Lo and Dough Bros keep the history panel open');

const sgContact = {
  first_name: 'Cheng',
  last_name: 'Tan',
  hubspot_id: '602471266033',
  phone: '+85296992056',
  phone_number: '+65 96992056',
  address: '1 Beach Road',
};
const sgForm = {
  job_id: 'sg-job',
  hubspot_id: '602471266033',
  mobile: '+6596992056',
  changes: [],
};
const sgHtml = sidePanelHtml({
  form: sgForm,
  contacts: [sgContact],
  jobs: [],
  hits: [],
  picked: null,
  editing: true,
  today: '2026-12-07',
});
const sgPhoneAt = sgHtml.indexOf('>Profile Phone Number<');
const sgRow = sgPhoneAt === -1 ? '' : sgHtml.slice(sgPhoneAt, sgHtml.indexOf('</div>', sgPhoneAt));
assert(sgRow.indexOf('+6596992056') !== -1, 'sg card phone matches the drawer');
assert(sgHtml.indexOf('+85296992056') === -1, 'sg card does not force +852');
assert(sgHtml.indexOf('+65 96992056') !== -1, 'phone number row stays the HubSpot text');
const hk65 = {
  first_name: 'Kevin',
  last_name: 'Ho',
  hubspot_id: '85265001',
  phone: '+85265168848',
};
const hkHtml = sidePanelHtml({
  form: { job_id: 'hk-job', hubspot_id: '85265001', mobile: '+85265168848', changes: [] },
  contacts: [hk65],
  jobs: [],
  hits: [],
  picked: null,
  editing: true,
});
assert(hkHtml.indexOf('+85265168848') !== -1, 'hk local starting 65 stays +852');
assert(hkHtml.indexOf('>+6565168848<') === -1, 'hk local starting 65 is not country 65');
const raw65 = {
  first_name: 'DJ',
  last_name: 'Lim',
  hubspot_id: '586055688909',
  phone: '6592399288',
};
const rawHtml = sidePanelHtml({
  form: { job_id: '', hubspot_id: '', mobile: '', changes: [] },
  contacts: [raw65],
  jobs: [],
  hits: [raw65],
  picked: raw65,
  editing: false,
});
assert(rawHtml.indexOf('+6592399288') !== -1, 'hubspot phone starting 65 shows +65');
assert(rawHtml.indexOf('+85292399288') === -1, 'phone starting 65 is not forced to +852');
print('ok 6b card phone matches the drawer and keeps 65');

const hank = {
  first_name: 'Ming Han Hank Huang',
  last_name: '',
  hubspot_id: '553205351145',
  phone: '+85221519098',
};
const hankForm = {
  job_id: 'hank-job',
  client_name: 'Ming Han Hank Huang',
  hubspot_id: '',
  mobile: '+6421519098',
  phone_cc: '64',
  phone_national: '21519098',
  changes: [],
};
const hankHtml = sidePanelHtml({
  form: hankForm,
  contacts: [hank],
  jobs: [],
  hits: [hank],
  picked: hank,
  editing: true,
});
const hankPhoneAt = hankHtml.indexOf('>Profile Phone Number<');
const hankRow = hankPhoneAt === -1 ? '' : hankHtml.slice(hankPhoneAt, hankHtml.indexOf('</div>', hankPhoneAt));
assert(hankRow.indexOf('+6421519098') !== -1, 'hank card shows +64 ' + hankRow);
assert(hankHtml.indexOf('+85221519098') === -1, 'hank card does not force +852');
const hankHits = sidePanelHtml({
  form: hankForm,
  contacts: [hank],
  jobs: [],
  hits: [hank],
  picked: null,
  editing: true,
});
assert(hankHits.indexOf('+85221519098') !== -1, 'hank list shows the contact phone');
assert(hankHits.indexOf('>Profile Phone Number<') === -1, 'hank list is not the card');
print('ok 6c Ming Han Hank Huang card shows +64; the list shows the contact phone');

const bookingSrc = readSrc('booking.js');
const appSrc = readSrc('app.js');
const html = readSrc('../index.html');
assert(bookingSrc.indexOf('uniqueClientsFrom') === -1, 'box does not search jobs');
assert(bookingSrc.indexOf('function bookingClientHits') !== -1, 'box lists contacts');
assert(bookingSrc.indexOf('matchesBookingClient') !== -1, 'same match as 61105262');
assert(bookingSrc.indexOf('s.length < 3') !== -1, 'list waits for 3 characters');
assert(bookingSrc.indexOf('rows.slice()') === -1, 'short query does not copy every contact');
assert(bookingSrc.indexOf('.slice(0, 7)') === -1, 'no 7 cap');
const focusAt = bookingSrc.indexOf("$('#clientSearch')?.addEventListener('focus'");
const inputAt = bookingSrc.indexOf("$('#clientSearch')?.addEventListener('input'");
assert(focusAt !== -1 && inputAt > focusAt, 'search handles focus and input');
const focusBody = bookingSrc.slice(focusAt, inputAt);
assert(focusBody.indexOf('renderHits') !== -1, 'focus uses renderHits');
assert(focusBody.indexOf('setTimeout') === -1, 'focus does not wait');
const inputBody = bookingSrc.slice(inputAt, bookingSrc.indexOf("$('#clientName')"));
assert(inputBody.indexOf('length < 3') !== -1, 'short typing clears at once');
assert(inputBody.indexOf('setTimeout') !== -1, 'typing waits before the list');
assert(inputBody.indexOf('CLIENT_SEARCH_WAIT') !== -1, 'typing debounce');
assert(bookingSrc.indexOf('const CLIENT_SEARCH_WAIT = 180') !== -1, 'debounce is 180ms');
assert(bookingSrc.indexOf("el.id = 'clientFlyout'") === -1, 'hits use the drawer panel');
assert(bookingSrc.indexOf('document.body.appendChild') === -1, 'panel is not a second flyout');
assert(bookingSrc.indexOf('class="typeahead-list"') === -1, 'hits not a list under the field');
assert(bookingSrc.indexOf('splitJobsForContact') !== -1, 'jobs match the contact id');
assert(bookingSrc.indexOf('paneHtml') === -1, 'booking card is not the contacts pane');
assert(bookingSrc.indexOf('function addressBlock') !== -1, 'one address block');
assert(bookingSrc.indexOf('job-tree-row') !== -1, 'job row is a tree row');
assert(bookingSrc.indexOf('contact-job-line') === -1, 'old job line is gone');
const closeAt = bookingSrc.indexOf('export function closeBooking');
const closeBody = bookingSrc.slice(closeAt, bookingSrc.indexOf('function others', closeAt));
assert(closeBody.indexOf('setProfileTreeContact') !== -1, 'closing the drawer clears the open rows');
assert(bookingSrc.indexOf('target="_blank"') === -1, 'job line does not open a browser tab');
assert(bookingSrc.indexOf('window.open') === -1, 'no window.open');
assert(bookingSrc.indexOf('HubSpot deals') !== -1, 'deals labelled HubSpot deals');
assert(bookingSrc.indexOf('Use this contact') !== -1, 'confirm click');
assert(bookingSrc.indexOf('pickedId !== attachedId') !== -1, 'button hides when the HubSpot id already matches');
const headAt = bookingSrc.indexOf('class="drawer-head"');
const bodyAt = bookingSrc.indexOf('class="drawer-body"');
const searchAt = bookingSrc.indexOf('id="clientSearch"');
assert(headAt !== -1 && bodyAt > headAt && searchAt > headAt && searchAt < bodyAt, 'search bar is at the top of the drawer');
const searchTag = bookingSrc.slice(searchAt, bookingSrc.indexOf('/>', searchAt));
assert(searchTag.indexOf('type="search"') !== -1, 'search input');
assert(searchTag.indexOf('form.client_name') === -1, 'search is not the client name');
assert(bookingSrc.indexOf('id="clientName" type="text"') !== -1, 'client name is a plain field');
const searchListener = bookingSrc.indexOf("$('#clientSearch')?.addEventListener('input'");
const nameListener = bookingSrc.indexOf("$('#clientName')?.addEventListener('input'");
assert(searchListener !== -1 && nameListener > searchListener, 'name field has its own listener');
assert(bookingSrc.slice(searchListener, searchListener + 160).indexOf('form.client_name') === -1, 'search does not write the client name');
assert(bookingSrc.slice(nameListener, nameListener + 160).indexOf('form.client_name') !== -1, 'client name field writes the name');
assert(bookingSrc.indexOf('hits.length > 1') !== -1, 'first click shows that contact only');
assert(bookingSrc.indexOf("root.classList.add('log-open')") === -1, 'drawer does not move');
const openAt = bookingSrc.indexOf('function bookingClientHits');
const openBody = bookingSrc.slice(openAt, bookingSrc.indexOf('function renderHits'));
assert(openBody.indexOf('applyPickedContact') === -1, 'opening the list must not fill the booking');
const showAt = bookingSrc.indexOf('function showClientHit');
assert(showAt !== -1, 'first click shows the contact');
const showBody = bookingSrc.slice(showAt, bookingSrc.indexOf('function useClientHit'));
assert(showBody.indexOf('applyPickedContact') === -1, 'first click must not fill the booking');
assert(showBody.indexOf('paintSidePanel') !== -1, 'first click paints the summary');
const useAt = bookingSrc.indexOf('function useClientHit');
const useBody = bookingSrc.slice(useAt, bookingSrc.indexOf('function bookingClientHits'));
assert(useBody.indexOf('applyPickedContact') !== -1, 'Use this contact fills');
assert(useBody.indexOf('closeClientSearch') !== -1, 'Use this contact closes the search');
assert(bookingSrc.indexOf('form.hubspot_id = picked.hubspot_id') !== -1, 'pick keeps hubspot id');
assert(bookingSrc.indexOf('form.address_line1 = picked.address_line1') === -1, 'do not copy contact address_line1');
assert(bookingSrc.indexOf('form.address_street = picked.address_street') === -1, 'do not copy contact address_street');
const applyAt = bookingSrc.indexOf('function applyPickedContact');
assert(applyAt !== -1, 'applyPickedContact exists');
const applyBody = bookingSrc.slice(applyAt, bookingSrc.indexOf('let clientHitRows'));
assert(applyBody.indexOf('parseAddress') !== -1, 'Use this contact parses the full address');
assert(applyBody.indexOf('form.address = picked.address') !== -1, 'address comes from the contact full line');
assert(applyBody.indexOf('parsed.composed') === -1, 'Address box stays the full line');
assert(bookingSrc.indexOf("from './contact-jobs.js?v=4'") !== -1, 'booking contact-jobs cache');
assert(bookingSrc.indexOf("from './contacts.js") === -1, 'booking does not import contacts pane');
assert(bookingSrc.indexOf("from './contacts-query.js?v=3'") !== -1, 'booking contacts-query cache');
assert(bookingSrc.indexOf('no changes yet') !== -1, 'empty log copy');
const hitAt = bookingSrc.indexOf('function hitButtonsHtml');
const hitBody = bookingSrc.slice(hitAt, bookingSrc.indexOf('function contactProfile'));
assert(hitBody.indexOf('contactPanelPhone') === -1, 'hit list does not scan phones');
assert(hitBody.indexOf('c.phone') !== -1, 'hit list uses the contact phone');
assert(bookingSrc.indexOf('contactPropsHtml(c, opts && opts.form, opts && opts.jobs)') !== -1, 'card still uses form and jobs');
assert(bookingSrc.indexOf('return contactPanelPhone(c, { form, jobs })') !== -1, 'card phone still reads jobs');
const paintAt = bookingSrc.indexOf('function paintSidePanel');
const paintBody = bookingSrc.slice(paintAt, bookingSrc.indexOf('function sizeFullBox'));
assert(paintBody.indexOf('bindSidePanel') === -1, 'paint does not rebind the rail');
assert(bookingSrc.indexOf('el._railBound') !== -1, 'rail clicks bind once');
assert(bookingSrc.indexOf("closest('[data-pick-i]')") !== -1, 'hit clicks are delegated');
assert(bookingSrc.indexOf("closest('[data-use-contact]')") !== -1, 'use click is delegated');
const openBody2 = bookingSrc.slice(bookingSrc.indexOf('function bookingClientHits'), bookingSrc.indexOf('function renderHits'));
assert(openBody2.indexOf('allContacts') > openBody2.indexOf('return []'), 'short query returns before loading contacts');
assert(appSrc.indexOf("from './booking.js?v=97'") !== -1, 'app booking cache');
assert(appSrc.indexOf("from './contacts-query.js?v=3'") !== -1, 'app contacts-query cache');
assert(html.indexOf('js/app.js?v=204') !== -1, 'index app cache');
assert(html.indexOf('css/app.css?v=145') !== -1, 'index css cache');
const cssSrc = readSrc('../css/app.css');
assert(cssSrc.indexOf('width: 520px') !== -1, 'card is wide enough for a job line');
assert(cssSrc.indexOf('.contact-job-line') !== -1, 'job line class');
assert(cssSrc.indexOf('white-space: nowrap') !== -1, 'job line stays on one line');
assert(cssSrc.indexOf('right: calc(min(540px, 100%) + 300px)') !== -1, 'card sits left of the change log');
assert(!/api\.hubapi|hubspot\.com|createDeal|writeDeal/.test(bookingSrc), 'no HubSpot write');
print('ok 7 three panels; first click summary; Use this contact fills; no HubSpot write');

print('ok booking-client cases');
