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
    'td/' + name,
    'td/js/' + name,
    '../' + name,
    '../td/' + name,
    '../css/' + name,
    'td/css/' + name,
  ];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const src = readSrc('app.js');
const css = readSrc('app.css');
const html = readSrc('index.html');

const cardAt = src.indexOf('function jobCard');
assert(cardAt !== -1, '1 jobCard');
const cardBody = src.slice(cardAt, src.indexOf('function bindCardClicks'));
assert(cardBody.indexOf('job-time') !== -1, '1 time');
assert(cardBody.indexOf('job-client') !== -1, '1 client');
assert(cardBody.indexOf('acsCellsHtml') !== -1, '1 acs column');
assert(cardBody.indexOf('job-pip') !== -1, '1 status pip');
const row = cardBody.slice(cardBody.indexOf('job-card job-row'));
assert(row.indexOf('job-time') < row.indexOf('acsCellsHtml'), '1 time then units');
assert(row.indexOf('acsCellsHtml') < row.indexOf('job-client'), '1 units then client');
assert(row.indexOf('job-client') < row.indexOf('job-pip'), '1 client then pip');
assert(cardBody.indexOf('Back to office') !== -1, '1 back to office row');
assert(cardBody.indexOf('detailed-phone') === -1, '1 phone stays off the row');
assert(cardBody.indexOf('job-address') !== -1, '1 full address on the row');
assert(cardBody.indexOf('billingAddressHtml') !== -1, '1 billing street, city, and district');
assert(cardBody.indexOf('displayAddress(') === -1, '1 row does not use the main address');
assert(cardBody.indexOf('j.address') === -1, '1 row does not read address');
assert(cardBody.indexOf('jobNotesLine') !== -1, '1 notes line under the address');
assert(cardBody.indexOf('compact-addr') === -1, '1 no booking address class');
const notesFn = src.slice(src.indexOf('function jobNotesLine'), cardAt);
assert(notesFn.indexOf('job-notes') !== -1, '1 notes class');
assert(notesFn.indexOf('j.notes') !== -1, '1 Notes 1');
assert(notesFn.indexOf('notes_long') === -1, '1 not Notes 2');
assert(notesFn.indexOf("if (!notes) return ''") !== -1, '1 notes only when set');
assert(cardBody.indexOf('compact-pay') === -1, '1 no pay stamp');
assert(cardBody.indexOf('Unpaid') === -1, '1 no Unpaid word');
assert(cardBody.indexOf('Service') === -1, '1 no Service');
assert(cardBody.indexOf('border-left') === -1, '1 no coloured edge');
assert(cardBody.indexOf('day-heading-date') === -1, '1 no date in jobCard');
assert(cardBody.indexOf('day-whos-on') === -1, '1 no team line in jobCard');
assert(cardBody.indexOf('formatDayHeading') === -1, '1 date stays out of jobCard');
print('ok 1 job row is time, units, client, status pip');

const lunchAt = src.indexOf('function cardsWithLunch');
const lunchBody = src.slice(lunchAt, src.indexOf('function dayLunchHtml'));
assert(lunchBody.indexOf('lunchRowHtml') !== -1, '2 lunch is a row in the list');
assert(lunchBody.indexOf('jobCard') !== -1, '2 cardsWithLunch paints jobs');
const byDateAt = src.indexOf('function renderByDate');
const byDateBody = src.slice(byDateAt, src.indexOf('function renderByTeam'));
assert(byDateBody.indexOf('dayLunchHtml') === -1, '2 lunch is not in the day header');
assert(byDateBody.indexOf('cardsWithLunch') !== -1, '2 lunch via cardsWithLunch');
assert(byDateBody.indexOf('day-header-sticky') !== -1, '2 day header');
assert(byDateBody.indexOf('new booking') === -1, '2 no new booking');
assert(byDateBody.indexOf('draggable') === -1, '2 no drag');
assert(byDateBody.indexOf('close button') === -1 && byDateBody.indexOf('data-day-full') === -1, '2 no close button');
print('ok 2 lunch is a row in that day list at its time');

const whenAt = src.indexOf('function dayWhenBadge');
const whenBody = src.slice(whenAt, src.indexOf('function sortJobs'));
assert(whenBody.indexOf('Today') !== -1, '3 Today helper stays');
assert(whenBody.indexOf('Tomorrow') === -1, '3 Tomorrow is not a badge');
assert(byDateBody.indexOf('dayStripLabel') !== -1, '3 one-line date header');
assert(byDateBody.indexOf('is-closed') !== -1, '3 closed class');
assert(byDateBody.indexOf('is-open') !== -1, '3 open class');
assert(css.indexOf('.day-section.is-open') !== -1, '3 open day');
assert(css.indexOf('background: #fff') === -1, '3 no white panel');
assert(css.indexOf('#ffffff') === -1, '3 no pure white');
assert(css.indexOf('.day-section.is-closed') !== -1, '3 closed day');
assert(css.indexOf('#e8eef3') === -1, '3 no closed grey fill');
assert(css.indexOf('#1c2127') !== -1, '3 dark background');
assert(css.indexOf('#86efac') === -1, '3 today is not a green box');
assert(css.indexOf('day-flag-tomorrow') === -1, '3 no tomorrow badge style');
print('ok 3 one background, no white panel, today is not a green box');

assert(html.indexOf('css/app.css?v=71') !== -1, '4 css cache');
assert(html.indexOf('js/app.js?v=82') !== -1, '4 js cache');
assert(html.indexOf('Performance') === -1, '4 Performance stays gone');
assert(html.indexOf('id="be-app-switch"') !== -1, '4 Live Schedule header');
print('ok 4 cache css/app.css?v=71 js/app.js?v=82; no Performance');

function fnBody(src, name) {
  const start = src.indexOf('function ' + name);
  if (start < 0) fail('missing ' + name);
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  fail('unclosed ' + name);
}

eval(
  fnBody(src, 'esc') + '\n' +
  fnBody(src, 'jobTypeOf') + '\n' +
  fnBody(src, 'compactTypeMark') + '\n' +
  fnBody(src, 'compactTypeBadge') + '\n' +
  'globalThis.__jobTypeOf = jobTypeOf;\n' +
  'globalThis.__compactTypeMark = compactTypeMark;\n' +
  'globalThis.__compactTypeBadge = compactTypeBadge;\n'
);

assert(globalThis.__jobTypeOf({ job_type: 'influencer' }) === 'influencer', '5 influencer type');
assert(globalThis.__compactTypeMark({ job_type: 'influencer' }).label === 'Collab', '5 influencer is Collab');
assert(globalThis.__compactTypeMark({ job_type: 'influencer' }).kind === 'collab', '5 Collab kind');
assert(globalThis.__compactTypeBadge({ job_type: 'influencer' }).indexOf('Collab') !== -1, '5 Collab badge text');
assert(globalThis.__compactTypeBadge({ job_type: 'influencer' }).indexOf('is-collab') !== -1, '5 Collab class');
assert(globalThis.__compactTypeMark({ job_type: 'return' }).label === 'Return', '5 return is Return');
assert(globalThis.__compactTypeBadge({ is_return: true }).indexOf('Return') !== -1, '5 return job shows Return');
assert(globalThis.__compactTypeMark({ job_type: 'inspection' }).label === 'Inspection', '5 inspection is Inspection');
assert(globalThis.__compactTypeMark({ job_type: 'other' }).label === 'Other', '5 other is Other');
assert(globalThis.__compactTypeMark({ job_type: 'cleaning' }) == null, '5 cleaning has no type badge');
assert(css.indexOf('#7c3aed') === -1, '5 no collab purple on the list');
assert(css.indexOf('#075985') === -1, '5 no brand blue');
assert(css.indexOf('#4a5d23') !== -1, '5 paid green');
assert(css.indexOf('#c9a227') !== -1, '5 note yellow');
assert(css.indexOf('#2e4a6e') !== -1, '5 date blue');
assert(css.indexOf('#f87171') !== -1, '5 unpaid red');
const clearCss = css.slice(css.indexOf('.job-pip.is-clear'), css.indexOf('.job-pip.is-note'));
assert(clearCss.indexOf('#4a5d23') !== -1 || clearCss.indexOf('var(--army-green)') !== -1, '5 clear pip is army green');
const noteCss = css.slice(css.indexOf('.job-pip.is-note'), css.indexOf('.job-pip.is-problem'));
assert(noteCss.indexOf('#c9a227') !== -1 || noteCss.indexOf('var(--army-yellow)') !== -1, '5 note pip is army yellow');
const dateCss = css.slice(css.indexOf('.day-heading-date {'), css.indexOf('.day-whos-on'));
assert(dateCss.indexOf('font-size: 16px') !== -1, '5 date header is larger');
assert(dateCss.indexOf('var(--banner-ink)') !== -1, '5 date banner uses its own ink');
const dateBar = css.slice(css.indexOf('.day-header-sticky {'), css.indexOf('.day-section > .grid'));
assert(dateBar.indexOf('#2e4a6e') !== -1 || dateBar.indexOf('var(--army-blue)') !== -1, '5 date bar is blue');
assert(css.indexOf('.job-pip') !== -1, '5 status pip');
assert(css.indexOf('height: 36px') !== -1, '5 lunch row stays 36px');
assert(css.indexOf('font-size: 13px') !== -1, '5 body 13px');
assert(css.indexOf('font-size: 11px') !== -1, '5 label 11px');
const timeCss = css.slice(css.indexOf('.job-time {'), css.indexOf('.job-client {'));
assert(timeCss.indexOf('var(--time)') !== -1, '5 time is yellow');
assert(timeCss.indexOf('font-size: 16px') !== -1, '5 row time is 16px');
assert(css.indexOf('#f5d76e') !== -1, '5 dark time is brighter yellow');
const clientCss = css.slice(css.indexOf('.job-client {'), css.indexOf('.job-acs {'));
assert(clientCss.indexOf('font-size: 14px') !== -1, '5 client is smaller than the units');
assert(clientCss.indexOf('font-size: 20px') === -1, '5 client is not the unit size');
assert(clientCss.indexOf('color: var(--ok)') !== -1, '5 client is green');
assert(clientCss.indexOf('justify-self: end') !== -1, '5 client name is pinned to the right');
assert(clientCss.indexOf('text-align: right') !== -1, '5 client name is right-aligned');
const acsCss = css.slice(css.indexOf('.job-acs {'), css.indexOf('.job-ac {'));
assert(acsCss.indexOf('font-size: 20px') !== -1, '5 units are larger');
assert(acsCss.indexOf('grid-column: 2') !== -1, '5 units sit in front of the name');
assert(acsCss.indexOf('var(--unit-blue)') !== -1, '5 units are blue');
const addrCss = css.slice(css.indexOf('.job-address {'), css.indexOf('.job-notes {'));
assert(addrCss.indexOf('font-size: 13px') !== -1, '5 address is smaller than the client');
assert(addrCss.indexOf('color: var(--ink-dim)') !== -1, '5 address is slightly muted');
assert(addrCss.indexOf('white-space: nowrap') === -1, '5 address is shown in full');
assert(addrCss.indexOf('.address-place') !== -1, '5 city line');
assert(addrCss.indexOf('display: block') !== -1, '5 city sits under the street');
assert(addrCss.indexOf('font-weight: 600') !== -1, '5 city and district are bold');
const notesCss = css.slice(css.indexOf('.job-notes {'), css.indexOf('.lunch-row'));
assert(notesCss.indexOf('font-size: 11px') !== -1, '5 notes are the smallest');
assert(notesCss.indexOf('color: var(--ink)') !== -1, '5 notes stay light');
assert(notesCss.indexOf('color: var(--muted)') === -1, '5 notes are not muted');
assert(notesCss.indexOf('text-overflow: ellipsis') !== -1, '5 notes truncate to one line');
assert(notesCss.indexOf('white-space: nowrap') !== -1, '5 notes stay one line');
assert(notesCss.indexOf('.job-address + .job-notes') !== -1, '5 a line of space between address and notes');
assert(notesCss.indexOf('margin-top: calc(13px * 1.35)') !== -1, '5 the space is one address line');
assert(css.indexOf('min-height: calc(100dvh - var(--day-sticky-top, 104px) - 16px)') !== -1, '5 list fills the screen');
assert(css.indexOf(':root.light') !== -1, '5 light mode');
const lightCss = css.slice(css.indexOf(':root.light'), css.indexOf('html, body'));
assert(lightCss.indexOf('#f4f5f7') !== -1, '5 light background');
assert(lightCss.indexOf('#1c2127') !== -1, '5 light text');
assert(lightCss.indexOf('#5c6570') !== -1, '5 light muted');
assert(lightCss.indexOf('#d0d5db') !== -1, '5 light borders');
assert(lightCss.indexOf('#8a6d1b') !== -1, '5 light times');
assert(lightCss.indexOf('#f5d76e') === -1, '5 brighter yellow stays out of light mode');
assert(lightCss.indexOf('#1d4e89') !== -1, '5 light units');
assert(lightCss.indexOf('#2d6a4f') !== -1, '5 light names');
assert(lightCss.indexOf('#fff') !== -1, '5 light date banner is white');
assert(lightCss.indexOf('#4a5d23') === -1, '5 clear pip stays out of light mode');
assert(lightCss.indexOf('#f87171') === -1, '5 problem pip stays out of light mode');
assert(html.indexOf('id="themeToggle"') !== -1, '5 theme toggle');
assert(src.indexOf("classList.toggle('light')") !== -1, '5 one class on the root');
assert(css.indexOf('.job-card.job-row') !== -1, '5 job row');
const rowCss = css.slice(css.indexOf('.job-card.job-row {'), css.indexOf('.job-card.job-row:hover'));
assert(rowCss.indexOf('max-height: 36px') === -1, '5 job row is not a single 36px line');
assert(rowCss.indexOf('flex: 1 0 auto') !== -1, '5 job rows fill the list');
assert(src.indexOf('function techNotesBoxHtml') !== -1, '5 notes log stays');
assert(src.indexOf('copyVanBtn') !== -1, '5 van button stays');
assert(src.indexOf('function formatDayHeading') !== -1, '5 day heading stays');
assert(src.indexOf('day-header-sticky') !== -1, '5 day headers stay');
print('ok 5 week view: TD Collab matches Booking Collab; TD card matches Booking card');

print('ok job-card cases');
