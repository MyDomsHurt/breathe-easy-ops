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
const html = readSrc('index.html');

const dispAt = src.indexOf('function displayAddress');
assert(dispAt !== -1, '1 displayAddress');
const dispBody = src.slice(dispAt, src.indexOf('function mapsHref'));
assert(dispBody.indexOf('stripDistrictTag') === -1, '1 does not strip the area tag');
assert(dispBody.indexOf('shortDistrictCode') !== -1, '1 appends from district');
const sheetBody = src.slice(src.indexOf('function modalBodyHtml'), src.indexOf('function openModal'));
assert(sheetBody.indexOf('shownAddress') !== -1, '1 sheet reads job.address');
assert(sheetBody.indexOf('billingAddressHtml') === -1, '1 sheet does not use the billing lines');
assert(sheetBody.indexOf('billingStreet') === -1, '1 sheet does not use the street only');
assert(sheetBody.indexOf('displayAddress(') === -1, '1 sheet does not clean the address');
const copyAt = src.indexOf("const text = kind === 'phone'");
const copyBody = src.slice(copyAt, copyAt + 240);
assert(copyBody.indexOf('shownAddress(j)') !== -1, '1 copy matches the full address');
assert(copyBody.indexOf('billingAddressText') === -1, '1 copy does not use the billing lines');
print('ok 1 displayAddress keeps the area tag');

const colorsAt = src.indexOf('const DISTRICT_COLORS');
const colorsEnd = src.indexOf('const DISTRICT_FALLBACK');
const tagAt = src.indexOf('const DISTRICT_TAG');
const tagEnd = src.indexOf(';', tagAt) + 1;
eval(
  src.slice(colorsAt, colorsEnd) + '\n' +
  src.slice(tagAt, tagEnd) + '\n' +
  fnBody(src, 'tidyAddress') + '\n' +
  fnBody(src, 'shortDistrictCode') + '\n' +
  fnBody(src, 'addressHasDistrictTag') + '\n' +
  fnBody(src, 'displayAddress') + '\n' +
  'globalThis.__disp = displayAddress;\n' +
  'globalThis.__short = shortDistrictCode;\n'
);

const want = 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road, Pak Shek Kok (N-T)';
const full = 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road, Pak Shek Kok (N-T)';
const noTag = 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road, Pak Shek Kok';
assert(globalThis.__disp(full, 'N-T') === want, '2 keeps full line with tag');
assert(globalThis.__disp(noTag, 'N-T') === want, '2 appends (N-T) when missing');
assert(globalThis.__disp(noTag, 'New Territories') === want, '2 New Territories becomes (N-T)');
assert(globalThis.__short('New Territories') === 'N-T', '2 short code is N-T');
assert(globalThis.__disp(full, 'N-T').indexOf('New Territories') === -1, '2 not New Territories');
assert(globalThis.__disp(full, 'N-T').indexOf('18 Chong San Road') !== -1, '2 keeps the street');
assert(globalThis.__disp(full, 'N-T').indexOf('Flat E') !== -1, '2 keeps the unit');
assert(globalThis.__disp(full, 'N-T').indexOf('Pak Shek Kok') !== -1, '2 keeps the place');
print('ok 2 cleaned card is unit, street, place, (N-T)');

assert(html.indexOf('js/app.js?v=87') !== -1, '3 js cache');
assert(html.indexOf('css/app.css?v=73') !== -1, '3 css cache');
print('ok 3 cache js/app.js?v=87');

eval(
  fnBody(src, 'esc') + '\n' +
  fnBody(src, 'billingField') + '\n' +
  fnBody(src, 'billingStreet') + '\n' +
  fnBody(src, 'billingDistrict') + '\n' +
  fnBody(src, 'billingPlaceLine') + '\n' +
  fnBody(src, 'billingAddressText') + '\n' +
  fnBody(src, 'billingAddressHtml') + '\n' +
  'globalThis.__billText = billingAddressText;\n' +
  'globalThis.__billHtml = billingAddressHtml;\n'
);
const billed = {
  address: 'Flat E, 11/F, Tower 9, Centra Horizon, 18 Chong San Road, Pak Shek Kok (N-T)',
  address_street: '18 Chong San Road',
  address_place: 'Pak Shek Kok',
  address_territory: 'N-T',
  district: 'HKN',
};
assert(globalThis.__billText(billed) === '18 Chong San Road\nPak Shek Kok, (HKN)', '4 street then city, (district)');
const billedHtml = globalThis.__billHtml(billed);
assert(billedHtml.indexOf('class="address-street"') !== -1, '4 street element');
assert(billedHtml.indexOf('class="address-place"') !== -1, '4 city element');
assert(billedHtml.indexOf('address-street') < billedHtml.indexOf('address-place'), '4 city sits under the street');
assert(billedHtml.indexOf('18 Chong San Road') !== -1, '4 street');
assert(billedHtml.indexOf('Pak Shek Kok, (HKN)') !== -1, '4 city and district');
assert(billedHtml.indexOf('Flat E') === -1, '4 does not use the main address');
assert(billedHtml.indexOf('(N-T)') === -1, '4 does not use address_territory');
const fromDistrict = {
  address: 'Full Address 1 should stay off the row',
  address_street: '18 Chong San Road',
  address_place: 'Pak Shek Kok',
  district: 'N-T',
};
assert(globalThis.__billText(fromDistrict) === '18 Chong San Road\nPak Shek Kok, (N-T)', '4 district fills an empty territory');
assert(globalThis.__billText({ address: 'Full only', district: 'N-T' }) === '', '4 empty billing street and city stay off');
assert(globalThis.__billText({ address_street: '18 Chong San Road' }) === '18 Chong San Road', '4 street only');
assert(globalThis.__billText({ address_place: 'Pak Shek Kok', district: 'N-T' }) === 'Pak Shek Kok, (N-T)', '4 city line without a street');
assert(globalThis.__billText({ address_place: 'Pak Shek Kok', address_territory: 'N-T' }) === 'Pak Shek Kok', '4 territory is not the district');
assert(globalThis.__billText({ address_line1: 'Flat E, 11/F', address_place: 'Mid-Levels', district: 'HK' }) === 'Flat E, 11/F\nMid-Levels, (HK)', '4 line 1 fills an empty street');
assert(globalThis.__billText({ address_street: '18 Chong San Road', address_line1: 'Flat E', address_place: 'Pak Shek Kok', district: 'N-T' }) === '18 Chong San Road\nPak Shek Kok, (N-T)', '4 street wins over line 1');
print('ok 4 billing street, then bold city and district');

print('ok display-address cases');
