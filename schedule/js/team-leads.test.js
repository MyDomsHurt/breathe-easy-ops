import { TEAMS } from './config.js';
import { knownLeadNamesFrom, nextHiddenLeads } from './settings-teams.js';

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

const helper = readSrc('settings-teams.js');
const hideBody = fnBody(helper, 'writeHiddenLeads');
const addBody = fnBody(helper, 'addLeadName');
assert(hideBody.indexOf('hidden_leads') !== -1, '2 hide writes hidden_leads');
assert(hideBody.indexOf('merge: true') !== -1, '2 hide merges');
assert(hideBody.indexOf('added_leads') === -1, '2 hide does not write added leads');
assert(hideBody.indexOf('jobs') === -1, '2 hide does not write jobs');
assert(addBody.indexOf('added_leads') !== -1, '2 add writes added leads');
assert(addBody.indexOf('hidden_leads') === -1, '2 add does not write hidden leads');
assert(addBody.indexOf('jobs') === -1, '2 add does not write jobs');
assert(helper.indexOf("collection('jobs')") === -1, '2 helper does not touch jobs');
assert(helper.indexOf("'office-teams'") !== -1, '2 shared doc');
print('ok 2 hide merges hidden_leads on settings/office-teams and does not write jobs');

const app = readSrc('app.js');
const html = readSrc('../index.html');
const config = readSrc('config.js');
const paint = fnBody(app, 'paintSettingsPanel');
const leads = fnBody(app, 'paintTeamLeads');
assert(paint.indexOf('paintTeamLeads()') !== -1, '3 settings paint lists leads');
assert(leads.indexOf("'Hide'") !== -1, '3 each visible row has Hide');
assert(leads.indexOf('data-lead-hide') !== -1, '3 hide button');
assert(leads.indexOf('knownLeadNames()') !== -1, '3 every known lead');
const orderAt = html.indexOf('<h3>Team order</h3>');
const leadsAt = html.indexOf('<h3>Team leads</h3>');
const boardAt = html.indexOf('id="boardPrefsBlock"');
assert(orderAt !== -1 && leadsAt > orderAt && boardAt > leadsAt, '3 section sits under Team order');
assert(html.indexOf('id="teamLeadAdd"') !== -1, '3 add form');
assert(html.indexOf('>Add<') !== -1, '3 add button');
assert(config.indexOf("export const TEAMS = ['Josh', 'Matthew', 'Tiago', 'Nick', 'Alun', 'Iggi'];") !== -1, '3 TEAMS stays');
assert(html.indexOf('js/app.js?v=189') !== -1, '3 app cache');
assert(html.indexOf('css/app.css?v=138') !== -1, '3 css cache');
print('ok 3 Team leads sits under Team order; cache app.js?v=189 app.css?v=138');

print('ok team-leads cases');
