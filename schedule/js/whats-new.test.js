import { esc, formatTime24 } from './utils.js?v=4';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = ['schedule/js/' + name, 'schedule/' + name, name, './' + name];
  for (const p of paths) {
    try {
      const s = readFile(p);
      if (s != null && String(s).length) return String(s);
    } catch (e) {}
  }
  fail('cannot read ' + name);
}

const appSrc = readSrc('app.js');
const start = appSrc.indexOf('const WHATS_NEW_MONTHS');
const end = appSrc.indexOf('function ensureWhatsNew');
assert(start !== -1 && end > start, '1 helpers are in app.js');
const whatsNewListHtml = new Function('esc', 'formatTime24', appSrc.slice(start, end) + '\nreturn whatsNewListHtml;')(esc, formatTime24);

const html = whatsNewListHtml([
  { date: '09 Dec', time: '10:59', description: 'Swap day exchanges two teams.' },
  { date: '09 Dec', time: '11:06', description: 'Tentative cards and ghost pairs share a soft yellow.' },
  { date: '08 Dec', time: '17:02', description: 'The original and the ghost both show the hold.' },
], 2026);
const firstDay = html.indexOf('>09.12.26<');
const secondDay = html.indexOf('>08.12.26<');
const late = html.indexOf('11:06 Tentative cards and ghost pairs share a soft yellow.');
const early = html.indexOf('10:59 Swap day exchanges two teams.');
const older = html.indexOf('17:02 The original and the ghost both show the hold.');
assert(firstDay !== -1 && secondDay !== -1 && firstDay < secondDay, '1 newest day is first');
assert(late !== -1 && early !== -1 && late < early && early < secondDay, '1 notes under the day run newest first');
assert(older > secondDay, '1 the older note sits under its day');
assert(html.indexOf('09 Dec') === -1, '1 the day row is the date only');
assert(html.indexOf('class="whats-new-notes" hidden') !== -1, '1 a closed day hides its notes');
assert(html.indexOf('padding:0 0 0 1em') !== -1, '1 notes indent one step');
assert(html.indexOf('margin:0;padding:0 0 0 1em;font-size:13px') !== -1, '1 notes keep the text size and no gap');
assert(html.indexOf('✓') === -1 && html.indexOf('▸') === -1, '1 no icons');
print('ok 1 day tree');

const rolled = whatsNewListHtml([
  { date: '02 Jan', time: '09:00', description: 'January note' },
  { date: '09 Dec', time: '11:06', description: 'December note' },
], 2027);
assert(rolled.indexOf('>02.01.27<') !== -1 && rolled.indexOf('>09.12.26<') !== -1, '2 the year steps back at December');
assert(rolled.indexOf('>02.01.27<') < rolled.indexOf('>09.12.26<'), '2 January stays above December');
assert(formatTime24('2:45') === '02:45', '2 the short time is 02:45');
print('ok 2 date and time form');

assert(appSrc.indexOf("btn.textContent = \"What's new\"") !== -1, '3 the settings button stays');
assert(appSrc.indexOf("notes.hidden = !notes.hidden") !== -1, '3 a day click opens and closes its notes');
assert(appSrc.indexOf('list.innerHTML = whatsNewListHtml(changes, nowYear)') !== -1, '3 the list uses the tree');
const htmlIndex = readSrc('index.html');
assert(htmlIndex.indexOf('js/app.js?v=180') !== -1, '3 app cache');
assert(htmlIndex.indexOf('css/app.css?v=137') !== -1, '3 css cache stays');
print('ok 3 settings wiring');

print('ok whats-new cases');
