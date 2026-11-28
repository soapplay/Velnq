(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VelnqTrendProvider = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CURATED_SHORT_FORM_SEEDS = [
    { artist: 'TV Girl', title: 'Lovers Rock', query: 'TV Girl Lovers Rock' },
    { artist: 'Mitski', title: 'My Love Mine All Mine', query: 'Mitski My Love Mine All Mine' },
    { artist: 'Beach House', title: 'Space Song', query: 'Beach House Space Song' },
    { artist: 'The Neighbourhood', title: 'Sweater Weather', query: 'The Neighbourhood Sweater Weather' },
    { artist: 'Magdalena Bay', title: 'Killshot', query: 'Magdalena Bay Killshot' },
    { artist: 'Men I Trust', title: 'Show Me How', query: 'Men I Trust Show Me How' },
    { artist: 'Cigarettes After Sex', title: 'Apocalypse', query: 'Cigarettes After Sex Apocalypse' },
    { artist: 'Pastel Ghost', title: 'Dark Beach', query: 'Pastel Ghost Dark Beach' },
    { artist: 'Tame Impala', title: 'Let It Happen', query: 'Tame Impala Let It Happen' },
    { artist: 'Crystal Castles', title: 'Crimewave', query: 'Crystal Castles Crimewave' }
  ];

  function sanitizeLabel(val) {
    if (typeof val !== 'string') return '';
    return val.replace(/\s+/g, ' ').trim().slice(0, 64);
  }

  function buildTrendMeta(raw) {
    const o = raw && typeof raw === 'object' ? raw : {};
    const isVerified = o.verified === true && o.source === 'verified';
    if (isVerified) {
      const provider = sanitizeLabel(o.provider || o.platform || 'Reels');
      return {
        isVerifiedFeed: true,
        kicker: `Verified trend feed · ${provider}`,
        heading: 'Trending on Reels',
        note: 'Verified short-form audio trends matched to Apple 30s previews.'
      };
    }
    return {
      isVerifiedFeed: false,
      kicker: 'Editorial selection',
      heading: 'Trending on Reels',
      note: 'Editorial picks popular in short-form video culture · previews & artwork via Apple Music (not a live Instagram chart).'
    };
  }

  function normalizeTrendTrack(track, seedMeta, isVerifiedFeed) {
    if (!track || typeof track !== 'object') return null;
    const verifiedIndicator =
      isVerifiedFeed === true && seedMeta && typeof seedMeta.trendLabel === 'string'
        ? sanitizeLabel(seedMeta.trendLabel)
        : '';
    return Object.assign({}, track, {
      isVerifiedTrend: Boolean(verifiedIndicator),
      trendIndicator: verifiedIndicator || 'Editorial pick'
    });
  }

  async function fetchTrendFeed(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const resolveTrack = typeof o.resolveTrack === 'function' ? o.resolveTrack : null;
    const fetchJson = typeof o.fetchJson === 'function' ? o.fetchJson : null;
    const endpoint = typeof o.endpoint === 'string' ? o.endpoint.trim() : '';
    const limit = Number.isFinite(o.limit) && o.limit > 0 ? Math.floor(o.limit) : 8;

    if (!resolveTrack) {
      throw new Error('resolveTrack handler is required');
    }

    let rawFeed = null;
    if (endpoint && fetchJson) {
      try {
        const res = await fetchJson(endpoint);
        if (res && res.verified === true && res.source === 'verified' && Array.isArray(res.items) && res.items.length) {
          rawFeed = res;
        }
      } catch (_) {
        rawFeed = null;
      }
    }

    const meta = buildTrendMeta(rawFeed);
    const seeds = rawFeed ? rawFeed.items.slice(0, limit) : CURATED_SHORT_FORM_SEEDS.slice(0, limit);
    const tracks = [];

    for (const seed of seeds) {
      try {
        const track = await resolveTrack(seed);
        const normalized = normalizeTrendTrack(track, seed, meta.isVerifiedFeed);
        if (normalized) tracks.push(normalized);
      } catch (_) {
        // Skip unresolved individual seeds without failing the whole section
      }
    }

    return {
      source: meta.isVerifiedFeed ? 'verified' : 'curated',
      isVerifiedFeed: meta.isVerifiedFeed,
      kicker: meta.kicker,
      heading: meta.heading,
      note: meta.note,
      tracks
    };
  }

  return {
    CURATED_SHORT_FORM_SEEDS,
    buildTrendMeta,
    normalizeTrendTrack,
    fetchTrendFeed
  };
});
