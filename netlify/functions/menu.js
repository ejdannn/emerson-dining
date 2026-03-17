const CAFE_ID = '10404';
const BASE_URL = 'https://emerson.cafebonappetit.com';

// Realistic browser headers to avoid blocks
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept':
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

// ── JSON extractor (no vm) ────────────────────────────────────────
// Finds "key = {..." or "key=[..." in raw HTML and returns parsed JSON
function extractJson(html, key) {
  const escaped = key.replace(/[.]/g, '\\.');
  const re = new RegExp(escaped + '\\s*=\\s*');
  const m = re.exec(html);
  if (!m) return null;

  const start = m.index + m[0].length;
  const fc = html[start];
  if (fc !== '{' && fc !== '[') return null;

  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (esc)                 { esc = false; continue; }
    if (c === '\\' && inStr) { esc = true;  continue; }
    if (c === '"')           { inStr = !inStr; continue; }
    if (inStr)               continue;
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      if (--depth === 0) {
        try { return JSON.parse(html.slice(start, i + 1)); }
        catch { return null; }
      }
    }
  }
  return null;
}

function parseBamco(html) {
  const dayparts  = extractJson(html, 'Bamco.dayparts');
  const menuItems = extractJson(html, 'Bamco.menu_items');
  if (!dayparts || !menuItems) return null;
  return {
    dayparts,
    menuItems,
    corIcons: extractJson(html, 'Bamco.cor_icons') || {},
  };
}

// ── Fetch helpers ─────────────────────────────────────────────────
async function get(url, extraHeaders = {}) {
  const res = await fetch(url, {
    headers: { ...HEADERS, ...extraHeaders },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.text();
}

// ── Data sources ──────────────────────────────────────────────────
async function fromApi(date) {
  const [y, m, d] = date.split('-');
  for (const dt of [date, `${m}/${d}/${y}`]) {
    try {
      const res = await fetch(`${BASE_URL}/api/2/menus?cafe=${CAFE_ID}&date=${dt}`, {
        headers: { ...HEADERS, Accept: 'application/json,*/*', Referer: BASE_URL + '/' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const cafe = json.days?.[0]?.cafes?.[CAFE_ID];
      if (cafe?.dayparts?.length) {
        return { dayparts: cafe.dayparts, menuItems: json.items || {}, corIcons: json.cor_icons || {} };
      }
    } catch (_) {}
  }
  return null;
}

async function fromPage(date) {
  const [y, m, d] = date.split('-');
  const mmddyyyy = `${m}/${d}/${y}`;

  const urls = [
    `${BASE_URL}/?date=${date}`,
    `${BASE_URL}/?date=${mmddyyyy}`,
    BASE_URL + '/',
  ];

  for (const url of urls) {
    try {
      const html = await get(url, { Referer: 'https://www.google.com/' });
      const parsed = parseBamco(html);
      if (parsed?.dayparts?.length) return parsed;
    } catch (_) {}
  }
  return null;
}

// ── Handler ───────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json',
};

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: CORS, body: '' };

  const date =
    event.queryStringParameters?.date ||
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  try {
    const data = (await fromApi(date)) || (await fromPage(date));

    if (!data) {
      return {
        statusCode: 503,
        headers: CORS,
        body: JSON.stringify({
          error: 'Menu not available for this date.',
          dayparts: [], menuItems: {}, corIcons: {},
        }),
      };
    }

    return {
      statusCode: 200,
      headers: { ...CORS, 'Cache-Control': 'public, max-age=1800, stale-while-revalidate=3600' },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({ error: err.message, dayparts: [], menuItems: {}, corIcons: {} }),
    };
  }
};
