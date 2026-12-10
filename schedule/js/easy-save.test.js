import { clientCardName } from './board.js';
import { bridgeJobTransactions, commitBooking, newBookingPrefill, storedClientName, storedDocRef, stripDocRef } from './booking.js';
import { emptyUnits } from './utils.js';
import { TEAMS } from './config.js';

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

function memoryIo() {
  const jobs = [];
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

const io = memoryIo();
const today = '2026-12-15';
const boardTeams = [...TEAMS];

// 1. New booking → team and date. Type nothing. Save. Job on that team/day. Name is —.
const prefill = newBookingPrefill({ date: today, boardTeams });
assert(prefill.date === today, '1 date ' + prefill.date);
assert(!!prefill.team_lead, '1 team missing');
assert(prefill.team_lead === boardTeams[0], '1 first board team ' + prefill.team_lead);
const r1 = commitBooking(blankForm(prefill), 'confirmed', io);
assert(!r1.error, '1 error ' + r1.error);
assert(r1.job.date === today, '1 job date');
assert(r1.job.team_lead === prefill.team_lead, '1 job team');
assert(r1.job.client_name === '', '1 stored name ' + JSON.stringify(r1.job.client_name));
assert(storedClientName(r1.job.client_name) === '', '1 storedClientName');
assert(clientCardName(r1.job.client_name) === '—', '1 card ' + clientCardName(r1.job.client_name));
assert(io.jobs.length === 1, '1 jobs ' + io.jobs.length);
print('ok 1 blank save on ' + r1.job.team_lead + ' ' + r1.job.date + ' card ' + clientCardName(r1.job.client_name));

// 2. Same drawer: name only, no phone. Save. Job appears with that name.
const r2 = commitBooking(blankForm({
  ...prefill,
  client_name: 'Ada',
  mobile: '',
}), 'confirmed', io);
assert(!r2.error, '2 error ' + r2.error);
assert(r2.job.client_name === 'Ada', '2 name');
assert(!r2.job.mobile, '2 phone empty');
assert(r2.job.date === today && r2.job.team_lead === prefill.team_lead, '2 team/day');
assert(io.jobs.length === 2, '2 jobs');
print('ok 2 name-only Ada');

// 3. Same drawer: phone only, no name. Save. Job appears. Name is —.
const r3 = commitBooking(blankForm({
  ...prefill,
  client_name: '',
  mobile: '+85291234567',
  phone_cc: '852',
  phone_national: '91234567',
}), 'confirmed', io);
assert(!r3.error, '3 error ' + r3.error);
assert(r3.job.client_name === '', '3 stored name');
assert(clientCardName(r3.job.client_name) === '—', '3 card');
assert(r3.job.mobile === '+85291234567', '3 mobile ' + r3.job.mobile);
assert(io.jobs.length === 3, '3 jobs');
print('ok 3 phone-only card —');

// 4. Clear team in the drawer, Save. Toast. No write.
const before = io.jobs.length;
const r4 = commitBooking(blankForm({
  date: today,
  team_lead: '',
  client_name: 'NoTeam',
}), 'confirmed', io);
assert(r4.error === 'Date and team are required', '4 toast ' + r4.error);
assert(!r4.job, '4 wrote');
assert(io.jobs.length === before, '4 count');
print('ok 4 missing team no write');

// 5. Edit an existing named job, clear the name, Save. Name becomes —. Job stays.
const named = commitBooking(blankForm({
  ...prefill,
  client_name: 'Priya',
}), 'confirmed', io);
const id = named.job.job_id;
const r5 = commitBooking(blankForm({
  ...prefill,
  job_id: id,
  client_name: '',
}), 'confirmed', io);
assert(!r5.error, '5 error ' + r5.error);
assert(r5.job.job_id === id, '5 id');
assert(r5.job.client_name === '', '5 stored name');
assert(clientCardName(r5.job.client_name) === '—', '5 card');
assert(io.jobs.filter((j) => j.job_id === id).length === 1, '5 still one');
print('ok 5 cleared name stays as —');

print('ok 5 easy-save cases');

// 6. Blank payment persists blank. A receipt does not change payment. Free stays Free. Empty receipt stays empty.
const r6 = commitBooking(blankForm(prefill), 'confirmed', io);
assert(r6.job.payment === '', '6 blank payment ' + JSON.stringify(r6.job.payment));
assert(r6.job.receipt === '', '6 empty receipt ' + JSON.stringify(r6.job.receipt));
assert(r6.job.payment_status === '', '6 blank status ' + JSON.stringify(r6.job.payment_status));
assert(r6.job.transactions.length === 1, '6 one transaction');
const r6b = commitBooking(blankForm({ ...prefill, receipt: ' R-12 ', payment: '' }), 'confirmed', io);
assert(r6b.job.receipt === 'R 12', '6b receipt stored ' + JSON.stringify(r6b.job.receipt));
assert(r6b.job.payment === '', '6b receipt leaves payment blank ' + r6b.job.payment);
assert(r6b.job.payment_status === '', '6b blank status');
assert(r6b.job.transactions.length === 1 && r6b.job.transactions[0].receipt === 'R 12', '6b transaction receipt');
const r6c = commitBooking(blankForm({ ...prefill, receipt: 'R-9', payment: 'Unpaid' }), 'confirmed', io);
assert(r6c.job.receipt === 'R 9', '6c receipt stored');
assert(r6c.job.payment === 'Unpaid', '6c Unpaid stays Unpaid');
assert(r6c.job.payment_status === 'UNPAID', '6c status UNPAID');
assert(r6c.job.transactions[0].payment === 'Unpaid', '6c transaction payment');
const r6d = commitBooking(blankForm({ ...prefill, receipt: 'R-3', payment: 'Free' }), 'confirmed', io);
assert(r6d.job.payment === 'Free', '6d Free stays Free');
const r6e = commitBooking(blankForm({ ...prefill, receipt: '', payment: 'Unpaid' }), 'confirmed', io);
assert(r6e.job.payment === 'Unpaid', '6e empty receipt leaves Unpaid');
assert(r6e.job.receipt === '', '6e receipt empty');
const r6f = commitBooking(blankForm({ ...prefill, receipt: 'R-4', payment: 'PayMe' }), 'confirmed', io);
assert(r6f.job.payment === 'PayMe', '6f method stays');
print('ok 6 receipt does not change payment');

assert(stripDocRef('invoice', 'Inv 5291') === '5291', '7 strip Inv');
assert(stripDocRef('invoice', 'INV-5291') === '5291', '7 strip INV-');
assert(stripDocRef('invoice', 'Invoice 5291') === '5291', '7 strip Invoice');
assert(stripDocRef('receipt', 'R 1381') === '1381', '7 strip R');
assert(stripDocRef('receipt', 'Rec 1381') === '1381', '7 strip Rec');
assert(stripDocRef('receipt', 'Receipt-1381') === '1381', '7 strip Receipt');
assert(stripDocRef('credit_note', 'CN 12') === '12', '7 strip CN');
assert(stripDocRef('credit_note', 'Credit note 12') === '12', '7 strip Credit note');
assert(storedDocRef('invoice', 'Inv 5291') === 'Inv 5291', '7 paste Inv 5291');
assert(storedDocRef('invoice', '5291') === 'Inv 5291', '7 number Inv');
assert(storedDocRef('receipt', '1381') === 'R 1381', '7 number R');
assert(storedDocRef('credit_note', '12') === 'CN 12', '7 number CN');
assert(storedDocRef('invoice', '') === '', '7 empty invoice');
assert(storedDocRef('credit_note', '  ') === '', '7 empty CN');
const r7 = commitBooking(blankForm({ ...prefill, invoice: 'Inv 5291', receipt: '1381', credit_note: 'CN-12' }), 'confirmed', io);
assert(r7.job.invoice === 'Inv 5291', '7 save invoice ' + r7.job.invoice);
assert(r7.job.receipt === 'R 1381', '7 save receipt ' + r7.job.receipt);
assert(r7.job.credit_note === 'CN 12', '7 save CN ' + r7.job.credit_note);
const r7b = commitBooking(blankForm({ ...prefill, credit_note: '12', payment: '' }), 'confirmed', io);
assert(r7b.job.credit_note === 'CN 12', '7b CN stored');
assert(r7b.job.payment === '', '7b CN does not set Paid');
const r7c = commitBooking(blankForm({ ...prefill, invoice: '', receipt: '', credit_note: '' }), 'confirmed', io);
assert(r7c.job.invoice === '', '7c empty invoice');
assert(r7c.job.receipt === '', '7c empty receipt');
assert(r7c.job.credit_note === '', '7c empty CN');
print('ok 7 Inv R CN number fields');

const opened = bridgeJobTransactions({
  payment: 'PayMe',
  amount: 800,
  invoice: 'Inv 5291',
  receipt: 'R 12',
  credit_note: 'CN 4',
  job_type: 'cleaning',
}, 'open');
assert(opened.length === 1, '8 legacy job opens as one transaction');
assert(opened[0].payment === 'PayMe', '8 open payment');
assert(opened[0].amount === 800, '8 open amount');
assert(opened[0].invoice === '5291', '8 open invoice digits');
assert(opened[0].receipt === '12', '8 open receipt digits');
assert(opened[0].credit_note === '4', '8 open credit note digits');
const paidOpen = bridgeJobTransactions({ payment: 'Paid', amount: 10 }, 'open');
assert(paidOpen.length === 1 && paidOpen[0].payment === 'Paid', '8 a stored Paid still opens');
const emptyList = bridgeJobTransactions({ payment: 'Unpaid', transactions: [] }, 'open');
assert(emptyList.length === 1 && emptyList[0].payment === 'Unpaid', '8 empty array uses the single fields');
const prefer = bridgeJobTransactions({
  payment: 'Cash',
  amount: 1,
  transactions: [
    { payment: 'Cheque', amount: 20, invoice: 'Inv 1', receipt: '', credit_note: '' },
    { payment: 'PayMe', amount: 30, invoice: '', receipt: 'R 2', credit_note: '' },
  ],
}, 'open');
assert(prefer.length === 2 && prefer[0].payment === 'Cheque' && prefer[1].payment === 'PayMe', '8 stored array wins');
assert(prefer[1].receipt === '2', '8 second receipt opens as digits');
const one = bridgeJobTransactions({
  job_type: 'cleaning',
  transactions: [{ payment: 'Cash', amount: 100, invoice: '11', receipt: '22', credit_note: '' }],
}, 'save');
assert(one.transactions.length === 1, '8 one transaction is stored');
assert(one.payment === 'Cash' && one.amount === 100 && one.invoice === 'Inv 11' && one.receipt === 'R 22', '8 one transaction writes the single fields');
const two = bridgeJobTransactions({
  job_type: 'cleaning',
  transactions: [
    { payment: 'PayMe', amount: 200, invoice: '1', receipt: '', credit_note: '' },
    { payment: 'Cheque', amount: 50, invoice: '', receipt: '9', credit_note: '' },
  ],
}, 'save');
assert(two.transactions.length === 2, '8 two transactions are stored');
assert(two.payment === undefined && two.invoice === undefined, '8 two transactions do not reverse onto the single fields');
assert(two.transactions[1].payment === 'Cheque' && two.transactions[1].receipt === 'R 9', '8 second transaction is stored');
const r8 = commitBooking(blankForm({
  ...prefill,
  client_name: 'Ada',
  notes: 'gate',
  transactions: [
    { payment: 'Bank Transfer/FPS', amount: 400, invoice: '10', receipt: '', credit_note: '' },
    { payment: 'Cash', amount: 80, invoice: '', receipt: '7', credit_note: '3' },
  ],
}), 'confirmed', io);
assert(!r8.error, '8 error ' + r8.error);
assert(r8.job.transactions.length === 2, '8 job stores both');
assert(r8.job.payment === 'Bank Transfer/FPS', '8 board still reads the first payment');
assert(r8.job.amount === 400 && r8.job.invoice === 'Inv 10', '8 first money fields stay on the job');
assert(r8.job.transactions[1].payment === 'Cash' && r8.job.transactions[1].receipt === 'R 7', '8 second payment and receipt');
assert(r8.job.transactions[1].credit_note === 'CN 3', '8 second credit note');
assert(r8.job.client_name === 'Ada' && r8.job.notes === 'gate', '8 name and notes stay');
const r8b = commitBooking(blankForm({
  ...prefill,
  job_type: 'service',
  amount: 500,
  payment: 'Cash',
}), 'confirmed', io);
assert(r8b.job.amount == null && r8b.job.transactions[0].amount == null, '8 service amount stays empty');
assert(r8b.job.payment === 'Cash', '8 service payment stays');
print('ok 8 transactions round trip');
