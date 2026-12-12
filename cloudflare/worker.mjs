// Podaje pliki aplikacji. Dane bierze z gałęzi "data", którą codziennie odświeża GitHub Actions.
const DATA_URL = 'https://raw.githubusercontent.com/zetmar-collab/kultura/data/events.json';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/data/events.json') {
      try {
        const res = await fetch(DATA_URL, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '400-599': 0 } } });
        if (res.ok) {
          return new Response(res.body, { headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          } });
        }
      } catch {
        // Brak połączenia z GitHubem: niżej wraca kopia z wdrożenia.
      }
    }
    return env.ASSETS.fetch(request);
  },
};
