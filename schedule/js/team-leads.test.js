import { TEAMS } from './config.js';
import {
  addLeadName,
  hiddenLeadNames,
  initHiddenLeads,
  knownLeadNames,
  knownLeadNamesFrom,
  nextHiddenLeads,
  setHiddenLeads,
} from './settings-teams.js';

function fail(msg) {
  print('FAIL ' + msg);
  throw new Error(msg);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

function same(a, b, msg) {
  assert(JSON.stringify(a) === JSON.stringify(b), msg + ' got ' + JSON.stringify(a));
}

function readSrc(name) {
  if (typeof readFile !== 'function') fail('jsc readFile missing');
  const paths = [
    name,
    './' + name,
    'schedule/js/' + name,
    'schedule/' + name,
    '../' + name,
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
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  fail('unclosed ' + name);
}

const teamsBefore = TEAMS.slice();
same(knownLeadNamesFrom(null), TEAMS, '1 no extras');
same(knownLeadNamesFrom(['Zoe', 'zoe', ' Josh ']), TEAMS.concat(['Zoe']), '1 TEAMS plus a new name');
same(nextHiddenLeads([], TEAMS, 'Nick', true), ['Nick'], '1 hide adds the name');
same(nextHiddenLeads(['Nick', 'Zoe'], TEAMS.concat(['Zoe']), 'Nick', false), ['Zoe'], '1 show removes the name');
same(nextHiddenLeads(['Nick'], TEAMS, 'Nobody', true), ['Nick'], '1 unknown name is not stored');
assert(JSON.stringify(TEAMS) === JSON.stringify(teamsBefore), '1 TEAMS array stays');
print('ok 1 known leads are TEAMS plus added names; hide only changes the hidden list');

const bag = new Map();
globalThis.sessionStorage = {
  getItem(key) { return bag.has(key) ? bag.get(key) : null; },
  setItem(key, value) { bag.set(key, String(value)); },
};

initHiddenLeads('jeff@example.com');
same(hiddenLeadNames(), [], '2 this login starts empty');
setHiddenLeads(nextHiddenLeads(hiddenLeadNames(), TEAMS, 'Nick', true));
same(hiddenLeadNames(), ['Nick'], '2 hide keeps Nick');
assert(String(bag.get('be-hidden-leads:jeff@example.com') || '').indexOf('Nick') !== -1, '2 saved in the browser');
initHiddenLeads('jeff@example.com');
same(hiddenLeadNames(), ['Nick'], '2 load on start');
initHiddenLeads('other@example.com');
same(hiddenLeadNames(), [], '2 another login has its own list');
initHiddenLeads('jeff@example.com');
same(hiddenLeadNames(), ['Nick'], '2 first login still hidden');
setHiddenLeads(nextHiddenLeads(hiddenLeadNames(), TEAMS, 'Nick', false));
same(hiddenLeadNames(), [], '2 show removes Nick');
initHiddenLeads('jeff@example.com');
same(hiddenLeadNames(), [], '2 show stays off the saved list');
const storedBeforeAdd = JSON.stringify(Array.from(bag.entries()));
addLeadName('Zoe');
assert(knownLeadNames().indexOf('Zoe') !== -1, '2 add lists the name in memory');
assert(JSON.stringify(Array.from(bag.entries())) === storedBeforeAdd, '2 add writes nothing');
let threw = false;
try { addLeadName('Zoe'); } catch (err) { threw = true; }
assert(threw, '2 a second add does not store a duplicate');
print('ok 2 hide and show stay in sessionStorage for this login; add stores nothing');

const helper = readSrc('settings-teams.js');
const hideBody = fnBody(helper, 'setHiddenLeads');
const addBody = fnBody(helper, 'addLeadName');
const loadBody = fnBody(helper, 'initHiddenLeads');
const saveBody = fnBody(helper, 'writeStoredHidden');
const storeBody = fnBody(helper, 'browserStore');
assert(hideBody.indexOf('writeStoredHidden') !== -1, '3 hide saves the local list');
assert(saveBody.indexOf('browserStore') !== -1, '3 hide uses the browser');
assert(storeBody.indexOf('sessionStorage') !== -1, '3 browser session');
assert(saveBody.indexOf('setItem') !== -1, '3 browser write');
assert(loadBody.indexOf('readStoredHidden') !== -1, '3 load on start');
assert(addBody.indexOf('sessionStorage') === -1, '3 add does not touch session');
assert(addBody.indexOf('localStorage') === -1, '3 add does not touch local storage');
assert(addBody.indexOf('setItem') === -1, '3 add does not store');
assert(helper.indexOf('firebase') === -1, '3 no firebase');
assert(helper.indexOf('firestore') === -1, '3 no firestore');
assert(helper.indexOf('office-teams') === -1, '3 no settings doc');
assert(helper.indexOf('hidden_leads') === -1, '3 no hidden_leads field');
assert(helper.indexOf('added_leads') === -1, '3 no added_leads field');
assert(helper.indexOf("collection(") === -1, '3 no collection write');
assert(helper.indexOf('.set(') === -1, '3 no document set');
assert(helper.indexOf('jobs') === -1, '3 helper does not touch jobs');
assert(helper.indexOf('contacts') === -1, '3 helper does not touch contacts');
print('ok 3 hidden names stay in the browser and no document is written');

const app = readSrc('app.js');
const html = readSrc('../index.html');
const config = readSrc('config.js');
const board = readSrc('board.js');
const paint = fnBody(app, 'paintSettingsPanel');
const leads = fnBody(app, 'paintTeamLeads');
const order = fnBody(app, 'knownBoardOrder');
const painted = fnBody(app, 'paintBoard');
const weekAt = board.indexOf('function renderWeekBoard');
const dayAt = board.indexOf('function renderDayBoard');
assert(weekAt !== -1 && dayAt > weekAt, '4 board row functions');
const week = board.slice(weekAt, dayAt);
const day = board.slice(dayAt, dayAt + 900);
assert(paint.indexOf('paintTeamLeads()') !== -1, '4 settings paint lists leads');
assert(leads.indexOf("'Hide'") !== -1, '4 each visible row has Hide');
assert(leads.indexOf("'Show'") !== -1, '4 a hidden row has Show');
assert(leads.indexOf('data-lead-hide') !== -1, '4 hide button');
assert(leads.indexOf('knownLeadNames()') !== -1, '4 every known lead');
assert(order.indexOf('hiddenLeadNames()') !== -1, '4 hidden names leave the board order');
assert(painted.indexOf('visibleBoardTeams()') !== -1, '4 board uses the visible teams');
assert(painted.indexOf('renderWeekBoard') !== -1, '4 week board');
assert(painted.indexOf('renderDayBoard') !== -1, '4 day board');
assert(week.indexOf('teams.map') !== -1, '4 week row comes from the teams list');
assert(week.indexOf('team-row-label') !== -1, '4 week team row');
assert(day.indexOf('teams.map') !== -1, '4 day column comes from the teams list');
assert(app.indexOf('setHiddenLeads') !== -1, '4 hide saves locally');
assert(app.indexOf('initHiddenLeads') !== -1, '4 load on start');
assert(app.indexOf('writeHiddenLeads') === -1, '4 no firestore hide');
assert(app.indexOf('initOfficeTeams') === -1, '4 no office snapshot');
assert(app.indexOf('office-teams') === -1, '4 app does not name the settings doc');
assert(app.indexOf('hidden_leads') === -1, '4 app does not write hidden_leads');
assert(app.indexOf('added_leads') === -1, '4 app does not write added_leads');
assert(app.indexOf("settings-teams.js?v=2") !== -1, '4 helper cache');
const orderAt = html.indexOf('<h3>Team order</h3>');
const leadsAt = html.indexOf('<h3>Team leads</h3>');
const boardAt = html.indexOf('id="boardPrefsBlock"');
assert(orderAt !== -1 && leadsAt > orderAt && boardAt > leadsAt, '4 section sits under Team order');
assert(html.indexOf('id="teamLeadAdd"') !== -1, '4 add form');
assert(html.indexOf('>Add<') !== -1, '4 add button');
assert(config.indexOf("export const TEAMS = ['Josh', 'Matthew', 'Tiago', 'Nick', 'Alun', 'Iggi'];") !== -1, '4 TEAMS stays');
assert(html.indexOf('js/app.js?v=199') !== -1, '4 app cache');
assert(html.indexOf('css/app.css?v=141') !== -1, '4 css cache');
print('ok 4 Team leads sits under Team order; a hidden lead is left off the board; cache app.js?v=199 app.css?v=141');

print('ok team-leads cases');
