const vm = require('vm');

const CAFE_ID = '10404';
const BASE_URL = 'https://emerson.cafebonappetit.com';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

// Try the official JSON API endpoint first
async function fetchFromApi(date) {
  const url = `${BASE_URL}/api/2/menus?cafe=${CAFE_ID}&date=${date}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Referer': `${BASE_URL}/`,
      'Accept': 'application/json, */*',
      'Origin': BASE_URL,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const cafe = json.days?.[0]?.cafes?.[CAFE_ID];
  if (!cafe) return null;
  return {
    dayparts: cafe.dayparts || [],
    menuItems: json.items || {},
    corIcons: json.cor_icons || {},
  };
}

// Fall back to scraping the embedded Bamco JS objects from the page HTML
async function fetchFromPage(date) {
  const urls = [
    `${BASE_URL}/?date=${date}`,
    `${BASE_URL}/`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const parsed = parseBamco(html);
      if (parsed?.dayparts?.length) return parsed;
    } catch (_) {
      continue;
    }
  }
  return null;
}

// Extract Bamco data objects from page HTML by running script tags in a VM sandbox
function parseBamco(html) {
  const Bamco = {};
  const scriptRe = /<script(?:\s[^>]*)?>([^]*?)<\/script>/gi;
  let match;

  while ((match = scriptRe.exec(html)) !== null) {
    const src = match[1];
    if (!src.includes('Bamco')) continue;

    try {
      const context = vm.createContext({
        Bamco,
        jQuery: () => ({ ready: () => {} }),
        $: () => ({ ready: () => {} }),
        window: {},
        document: {
          querySelector: () => null,
          getElementById: () => null,
          addEventListener: () => {},
        },
        console: { log: () => {}, warn: () => {}, error: () => {} },
        setTimeout: () => {},
        clearTimeout: () => {},
        location: { href: BASE_URL },
      });
      vm.runInContext(src, context, { timeout: 3000 });
    } catch (_) {
      // Scripts may fail on missing globals — that's fine
    }
  }

  if (!Bamco.menu_items || !Bamco.dayparts) return null;

  return {
    dayparts: Bamco.dayparts || [],
    menuItems: Bamco.menu_items || {},
    corIcons: Bamco.cor_icons || {},
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json',
};

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: CORS, body: '' };
  }

  // Default to today in ET
  const date =
    event.queryStringParameters?.date ||
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  try {
    let data = await fetchFromApi(date);
    if (!data) data = await fetchFromPage(date);

    if (!data) {
      return {
        statusCode: 503,
        headers: CORS,
        body: JSON.stringify({
          error: 'Menu not available for this date.',
          dayparts: [],
          menuItems: {},
          corIcons: {},
        }),
      };
    }

    return {
      statusCode: 200,
      headers: {
        ...CORS,
        'Cache-Control': 'public, max-age=1800, stale-while-revalidate=3600',
      },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({
        error: `Server error: ${err.message}`,
        dayparts: [],
        menuItems: {},
        corIcons: {},
      }),
    };
  }
};
