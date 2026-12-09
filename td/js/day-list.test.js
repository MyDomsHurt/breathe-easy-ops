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

const src = readSrc('app.js');
const css = readSrc('app.css');
const html = readSrc('index.html');

assert(src.indexOf("textContent = 'Jobs by Date'") === -1, '1 Jobs by Date gone');
assert(src.indexOf('Jobs by Date') === -1, '1 no Jobs by Date string');
assert(css.indexOf('#viewTitle') !== -1, '1 viewTitle hidden');
print('ok 1 Jobs by Date removed');

const lunchAt = src.indexOf('function cardsWithLunch');
const lunchBody = src.slice(lunchAt, src.indexOf('function dayLunchHtml'));
assert(lunchBody.indexOf('lunchesOnDate') !== -1, '2 lunches in the list');
assert(lunchBody.indexOf('lunchRowHtml') !== -1, '2 lunch row');
assert(lunchBody.indexOf('mins <= mins') !== -1 || lunchBody.indexOf('.mins <=') !== -1, '2 lunch at its time');
const byDateBody = src.slice(src.indexOf('function renderByDate'), src.indexOf('function renderByTeam'));
assert(byDateBody.indexOf('dayLunchHtml') === -1, '2 not in the header');
assert(byDateBody.indexOf('cardsWithLunch') !== -1, '2 cardsWithLunch paints the list');
print('ok 2 lunch sits in the day list at its time');

const strip = css.slice(css.indexOf('#jobsContainer.jobs-week-strip {'), css.indexOf('#jobsContainer.jobs-week-strip.space-y-6'));
assert(strip.indexOf('align-items: flex-start') !== -1, '3 hug cards');
assert(strip.indexOf('align-items: stretch') === -1, '3 not stretch to tallest');
assert(strip.indexOf('overflow-x: auto') !== -1, '3 week scrolls sideways');
assert(strip.indexOf('height: auto') !== -1, '3 strip height auto');
const col = css.slice(css.indexOf('#jobsContainer.jobs-week-strip > .day-section {'), css.indexOf('#jobsContainer.jobs-week-strip > .day-section .day-header-sticky'));
assert(col.indexOf('height: auto') !== -1, '3 column height of its cards');
assert(col.indexOf('height: 100%') === -1, '3 column is not the tallest day');
print('ok 3 day column is the height of its cards; week scrolls sideways');

eval(
  'var DAY_HEAD_WD = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];\n' +
  'var DAY_HEAD_MO = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];\n' +
  fnBody(src, 'formatDayHeading') + '\n' +
  'globalThis.__mon = formatDayHeading("2026-10-12");\n' +
  'globalThis.__fri = formatDayHeading("2026-10-16");\n'
);
assert(globalThis.__mon === 'Mon, 12 Oct', '4 Monday heading helper is Mon, 12 Oct got ' + globalThis.__mon);
assert(globalThis.__fri === 'Fri, 16 Oct', '4 Friday heading helper is Fri, 16 Oct got ' + globalThis.__fri);
assert(src.indexOf("'Oct'") !== -1, '4 Oct is not clipped to O');
assert(css.indexOf('.day-heading-date') !== -1, '4 heading date does not wrap');
eval(
  'var DAY_HEAD_WD = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];\n' +
  'var DAY_HEAD_MO_UP = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];\n' +
  fnBody(src, 'dayStripLabel') + '\n' +
  'globalThis.__strip = dayStripLabel("2026-12-07", 4, "Matthew");\n' +
  'globalThis.__stripBare = dayStripLabel("2026-12-07", 0, "");\n'
);
assert(globalThis.__strip === 'MON 07 DEC · MATTHEW', '4 day header is the day got ' + globalThis.__strip);
assert(globalThis.__strip.indexOf('JOB') === -1, '4 job count is gone');
assert(globalThis.__stripBare === 'MON 07 DEC', '4 day without a team got ' + globalThis.__stripBare);
print('ok 4 Friday heading is Fri, 16 Oct');

const headCss = css.slice(css.indexOf('.day-header-sticky {'), css.indexOf('.day-section > .grid'));
assert(headCss.indexOf('position: sticky') === -1, '5 heading is not painted over the card');
assert(headCss.indexOf('z-index: 2') === -1, '5 heading is not stacked on the card');
assert(byDateBody.indexOf('day-header-sticky') < byDateBody.indexOf('cardsWithLunch'), '5 heading first, then cards');
const cardBody = src.slice(src.indexOf('function jobCard'), src.indexOf('function bindCardClicks'));
assert(cardBody.indexOf('job-time') !== -1, '5 jobCard time stays');
assert(cardBody.indexOf('acsCellsHtml') !== -1, '5 units');
assert(cardBody.indexOf('job-client') !== -1, '5 name');
assert(cardBody.indexOf('day-heading-date') === -1, '5 date is not inside jobCard');
assert(cardBody.indexOf('day-whos-on') === -1, '5 team line is not inside jobCard');
assert(src.indexOf('function vanRequestText') !== -1, '5 vanRequestText stays');
assert(html.indexOf('js/auth.js?v=4') !== -1, '5 auth cache stays');
assert(html.indexOf('css/app.css?v=73') !== -1, '5 css cache');
assert(html.indexOf('js/app.js?v=88') !== -1, '5 js cache');
print('ok 5 heading sits above the card, not inside it; cache v=73/v=88');

const renderDateFn = fnBody(src, 'renderByDate');
assert(renderDateFn.indexOf('currentFilters.day || todayISO()') !== -1, '6 opens on today');
assert(src.indexOf('currentFilters.day = todayISO()') !== -1, '6 default day is today');
assert(renderDateFn.indexOf('pendingDayScroll') !== -1, '6 render only scrolls when the day or week changed');
assert(renderDateFn.indexOf('shouldScroll') !== -1, '6 not on every render');
assert(renderDateFn.indexOf('weekStripScrollLeft') !== -1, '6 jobs update keeps the current scroll');
assert(renderDateFn.indexOf('container.scrollLeft = left') !== -1, '6 restore scroll position');
const jobsChanged = src.slice(src.indexOf('window.BEOnJobsChanged'), src.indexOf('function bindWeekStripScroll'));
assert(jobsChanged.indexOf('applyFilters') !== -1, '6 jobs still re-render');
assert(jobsChanged.indexOf('scrollDayIntoView') === -1, '6 jobs change does not scroll to a day');
assert(jobsChanged.indexOf('pendingDayScroll') === -1, '6 jobs change does not request a day scroll');
assert(fnBody(src, 'selectRange').indexOf('pendingDayScroll = true') !== -1, '6 week range change scrolls');
assert(fnBody(src, 'shiftDay').indexOf('scrollDayIntoView') !== -1, '6 day change still scrolls');
assert(fnBody(src, 'bindEvents').indexOf("getElementById('rangeSelect')") !== -1, '6 week control stays');
assert(fnBody(src, 'bindEvents').indexOf("getElementById('prevDay')") !== -1, '6 prev day stays');
assert(fnBody(src, 'bindEvents').indexOf("getElementById('nextDay')") !== -1, '6 next day stays');
assert(src.indexOf('function techNotesBoxHtml') !== -1, '6 notes block stays');
assert(fnBody(src, 'uploadTechNoteFile').indexOf("technician_notes/'") !== -1, '6 notes upload path stays');
print('ok 6 week strip keeps the day you scrolled to; jobs update does not snap back to today');

const refreshBody = fnBody(src, 'refreshOpenJobs');
assert(refreshBody.indexOf('css/app.css') !== -1, '7 loads css/app.css');
assert(refreshBody.indexOf('js/app.js') !== -1, '7 loads js/app.js');
assert(refreshBody.indexOf('sw.js') !== -1, '7 loads sw.js');
assert(refreshBody.indexOf('fetchReload') !== -1, '7 fetches the shell');
assert(fnBody(src, 'fetchReload').indexOf("cache: 'reload'") !== -1, '7 bypasses the cache');
assert(refreshBody.indexOf('dropHardRefreshCache') !== -1, '7 drops the cached shell');
assert(refreshBody.indexOf('location.replace') !== -1, '7 reloads the page');
assert(refreshBody.indexOf('allJobs = []') === -1, '7 does not blank the list');
assert(refreshBody.indexOf('signOut') === -1, '7 stays signed in');
assert(refreshBody.indexOf('currentFilters.team =') === -1, '7 keeps the team on the tap');
assert(refreshBody.indexOf('pendingDayScroll') === -1, '7 does not jump the day');
assert(refreshBody.indexOf('saveHardRefresh') !== -1, '7 saves the open view');
const bootBody = fnBody(src, 'bootAfterHardRefresh');
assert(bootBody.indexOf('fetchOpenJobs()') !== -1, '7 reads Firestore after the new files load');
const afterRead = bootBody.slice(bootBody.indexOf('fetchOpenJobs()'));
assert(afterRead.indexOf('clearJobStore()') !== -1 && afterRead.indexOf('clearJobStore()') < afterRead.indexOf('applyFilters()'), '7 paints after the read');
assert(bootBody.indexOf('allJobs = kept') !== -1, '7 keeps the previous jobs when the read fails');
assert(bootBody.indexOf('allJobs = []') === -1, '7 does not blank the list after reload');
assert(bootBody.indexOf('load-error') === -1, '7 does not replace the list with an error');
assert(bootBody.indexOf('signOut') === -1, '7 stays signed in after reload');
const initBody = fnBody(src, 'init');
assert(initBody.indexOf('bootAfterHardRefresh(saved)') !== -1, '7 boot continues the refresh');
assert(initBody.indexOf('bootAfterHardRefresh(saved)') < initBody.indexOf('load-error'), '7 a failed refresh read does not wipe the list');
assert(src.indexOf("currentFilters.team = lock || savedTeamName(saved) || 'Matthew'") !== -1, '7 keeps the team selection');
const fetchBody = fnBody(src, 'fetchOpenJobs');
assert(fetchBody.indexOf("source: 'server'") !== -1, '7 reads Firestore from the server');
assert(fetchBody.indexOf('using full query') !== -1, '7 falls back to a full read');
assert(fetchBody.indexOf('jobsInOpenWindow') !== -1, '7 filters the full read to the open window');
assert(fetchBody.indexOf('listJobs') === -1, '7 does not reuse the stored jobs');
assert(fetchBody.indexOf('loadStaticJobs') === -1, '7 does not load the archive');
assert(src.indexOf("btn.id = 'jobsRefresh'") !== -1, '7 same refresh button');
assert(html.indexOf("updateViaCache: 'none'") !== -1, '7 service worker skips its HTTP cache');
const sw = readSrc('sw.js');
assert(sw.indexOf("req.cache === 'reload'") !== -1, '7 a reload fetch is not served from the cache');
assert(sw.indexOf('td-v57') !== -1, '7 sw cache');
print('ok 7 refresh reloads the shell and keeps the list');

print('ok day-list cases');
