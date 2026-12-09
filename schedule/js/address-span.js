/**
 * Span address parser used by Booking through address-parse.js.
 *
 * One normalised word view is used for matching. Output text is the original
 * characters, with only the spans that do not belong on the billing street removed.
 */

const NEIGHBOURHOODS = [
  'Mid-Levels', 'The Peak', 'Happy Valley', 'Causeway Bay', 'Wan Chai', 'Sheung Wan',
  'Sai Ying Pun', 'Kennedy Town', 'Pok Fu Lam', 'Repulse Bay', 'Deep Water Bay',
  'Stanley', 'Aberdeen', 'Ap Lei Chau', 'Tai Hang', 'North Point', 'Quarry Bay',
  'Tai Koo', 'Sai Wan Ho', 'Shau Kei Wan', 'Chai Wan', 'Shek O', 'Tai Tam',
  'Tsim Sha Tsui', 'Jordan', 'Yau Ma Tei', 'Mong Kok', 'Sham Shui Po', 'Cheung Sha Wan',
  'Lai Chi Kok', 'Mei Foo', 'Kowloon Tong', 'Ho Man Tin', 'Hung Hom', 'To Kwa Wan',
  'Tai Kok Tsui', 'Kowloon City', 'San Po Kong', 'Kwun Tong', 'Ngau Tau Kok', 'Lam Tin', 'Yau Tong',
  'Sha Tin', 'Tai Wai', 'Ma On Shan', 'Tai Po', 'Fanling', 'Sheung Shui',
  'Tuen Mun', 'Yuen Long', 'Tin Shui Wai', 'Tsuen Wan', 'Kwai Chung', 'Tsing Yi',
  'Tung Chung', 'Discovery Bay', 'Mui Wo', 'Tai O', 'Sai Kung', 'Clear Water Bay',
  'Hang Hau', 'Tseung Kwan O', 'Tiu Keng Leng', 'Fortress Hill', 'Tin Hau',
  'Central', 'Admiralty', 'Ma Wan', 'Wong Chuk Hang', 'Kai Tak', 'Diamond Hill',
  'Kowloon Bay', 'Fo Tan', 'Wong Tai Sin', 'Sham Tseng', 'Sai Wan', 'Heng Fa Chuen',
  'Ngau Chi Wan', 'Wu Kai Sha', 'Po Lam', 'Tai Po Kau', 'Chung Hom Kok', 'Science Park',
  'Kau To Shan', 'Pak Shek Kok', 'Shek Tong Tsui', 'Prince Edward', 'Sha Tau Kok',
  'Kwai Hing', 'Kam Tin', 'Park Island', 'South Horizons', 'Lai King', 'Braemar Hill',
  "Jardine's Lookout", 'Siu Sai Wan', 'Cyberport', 'Sandy Bay', 'Hung Shui Kiu',
  'Ting Kau', 'Lam Tei', 'Tai Ping Shan', 'Shek Yam', 'Tsz Wan Shan', 'West Kowloon',
  'Aldrich Bay', 'Choi Hung', 'Olympic', 'Nam Cheong', 'Shek Kong', 'Lok Fu', 'Kornhill',
  'Sau Mau Ping', 'Ma Tau Kok', 'Shek Kip Mei', 'Kwai Fong', 'Whampoa',
];

const ALIASES = {
  pokfulam: 'Pok Fu Lam',
  'pok fu lam': 'Pok Fu Lam',
  'pok-fu-lam': 'Pok Fu Lam',
  shatin: 'Sha Tin',
  'sha tin': 'Sha Tin',
  'tai kok tsui': 'Tai Kok Tsui',
  taikoktsui: 'Tai Kok Tsui',
  'sai wan ho': 'Sai Wan Ho',
  saiwanho: 'Sai Wan Ho',
  'kennedy town': 'Kennedy Town',
  kennedytown: 'Kennedy Town',
  'happy valley': 'Happy Valley',
  happyvalley: 'Happy Valley',
  'causeway bay': 'Causeway Bay',
  causewaybay: 'Causeway Bay',
  cwb: 'Causeway Bay',
  'wan chai': 'Wan Chai',
  wanchai: 'Wan Chai',
  'sheung wan': 'Sheung Wan',
  sheungwan: 'Sheung Wan',
  'hung hom': 'Hung Hom',
  hunghom: 'Hung Hom',
  'tsing yi': 'Tsing Yi',
  tsingyi: 'Tsing Yi',
  'mid levels': 'Mid-Levels',
  midlevels: 'Mid-Levels',
  'mid-levels': 'Mid-Levels',
  midlevel: 'Mid-Levels',
  'mid level': 'Mid-Levels',
  'mid-level': 'Mid-Levels',
  'mid levels west': 'Mid-Levels',
  'mid-levels west': 'Mid-Levels',
  'midlevels west': 'Mid-Levels',
  'mid levels east': 'Mid-Levels',
  'midlevels east': 'Mid-Levels',
  'west mid levels': 'Mid-Levels',
  'mid-levels central': 'Mid-Levels',
  'mid levels central': 'Mid-Levels',
  tko: 'Tseung Kwan O',
  'tseung kwan o': 'Tseung Kwan O',
  'tseng kwan o': 'Tseung Kwan O',
  'lohas park': 'Tseung Kwan O',
  lohas: 'Tseung Kwan O',
  'clearwater bay': 'Clear Water Bay',
  'clear water bay': 'Clear Water Bay',
  'deepwater bay': 'Deep Water Bay',
  'sai yin pun': 'Sai Ying Pun',
  homantin: 'Ho Man Tin',
  'ho man tin': 'Ho Man Tin',
  mongkok: 'Mong Kok',
  tst: 'Tsim Sha Tsui',
  'tsim sha tsui': 'Tsim Sha Tsui',
  'taikoo shing': 'Tai Koo',
  'tai koo shing': 'Tai Koo',
  taikoo: 'Tai Koo',
  'tuen mum': 'Tuen Mun',
  'tuen muen': 'Tuen Mun',
  'kwun tung': 'Kwun Tong',
  'repluse bay': 'Repulse Bay',
  'lai chi kwok': 'Lai Chi Kok',
  'sham sheung po': 'Sham Shui Po',
  'shek kip mein': 'Shek Kip Mei',
  'tin saui wai': 'Tin Shui Wai',
  saikung: 'Sai Kung',
  'sai kung': 'Sai Kung',
  northpoint: 'North Point',
  taiwai: 'Tai Wai',
  'mei foo sun chuen': 'Mei Foo',
  'jardines lookout': "Jardine's Lookout",
  'whampoa garden': 'Whampoa',
  'residence bel-air': 'Pok Fu Lam',
  'residence bel air': 'Pok Fu Lam',
};

const TERRITORIES = [
  ['Hong Kong Island', 'Hong Kong Island'],
  ['Hong Kong South', 'Hong Kong South'],
  ['Southern District', 'Southern District'],
  ['New Territories West', 'New Territories West'],
  ['New Territories', 'New Territories'],
  ['Lantau Island', 'Lantau'],
  ['Lantau', 'Lantau'],
  ['Lamma Island', 'Lamma Island'],
  ['Lamma', 'Lamma'],
  ['Kowloon', 'Kowloon'],
  ['Hong Kong', 'Hong Kong'],
  ['Island', 'Hong Kong Island'],
  ['HK Island', 'Hong Kong Island'],
  ['HK', 'Hong Kong'],
];

const AREA_CODES = ['N-TW', 'N-T', 'S-K', 'L-T', 'L-M', 'HKN', 'HKS', 'KLN', 'TKO', 'LT'];

const UNIT_WORDS = new Set(['flat', 'apt', 'apts', 'apartment', 'apartments', 'unit', 'shop', 'room', 'rm']);

const SUFFIX = new Set([
  'broadway', 'junction', 'crescent', 'terrace', 'circuit', 'avenue', 'street', 'praya',
  'drive', 'close', 'lane', 'path', 'rise', 'road', 'row', 'fong', 'ave', 'cres', 'ln', 'rd', 'dr', 'st',
]);

const DIRECTION = new Set(['east', 'west', 'north', 'south']);

const FLOOR_WORDS = new Set(['floor', 'floors']);

const BLOCK_WORDS = new Set(['block', 'blk', 'tower', 'phase']);

// A code token is a territory when no neighbourhood was written out.
const CODE_TERRITORY = [
  ['HKN', 'Hong Kong Island'],
  ['HKS', 'Hong Kong South'],
  ['KLN', 'Kowloon'],
  ['N-TW', 'New Territories West'],
  ['N-T', 'New Territories'],
  ['S-K', 'Sai Kung'],
  ['TKO', 'Tseung Kwan O'],
  ['L-T', 'Lantau'],
  ['LT', 'Lantau'],
  ['L-M', 'Lamma Island'],
];

const CODE_SET = new Set(AREA_CODES.map((c) => c.toLowerCase()));

function foldChar(ch) {
  if (ch === '\u2019' || ch === '\u2018' || ch === '\u02bc') return "'";
  if (ch === '\u00a0') return ' ';
  return ch.toLowerCase();
}

function normWords(text) {
  const folded = Array.from(text).map(foldChar).join('');
  const code = folded.replace(/\./g, '');
  if (code === 'nt') return ['n-t'];
  if (CODE_SET.has(code)) return [code];
  return folded
    .split(/[^a-z0-9'/]+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

function phraseOf(text) {
  return normWords(text).join(' ');
}

function compilePhrases(pairs) {
  const byFirst = new Map();
  const seen = new Set();
  for (const [text, canon] of pairs) {
    const words = normWords(text);
    if (!words.length) continue;
    const key = words.join(' ') + '=>' + canon;
    if (seen.has(key)) continue;
    seen.add(key);
    const first = words[0];
    if (!byFirst.has(first)) byFirst.set(first, []);
    byFirst.get(first).push({ words, canon });
  }
  for (const list of byFirst.values()) {
    list.sort((a, b) => b.words.length - a.words.length);
  }
  return byFirst;
}

const PLACE_INDEX = compilePhrases([
  ...NEIGHBOURHOODS.map((name) => [name, name]),
  ...Object.entries(ALIASES),
]);

const TERRITORY_INDEX = compilePhrases([...TERRITORIES, ...CODE_TERRITORY]);

const TERRITORY_CODE = {
  'Hong Kong Island': 'HKN',
  'Hong Kong South': 'HKS',
  Kowloon: 'KLN',
  'New Territories': 'N-T',
  'New Territories West': 'N-TW',
  'Sai Kung': 'S-K',
  'Tseung Kwan O': 'TKO',
  Lantau: 'L-T',
  'Lamma Island': 'L-M',
  Lamma: 'L-M',
  'Southern District': 'HKS',
};

// Same handful the live cleaner already maps. A neighbourhood with no
// territory and no written code does not grow a code from this list.
const PLACE_CODE = {
  'Tseung Kwan O': 'S-K',
  'Sai Kung': 'S-K',
  'Hang Hau': 'S-K',
  'Tiu Keng Leng': 'S-K',
  'Po Lam': 'S-K',
  'Clear Water Bay': 'S-K',
};

// These one-word territories are also ordinary name words. They count only
// when they stand alone, or beside another territory word.
const SHORT_TERRITORY = new Set(['island', 'hk', 'kowloon', 'lantau', 'lamma']);
const TERRITORY_WORD = new Set();
for (const [text] of [...TERRITORIES, ...CODE_TERRITORY]) {
  for (const word of normWords(text)) TERRITORY_WORD.add(word);
}

function territoryStands(source, tokens, words, span) {
  if (span.wordEnd !== span.wordStart) return true;
  if (!SHORT_TERRITORY.has(words[span.wordStart].text)) return true;
  for (const j of [span.wordStart - 1, span.wordEnd + 1]) {
    if (j < 0 || j >= words.length) continue;
    const a = tokens[words[span.wordStart].tokenIndex];
    const b = tokens[words[j].tokenIndex];
    const left = a.start <= b.start ? a : b;
    const right = a.start <= b.start ? b : a;
    if (/[，,;（）()]/.test(source.slice(left.end, right.start))) continue;
    if (!TERRITORY_WORD.has(words[j].text)) return false;
  }
  return true;
}

function isBreak(ch) {
  return /[\s,;]/.test(ch) || ch === '，' || ch === '、';
}

function isOpenParen(ch) {
  return ch === '(' || ch === '（';
}

function isCloseParen(ch) {
  return ch === ')' || ch === '）';
}

function tokenize(raw) {
  const tokens = [];
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (isBreak(ch)) {
      i += 1;
      continue;
    }
    if (isOpenParen(ch)) {
      let close = -1;
      for (let j = i + 1; j < raw.length; j += 1) {
        if (isCloseParen(raw[j])) {
          close = j;
          break;
        }
      }
      const end = close === -1 ? raw.length : close;
      const inner = raw.slice(i + 1, end);
      const words = normWords(inner);
      if (words.length) tokens.push({ start: i, end: close === -1 ? end : end + 1, text: inner, words, wrapped: true });
      i = close === -1 ? end : close + 1;
      continue;
    }
    const start = i;
    while (i < raw.length && !isBreak(raw[i]) && !isOpenParen(raw[i]) && !isCloseParen(raw[i])) i += 1;
    const text = raw.slice(start, i);
    const words = normWords(text);
    if (words.length) tokens.push({ start, end: i, text, words, wrapped: false });
  }
  const words = [];
  tokens.forEach((token, tokenIndex) => {
    token.words.forEach((text) => words.push({ tokenIndex, text }));
  });
  return { tokens, words };
}

function matchAt(words, index, phrase) {
  if (index + phrase.length > words.length) return false;
  for (let k = 0; k < phrase.length; k += 1) {
    if (words[index + k].text !== phrase[k]) return false;
  }
  return true;
}

function isCodeWord(words, tokens, index) {
  const token = tokens[words[index].tokenIndex];
  return token.words.length === 1 && CODE_SET.has(token.words[0]);
}

function findPhrases(words, tokens, index, skipCodeTokens) {
  const found = [];
  const covered = new Set();
  for (let i = 0; i < words.length; i += 1) {
    if (covered.has(i)) continue;
    if (skipCodeTokens && isCodeWord(words, tokens, i)) continue;
    const list = index.get(words[i].text);
    if (!list) continue;
    const hit = list.find((phrase) => matchAt(words, i, phrase.words));
    if (!hit) continue;
    const wordEnd = i + hit.words.length - 1;
    for (let k = i; k <= wordEnd; k += 1) covered.add(k);
    found.push({
      canon: hit.canon,
      wordStart: i,
      wordEnd,
      tokenStart: words[i].tokenIndex,
      tokenEnd: words[wordEnd].tokenIndex,
    });
  }
  return found;
}

function spanBetween(words, wordStart, wordEnd) {
  return {
    wordStart,
    wordEnd,
    tokenStart: words[wordStart].tokenIndex,
    tokenEnd: words[wordEnd].tokenIndex,
  };
}

function findFloors(words) {
  const spans = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i].text;
    const next = words[i + 1] ? words[i + 1].text : '';
    const prev = i > 0 ? words[i - 1].text : '';
    const glued = /^(?:g|\d{1,2})f$/.test(w);
    if (glued && !UNIT_WORDS.has(prev)) {
      spans.push(spanBetween(words, i, i));
      continue;
    }
    const head = w === 'g' || /^\d{1,2}(?:st|nd|rd|th)?$/.test(w);
    if (head && (next === 'f' || FLOOR_WORDS.has(next)) && !(next === 'f' && UNIT_WORDS.has(prev) && /^\d{1,2}$/.test(w))) {
      spans.push(spanBetween(words, i, i + 1));
      continue;
    }
    if (FLOOR_WORDS.has(w) && (next === 'g' || /^\d{1,2}$/.test(next))) {
      spans.push(spanBetween(words, i, i + 1));
    }
  }
  return keepLongest(spans);
}

function findBlocks(words, places, territories) {
  const spans = [];
  for (let i = 0; i < words.length; i += 1) {
    if (!BLOCK_WORDS.has(words[i].text)) continue;
    const next = words[i + 1];
    if (!next) continue;
    if (!/^[a-z0-9]{1,4}$/.test(next.text)) continue;
    const opensLexicon = places.some((p) => p.wordStart === i + 1) || territories.some((p) => p.wordStart === i + 1);
    if (opensLexicon) continue;
    spans.push(spanBetween(words, i, i + 1));
  }
  return spans;
}

function findStreets(words, tokens, places) {
  const streets = [];
  for (let i = 0; i < words.length; i += 1) {
    if (!SUFFIX.has(words[i].text)) continue;
    let numberAt = -1;
    for (let k = i - 1; k >= 0 && i - k <= 6; k -= 1) {
      if (/^\d+[a-z]?$/.test(words[k].text)) {
        numberAt = k;
        break;
      }
      if (words[k].text === 'no' || words[k].text === 'number') continue;
      if (!/^[a-z0-9']+$/.test(words[k].text)) break;
    }
    if (numberAt < 0) continue;
    let wordStart = numberAt;
    const numberToken = words[numberAt].tokenIndex;
    if (numberToken > 0) {
      const prev = tokens[numberToken - 1];
      if (prev.words.length === 1 && (prev.words[0] === 'no' || prev.words[0] === 'number')) {
        wordStart = words.findIndex((w) => w.tokenIndex === numberToken - 1);
      }
    }
    let wordEnd = i;
    const next = words[i + 1];
    if (next && DIRECTION.has(next.text)) {
      const opensPlace = places.some((p) => p.wordStart === i + 1 && p.wordEnd > i + 1);
      if (!opensPlace) wordEnd = i + 1;
    }
    streets.push({
      wordStart,
      wordEnd,
      tokenStart: words[wordStart].tokenIndex,
      tokenEnd: words[wordEnd].tokenIndex,
    });
  }
  return keepLongest(streets);
}

function keepLongest(spans) {
  const sorted = spans.slice().sort((a, b) => {
    const lenA = a.tokenEnd - a.tokenStart;
    const lenB = b.tokenEnd - b.tokenStart;
    if (lenB !== lenA) return lenB - lenA;
    return a.tokenStart - b.tokenStart;
  });
  const kept = [];
  for (const span of sorted) {
    const hit = kept.some((other) => span.tokenStart <= other.tokenEnd && other.tokenStart <= span.tokenEnd);
    if (!hit) kept.push(span);
  }
  return kept.sort((a, b) => a.tokenStart - b.tokenStart);
}

function covers(span, tokenIndex) {
  return span.tokenStart <= tokenIndex && tokenIndex <= span.tokenEnd;
}

function insideAny(spans, tokenIndex) {
  return spans.some((span) => covers(span, tokenIndex));
}

function spanInside(inner, outer) {
  return outer.tokenStart <= inner.tokenStart && inner.tokenEnd <= outer.tokenEnd;
}

function blankRange(blank, start, end) {
  for (let i = start; i < end; i += 1) blank[i] = true;
}

function cleanKept(raw, blank) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (!blank[i]) out += raw[i];
  }
  return out
    .replace(/[（(]\s*[）)]/g, ' ')
    .replace(/\s+[，,]/g, (m) => m.slice(-1))
    .replace(/[，,]\s*[，,]+/g, (m) => m.slice(-1))
    .replace(/\s+/g, ' ')
    .replace(/^[\s，,./\-–—]+|[\s，,./\-–—]+$/g, '')
    .trim();
}

function blankEmptyParens(source, blank) {
  for (let i = 0; i < source.length; i += 1) {
    if (!isOpenParen(source[i])) continue;
    let close = -1;
    for (let j = i + 1; j < source.length; j += 1) {
      if (isCloseParen(source[j])) {
        close = j;
        break;
      }
    }
    if (close < 0) return;
    if (!normWords(source.slice(i + 1, close)).length) blankRange(blank, i, close + 1);
    i = close;
  }
}

function writtenCode(tokens) {
  let code = '';
  for (const token of tokens) {
    if (token.words.length !== 1 || !CODE_SET.has(token.words[0])) continue;
    const up = token.words[0].toUpperCase();
    code = up === 'LT' ? 'L-T' : up;
  }
  return code;
}

function codeFor(tokens, territories, city) {
  const written = writtenCode(tokens);
  if (written) return written;
  for (let i = territories.length - 1; i >= 0; i -= 1) {
    const code = TERRITORY_CODE[territories[i].canon];
    if (code) return code;
  }
  if (city && PLACE_CODE[city.canon]) return PLACE_CODE[city.canon];
  return '';
}

function parseSpanBody(raw) {
  const source = String(raw || '');
  const { tokens, words } = tokenize(source);
  const places = findPhrases(words, tokens, PLACE_INDEX, true);
  const territories = findPhrases(words, tokens, TERRITORY_INDEX, false)
    .filter((span) => territoryStands(source, tokens, words, span));
  const floors = findFloors(words);
  const blocks = findBlocks(words, places, territories);
  const streets = findStreets(words, tokens, places);

  const outsidePlaces = places.filter((place) => !streets.some((street) => spanInside(place, street)));
  const outsideTerritories = territories.filter((territory) => !streets.some((street) => spanInside(territory, street)));
  let city = null;
  let cityInsideStreet = false;
  if (outsidePlaces.length) city = outsidePlaces[outsidePlaces.length - 1];
  else if (outsideTerritories.length) city = outsideTerritories[outsideTerritories.length - 1];
  else if (places.length) {
    city = places[places.length - 1];
    cityInsideStreet = streets.some((street) => spanInside(city, street));
  } else if (territories.length) city = territories[territories.length - 1];

  const blank = new Array(source.length).fill(false);

  for (let w = 0; w < words.length; w += 1) {
    if (!UNIT_WORDS.has(words[w].text)) continue;
    const token = tokens[words[w].tokenIndex];
    if (token.words.length !== 1) continue;
    const next = words[w + 1];
    if (!next) continue;
    const nextToken = next.tokenIndex;
    if (nextToken === words[w].tokenIndex) continue;
    const place = places.find((p) => p.wordStart === w + 1);
    const territory = territories.find((p) => p.wordStart === w + 1);
    if (place || territory) blankRange(blank, token.start, token.end);
  }

  if (city && !cityInsideStreet) {
    for (let t = city.tokenStart; t <= city.tokenEnd; t += 1) {
      const token = tokens[t];
      blankRange(blank, token.start, token.end);
      if (token.wrapped && token.start > 0 && source[token.start] !== '(') {
        /* wrapped flag means the stored start already includes the paren when we set it */
      }
    }
  }

  for (const territory of territories) {
    for (let t = territory.tokenStart; t <= territory.tokenEnd; t += 1) {
      if (places.some((place) => covers(place, t))) continue;
      if (city && city.canon === territory.canon && covers(territory, t) && !cityInsideStreet && territory.tokenStart === city.tokenStart) continue;
      const token = tokens[t];
      blankRange(blank, token.start, token.end);
    }
  }

  for (const token of tokens) {
    if (token.words.length === 1 && CODE_SET.has(token.words[0])) {
      blankRange(blank, token.start, token.end);
      if (token.start > 0 && source[token.start - 1] === '(' && source[token.end - 1] === ')') {
        blank[token.start - 1] = true;
      }
    }
  }

  for (let w = 0; w < words.length - 1; w += 1) {
    if (words[w].text === 'new' && words[w + 1].text === 'address') {
      blankRange(blank, tokens[words[w].tokenIndex].start, tokens[words[w].tokenIndex].end);
      blankRange(blank, tokens[words[w + 1].tokenIndex].start, tokens[words[w + 1].tokenIndex].end);
    }
  }

  const addressSpans = places.concat(territories, streets, floors, blocks);
  if (addressSpans.length || writtenCode(tokens)) blankEmptyParens(source, blank);

  for (const token of tokens) {
    if (token.wrapped && token.words.length === 1 && /^\d+[a-z]{1,3}$/.test(token.words[0])) {
      blankRange(blank, token.start, token.end);
    }
  }

  let lastEnd = 0;
  for (const span of addressSpans) {
    const end = tokens[span.tokenEnd].end;
    if (end > lastEnd) lastEnd = end;
  }
  for (const token of tokens) {
    if (token.words.length === 1 && CODE_SET.has(token.words[0]) && token.end > lastEnd) lastEnd = token.end;
  }
  if (lastEnd > 0) {
    for (const token of tokens) {
      if (token.start >= lastEnd) blankRange(blank, token.start, token.end);
    }
  }

  // A floor or block span stays on the billing street.
  for (const span of floors.concat(blocks)) {
    for (let t = span.tokenStart; t <= span.tokenEnd; t += 1) {
      const token = tokens[t];
      for (let i = token.start; i < token.end; i += 1) blank[i] = false;
    }
  }

  const billingStreet = cleanKept(source, blank);
  const road = streets.length ? streets[streets.length - 1] : null;
  let line1 = billingStreet;
  let street = '';
  if (road) {
    const roadStart = tokens[road.tokenStart].start;
    const before = blank.slice();
    const after = blank.slice();
    for (let i = 0; i < source.length; i += 1) {
      if (i >= roadStart) before[i] = true;
      else after[i] = true;
    }
    line1 = cleanKept(source, before);
    street = cleanKept(source, after);
  }

  return {
    billingStreet,
    billingCity: city ? city.canon : '',
    cityInsideStreet,
    code: codeFor(tokens, territories, city),
    line1,
    street,
  };
}

export function parseSpanAddress(raw) {
  const text = String(raw || '');
  const parts = text.split(/\s*\/\/\s*/);
  if (parts.length < 2) return parseSpanBody(text);
  for (const part of parts) {
    const got = parseSpanBody(part);
    if (got.billingStreet || got.billingCity) return got;
  }
  return parseSpanBody(parts[0]);
}
