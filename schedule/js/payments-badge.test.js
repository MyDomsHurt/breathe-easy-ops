import { isCompanyDay, isCrewNote } from './team-day.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = [
  name,
  './' + name,
  'schedule/js/' + name,
  'schedule/' + name,
  'schedule/css/' + name,
  '../' + name,
  '../css/' + name,
  '../../' + name,
];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

function fnBody(src, name) {
  const start = src.indexOf('function ' + name);
  if (start < 0) fail('missing ' + name);
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  fail('unclosed ' + name);
}

const app = readSrc('app.js');
const css = readSrc('app.css');
let jobs = [];
function allJobs() { return jobs; }
const invoicePaymentCount = eval(
  fnBody(app, 'paymentKey') + '\n'
  + fnBody(app, 'isCancelledJob') + '\n'
  + fnBody(app, 'invoicePaymentCount') + '\n'
  + 'invoicePaymentCount\n'
);

function job(id, payment, extra) {
  return { job_id: id, client_name: id, payment, source: 'test', ...(extra || {}) };
}

jobs = [
  job('inv', 'Invoice'),
  job('lower', 'invoice'),
  job('upper', 'INVOICE'),
  job('spaced', ' Invoice '),
  job('unpaid', 'Unpaid'),
  job('deposit', 'Deposit'),
  job('paid', 'Paid'),
  job('free', 'Free'),
  job('blank', ''),
  job('number', 'Paid', { invoice: 'Inv 100' }),
  job('gone', 'Invoice', { deleted: true }),
  job('gone-str', 'Invoice', { deleted: 'true' }),
  job('cancel', 'Invoice', { cancelled: true }),
  job('crew', 'Invoice', { source: 'team-day-crew' }),
  job('holiday', 'Invoice', { source: 'company-day' }),
];
const before = jobs.map((j) => j.payment + '|' + j.job_id);
assert(invoicePaymentCount() === 4, '1 invoice count ' + invoicePaymentCount());
assert(jobs.map((j) => j.payment + '|' + j.job_id).join() === before.join(), '1 jobs stay');
print('ok 1 Invoice counts; Unpaid and Deposit stay out');

jobs = [];
assert(invoicePaymentCount() === 0, '2 zero');
const nav = fnBody(app, 'paintPaymentsNav');
assert(nav.indexOf('badge.hidden = count === 0') !== -1, '2 hidden at zero');
assert(nav.indexOf('[data-nav="payments"]') !== -1, '2 payments tab');
assert(nav.indexOf('nav-pay-badge') !== -1, '2 badge class');
const paintAt = app.indexOf('function paint()');
assert(paintAt !== -1, '2 paint');
assert(app.slice(paintAt, paintAt + 900).indexOf('paintPaymentsNav()') !== -1, '2 paint refreshes the badge');
assert(app.indexOf('subscribe(paint)') !== -1, '2 store change paints');
print('ok 2 a zero count hides the badge and paint refreshes it');

const ruleStart = css.indexOf('.nav-pay-badge {');
const ruleEnd = css.indexOf('.nav-pay-badge[hidden]');
assert(ruleStart !== -1 && ruleEnd > ruleStart, '3 badge rule');
const rule = css.slice(ruleStart, ruleEnd);
assert(rule.indexOf('position: absolute') !== -1, '3 absolute');
assert(rule.indexOf('top:') !== -1 && rule.indexOf('right:') !== -1, '3 top-right');
assert(rule.indexOf('#dc2626') !== -1, '3 red');
assert(css.indexOf('button[data-nav="payments"]') !== -1, '3 payments position');
assert(css.indexOf('.nav-pay-badge[hidden] { display: none; }') !== -1, '3 hidden');
print('ok 3 the badge sits on the top-right of Payments');

print('ok payments-badge cases');
