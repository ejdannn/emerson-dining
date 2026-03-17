// Diagnostic endpoint — visit /api/debug to see what the server fetches
// Remove this file once things are working.
exports.handler = async () => {
  const BASE = 'https://emerson.cafebonappetit.com';
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

  const results = [];

  const urls = [
    BASE + '/',
    BASE + '/api/2/menus?cafe=10404&date=' + new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }),
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept': '*/*', 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(10000),
      });
      const text = await res.text();
      results.push({
        url,
        status: res.status,
        length: text.length,
        hasBamcoMenuItems: text.includes('Bamco.menu_items'),
        hasBamcoDayparts:  text.includes('Bamco.dayparts'),
        preview: text.slice(0, 300),
      });
    } catch (e) {
      results.push({ url, error: e.message });
    }
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(results, null, 2),
  };
};
