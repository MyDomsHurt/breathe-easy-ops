import { parseSpanAddress } from './address-span.js?v=1';
/**
 * Booking address cleaner. The span parser decides the street, the city, and the code.
 * Line 1 and Street together are the billing street. District is the billing city.
 */

export const AREA_CODES = ['N-TW', 'N-T', 'S-K', 'L-T', 'L-M', 'HKN', 'HKS', 'KLN', 'TKO', 'LT'];

export const TERRITORIES = [
  { code: 'HKN', label: 'Hong Kong Island' },
  { code: 'HKS', label: 'Hong Kong South' },
  { code: 'KLN', label: 'Kowloon' },
  { code: 'N-T', label: 'New Territories' },
  { code: 'N-TW', label: 'New Territories West' },
  { code: 'S-K', label: 'Sai Kung' },
  { code: 'TKO', label: 'Tseung Kwan O' },
  { code: 'L-T', label: 'Lantau' },
  { code: 'L-M', label: 'Lamma Island' },
];

const STREET_WORD_ALT = 'Broadway|Junction|Crescent|Terrace|Circuit|Avenue|Street|Praya|Drive|Close|Lane|Path|Rise|Road|Row|Fong|Ave|Cres|Ln|Rd|Dr|St';
const STREET_WORD_RE = new RegExp('\\b(?:' + STREET_WORD_ALT + ')\\b', 'i');

function collapse(s) {
  return String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function territoryLabel(code) {
  const hit = TERRITORIES.find((t) => t.code === code);
  return hit ? `${hit.label} (${hit.code})` : '';
}

export function codeFromTerritory(label) {
  const m = /\(([A-Z0-9-]+)\)\s*$/.exec(String(label || ''));
  return m ? m[1] : '';
}

export function hasStreetWord(text) {
  return STREET_WORD_RE.test(String(text || ''));
}


export function composeLine1(parts) {
  const bits = [parts.flat, parts.floor, parts.block, parts.building]
    .map((x) => collapse(x))
    .filter(Boolean);
  return bits.join(', ');
}

export function composeFullAddress(parts) {
  const head = [parts.line1, parts.street].map(collapse).filter(Boolean).join(', ');
  const dist = collapse(parts.district);
  const code = collapse(parts.code);
  if (dist && code) return `${head}, ${dist} (${code})`;
  if (dist) return head ? `${head}, ${dist}` : dist;
  if (code) return head ? `${head} (${code})` : '';
  return head;
}

export function parseAddress(raw, trace) {
  const span = parseSpanAddress(raw);
  const code = span.code || '';
  const district = span.billingCity || '';
  const line1 = span.line1 || '';
  const street = span.street || '';
  const head = [line1, street].filter(Boolean).join(', ');
  let composed = head;
  if (district && !span.cityInsideStreet) composed = head ? head + ', ' + district : district;
  if (code) composed = composed ? composed + ' (' + code + ')' : '(' + code + ')';
  const parts = {
    code,
    territory: territoryLabel(code),
    district,
    flat: '',
    floor: '',
    block: '',
    building: '',
    street,
    extra: '',
    line1,
    composed,
  };
  if (Array.isArray(trace)) {
    const note = (value) => {
      const text = value == null ? '' : String(value);
      if (!text) return;
      if (trace.length && trace[trace.length - 1] === text) return;
      trace.push(text);
    };
    note(line1);
    note(street);
    note(district);
    note(code);
    note(composed);
  }
  return parts;
}

export const FIXTURES = [
  {
    id: "area-code-first",
    raw: "HKN Flat A 12/F Tower 1 Harbour House 18 Ice House Street",
    expect: {
      code: "HKN",
      territory: "Hong Kong Island (HKN)",
      district: "Hong Kong Island",
      street: "18 Ice House Street",
      line1: "Flat A 12/F Tower 1 Harbour House",
      extra: "",
      composed: "Flat A 12/F Tower 1 Harbour House, 18 Ice House Street, Hong Kong Island (HKN)",
    },
  },
  {
    id: "floors",
    raw: "KLN 20th floor Foo Court 10 Nathan Road",
    expect: {
      code: "KLN",
      territory: "Kowloon (KLN)",
      district: "Kowloon",
      street: "10 Nathan Road",
      line1: "20th floor Foo Court",
      extra: "",
      composed: "20th floor Foo Court, 10 Nathan Road, Kowloon (KLN)",
    },
  },
  {
    id: "block-from-tower-phase",
    raw: "HKS Blk B Phase 2 Riviera 5 Smith Street",
    expect: {
      code: "HKS",
      territory: "Hong Kong South (HKS)",
      district: "Hong Kong South",
      street: "5 Smith Street",
      line1: "Blk B Phase 2 Riviera",
      extra: "",
      composed: "Blk B Phase 2 Riviera, 5 Smith Street, Hong Kong South (HKS)",
    },
  },
  {
    id: "flat-from-shop",
    raw: "N-T Shop 3 3/F Lucky Plaza 123 Sha Tin Road",
    expect: {
      code: "N-T",
      territory: "New Territories (N-T)",
      district: "New Territories",
      street: "123 Sha Tin Road",
      line1: "Shop 3 3/F Lucky Plaza",
      extra: "",
      composed: "Shop 3 3/F Lucky Plaza, 123 Sha Tin Road, New Territories (N-T)",
    },
  },
  {
    id: "unit-without-block",
    raw: "L-T Unit 5 Sunshine Court 9 Ferry Street",
    expect: {
      code: "L-T",
      territory: "Lantau (L-T)",
      district: "Lantau",
      street: "9 Ferry Street",
      line1: "Unit 5 Sunshine Court",
      extra: "",
      composed: "Unit 5 Sunshine Court, 9 Ferry Street, Lantau (L-T)",
    },
  },
  {
    id: "unit-next-to-floor-and-extra",
    raw: "S-K Unit 8A 12/F Green Villa 22 Sai Kung Road walk-up helper ceiling fee",
    expect: {
      code: "S-K",
      territory: "Sai Kung (S-K)",
      district: "Sai Kung",
      street: "22 Sai Kung Road",
      line1: "Unit 8A 12/F Green Villa",
      extra: "",
      composed: "Unit 8A 12/F Green Villa, 22 Sai Kung Road, Sai Kung (S-K)",
    },
  },
  {
    id: "morgan-mid-levels",
    raw: "12A, The Morgan, 31 Conduit Road, Mid-Levels (HKN)",
    expect: {
      code: "HKN",
      territory: "Hong Kong Island (HKN)",
      district: "Mid-Levels",
      street: "31 Conduit Road",
      line1: "12A, The Morgan",
      extra: "",
      composed: "12A, The Morgan, 31 Conduit Road, Mid-Levels (HKN)",
    },
  },
  {
    id: "scenic-villas-pokfulam",
    raw: "4/F Block J, Scenic Villas, 20 Scenic Villa Drive, Pokfulam (HKN)",
    expect: {
      code: "HKN",
      territory: "Hong Kong Island (HKN)",
      district: "Pok Fu Lam",
      street: "20 Scenic Villa Drive",
      line1: "4/F Block J, Scenic Villas",
      extra: "",
      composed: "4/F Block J, Scenic Villas, 20 Scenic Villa Drive, Pok Fu Lam (HKN)",
    },
  },
  {
    id: "yau-king-ln",
    raw: "Flat A2, 3/F, Greenwood Tower 5, Phase 1, Silicon Hill, 63 Yau King Ln, Tai Po (N-T)",
    expect: {
      code: "N-T",
      territory: "New Territories (N-T)",
      district: "Tai Po",
      street: "63 Yau King Ln",
      line1: "Flat A2, 3/F, Greenwood Tower 5, Phase 1, Silicon Hill",
      extra: "",
      composed: "Flat A2, 3/F, Greenwood Tower 5, Phase 1, Silicon Hill, 63 Yau King Ln, Tai Po (N-T)",
    },
  },
  {
    id: "welsby-court-no-street",
    raw: "Flat 1, G/F, Welsby Court, Mid-levels",
    expect: {
      code: "",
      territory: "",
      district: "Mid-Levels",
      street: "",
      line1: "Flat 1, G/F, Welsby Court",
      extra: "",
      composed: "Flat 1, G/F, Welsby Court, Mid-Levels",
    },
  },
  {
    id: "greenfield-villa-sai-kung",
    raw: "House 79 Greenfield Villa, Sai Kung",
    expect: {
      code: "S-K",
      territory: "Sai Kung (S-K)",
      district: "Sai Kung",
      street: "",
      line1: "House 79 Greenfield Villa",
      extra: "",
      composed: "House 79 Greenfield Villa, Sai Kung (S-K)",
    },
  },
  {
    id: "lai-chi-kok-rd-no-1",
    raw: "Flat B, 11/F, Carprio Mansion, Lai Chi Kok Rd No.1, Prince Edward",
    expect: {
      code: "",
      territory: "",
      district: "Prince Edward",
      street: "",
      line1: "Flat B, 11/F, Carprio Mansion, Lai Chi Kok Rd No.1",
      extra: "",
      composed: "Flat B, 11/F, Carprio Mansion, Lai Chi Kok Rd No.1, Prince Edward",
    },
  },
  {
    id: "tko-maps-to-sk",
    raw: "8 Tong Yin Street, Tseung Kwan O (TKO)",
    expect: {
      code: "TKO",
      territory: "Tseung Kwan O (TKO)",
      district: "Tseung Kwan O",
      street: "8 Tong Yin Street",
      line1: "",
      extra: "",
      composed: "8 Tong Yin Street, Tseung Kwan O (TKO)",
    },
  },
  {
    id: "lohas-park-is-tko-place",
    raw: "Tower 1, Lohas Park, TKO",
    expect: {
      code: "TKO",
      territory: "Tseung Kwan O (TKO)",
      district: "Tseung Kwan O",
      street: "",
      line1: "Tower 1",
      extra: "",
      composed: "Tower 1, Tseung Kwan O (TKO)",
    },
  },
  {
    id: "paren-1s-is-not-code",
    raw: "12A, The Morgan, 31 Conduit Road, Mid-Levels (1S)",
    expect: {
      code: "",
      territory: "",
      district: "Mid-Levels",
      street: "31 Conduit Road",
      line1: "12A, The Morgan",
      extra: "",
      composed: "12A, The Morgan, 31 Conduit Road, Mid-Levels",
    },
  },
  {
    id: "trailing-kowloon-is-territory",
    raw: "Flat C, 11/F, Tower 2, Harbour Place, No.8 Oi King Street, Kowloon (New Address)",
    expect: {
      code: "KLN",
      territory: "Kowloon (KLN)",
      district: "Kowloon",
      street: "No.8 Oi King Street",
      line1: "Flat C, 11/F, Tower 2, Harbour Place",
      extra: "",
      composed: "Flat C, 11/F, Tower 2, Harbour Place, No.8 Oi King Street, Kowloon (KLN)",
    },
  },
  {
    id: "n-tw-alias",
    raw: "2/F, 32 Ka Choi Lane, Nim Wan Tseun, Tuen Mun (N-TW)",
    expect: {
      code: "N-TW",
      territory: "New Territories West (N-TW)",
      district: "Tuen Mun",
      street: "32 Ka Choi Lane, Nim Wan Tseun",
      line1: "2/F",
      extra: "",
      composed: "2/F, 32 Ka Choi Lane, Nim Wan Tseun, Tuen Mun (N-TW)",
    },
  },
  {
    id: "lt-alias",
    raw: "96 Seabee Lane Discovery Bay (LT)",
    expect: {
      code: "L-T",
      territory: "Lantau (L-T)",
      district: "Discovery Bay",
      street: "96 Seabee Lane",
      line1: "",
      extra: "",
      composed: "96 Seabee Lane, Discovery Bay (L-T)",
    },
  },
  {
    id: "jardines-lookout-stays-on-street",
    raw: "Flat 15F, Block F, 111 Mount Butler Road, Jardine's Lookout, Wan Chai (HKN)",
    expect: {
      code: "HKN",
      territory: "Hong Kong Island (HKN)",
      district: "Wan Chai",
      street: "111 Mount Butler Road, Jardine's Lookout",
      line1: "Flat 15F, Block F",
      extra: "",
      composed: "Flat 15F, Block F, 111 Mount Butler Road, Jardine's Lookout, Wan Chai (HKN)",
    },
  }
];
