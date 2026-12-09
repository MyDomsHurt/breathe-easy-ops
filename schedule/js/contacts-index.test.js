import { CREW_SOURCE } from './team-day.js';
import {
  acceptContactFilters,
  acceptContactSnapshot,
  acceptJobStore,
  chosenContactId,
  contactFilterOptions,
  contactJobs,
  contactRowGen,
  contactRowPhone,
  contactRows,
  contactSourceCount,
} from './contacts-index.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

const ada = {
  hubspot_id: '1',
  first_name: 'Ada',
  last_name: 'Lo',
  phone: '+85290000001',
  deals: 2,
  stream: 'Ads',
  tag: 'VIP',
  language: 'EN',
};
const ben = {
  hubspot_id: '2',
  first_name: 'Ben',
  last_name: 'Wu',
  phone: '+85290000002',
  deals: 0,
  stream: 'Ads',
  tag: '',
  language: 'ZH',
};
const hank = {
  hubspot_id: '553205351145',
  first_name: 'Ming Han Hank Huang',
  last_name: '',
  phone: '+85221519098',
  deals: 1,
};

acceptContactSnapshot([ada, ben, hank], { all: false, query: '', sort: 'name' });
assert(contactSourceCount() === 3, 'snapshot kept');
assert(contactRows().length === 2, 'deals filter drops Ben');
assert(contactRows().map((row) => row.name).join('|') === 'Ada Lo|Ming Han Hank Huang', 'name sort');
const options = contactFilterOptions();
assert(options.stream.join(',') === 'Ads', 'stream options');
assert(options.language.join(',') === 'EN,ZH', 'language options');

const gen = contactRowGen();
acceptJobStore([
  {
    job_id: 'name-first',
    date: '2026-01-01',
    time: '09:00',
    client_name: 'Ada Lo',
    mobile: '+85211111111',
    phone_cc: '852',
    phone_national: '11111111',
    hubspot_id: '',
  },
  {
    job_id: 'id-second',
    date: '2026-02-01',
    time: '10:00',
    client_name: 'Ada Lo',
    mobile: '+85222222222',
    phone_cc: '852',
    phone_national: '22222222',
    hubspot_id: '1',
  },
  {
    job_id: 'hank-job',
    date: '2026-03-01',
    time: '11:00',
    client_name: 'Ming Han Hank Huang',
    mobile: '+6421519098',
    phone_cc: '64',
    phone_national: '21519098',
    hubspot_id: '',
  },
  {
    job_id: 'crew',
    date: '2026-03-02',
    source: CREW_SOURCE,
    hubspot_id: '1',
    client_name: 'Ada Lo',
  },
  {
    job_id: 'deleted',
    date: '2026-04-01',
    deleted: true,
    hubspot_id: '1',
    client_name: 'Ada Lo',
    mobile: '+85233333333',
  },
  {
    job_id: 'older',
    date: '2026-01-15',
    time: '08:00',
    hubspot_id: '1',
    client_name: 'Someone',
    mobile: '+85244444444',
    phone_cc: '852',
    phone_national: '44444444',
  },
], { all: false, query: '', sort: 'name' }, '1');

assert(contactRowPhone('1') === '+85222222222', 'id phone wins over an earlier name ' + contactRowPhone('1'));
assert(contactRowPhone('553205351145') === '+6421519098', 'name phone ' + contactRowPhone('553205351145'));
const adaJobs = contactJobs('1').map((job) => job.job_id);
assert(adaJobs.join(',') === 'id-second,older', 'jobs sorted, crew and deleted dropped ' + adaJobs.join(','));
assert(contactRowGen() !== gen, 'visible phone rebuilds the row list');

const held = contactRowGen();
const again = acceptJobStore([
  {
    job_id: 'id-second',
    date: '2026-02-01',
    time: '10:00',
    client_name: 'Ada Lo',
    mobile: '+85222222222',
    phone_cc: '852',
    phone_national: '22222222',
    hubspot_id: '1',
  },
  {
    job_id: 'older',
    date: '2026-01-15',
    time: '08:00',
    hubspot_id: '1',
    mobile: '+85244444444',
    phone_cc: '852',
    phone_national: '44444444',
  },
  {
    job_id: 'hank-job',
    date: '2026-03-01',
    time: '11:00',
    client_name: 'Ming Han Hank Huang',
    mobile: '+6421519098',
    phone_cc: '64',
    phone_national: '21519098',
  },
], null, '1');
assert(again.rowsChanged === false, 'same phones do not rebuild rows');
assert(contactRowGen() === held, 'row generation stays');
assert(chosenContactId('1') === '1', 'selection is not a rebuild');

const tailGen = contactRowGen();
acceptContactSnapshot([
  { hubspot_id: '9', first_name: 'Tai', last_name: 'L', phone: '+85291234567', deals: 3 },
], { all: false, query: '', sort: 'name' });
acceptJobStore([
  {
    job_id: 'tail',
    date: '2026-05-01',
    client_name: 'Other Person',
    hubspot_id: '8',
    mobile: '+85291234567',
    phone_cc: '852',
    phone_national: '91234567',
  },
], null, '9');
assert(contactRowPhone('9') === '+85291234567', 'tail and country code ' + contactRowPhone('9'));
assert(contactJobs('9').length === 0, 'tail match is not a job for this id');
assert(contactRowGen() !== tailGen, 'new snapshot rebuilds rows');

const own = contactRowPhone('9');
acceptJobStore([], null, '9');
assert(contactRowPhone('9') === own || contactRowPhone('9').indexOf('91234567') !== -1, 'own phone remains ' + contactRowPhone('9'));

const filterGen = contactRowGen();
const filtered = acceptContactFilters({ all: false, query: 'no-such-person', sort: 'name' });
assert(filtered === true, 'search rebuilds');
assert(contactRows().length === 0, 'search drops the row');
assert(contactRowGen() !== filterGen, 'search bumps the row list');
assert(chosenContactId('9') === '', 'missing selection is empty');

print('ok contacts-index');
