// Diagnostic — visit /api/debug on your Netlify site to see what's happening.
// Safe to leave in; returns no secrets.
exports.handler = async () => {
  const BASE = 'https://emerson.cafebonappetit.com';
  const UA   = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  const results = [];

  // Test page scrape
  try {
    const res  = await fetch(BASE + '/', { headers: { 'User-Agent': UA, 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(12000) });
    const html = await res.text();

    // Count daypart assignments
    const dpMatches = [...html.matchAll(/Bamco\.dayparts\[['"](\d+)['"]\]\s*=/g)];
    const hasMenuItems = html.includes('Bamco.menu_items');

    results.push({
      test:           'Page scrape (/)',
      status:         res.status,
      htmlKB:         Math.round(html.length / 1024),
      daypartCount:   dpMatches.length,
      daypartIds:     dpMatches.map(m => m[1]),
      hasBamcoMenuItems: hasMenuItems,
      firstDaypartLabel: (() => {
        const m = /Bamco\.dayparts\[['"](\d+)['"]\]\s*=\s*(\{[^}]+)/.exec(html);
        const lm = m && /"label":"([^"]+)"/.exec(m[2]);
        return lm ? lm[1] : null;
      })(),
    });
  } catch (e) {
    results.push({ test: 'Page scrape (/)', error: e.message });
  }

  // Test API endpoint
  try {
    const url = `${BASE}/api/2/menus?cafe=10404&date=${today}`;
    const res  = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    results.push({ test: 'API endpoint', url, status: res.status, responsePreview: text.slice(0, 200) });
  } catch (e) {
    results.push({ test: 'API endpoint', error: e.message });
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ today, results }, null, 2),
  };
};
