(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VelnqDiscoverHelpers = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatReleaseDate(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s) return '';
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]);
      const d = Number(ymd[3]);
      if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${MONTHS[m - 1]} ${d}, ${y}`;
      }
    }
    const ym = s.match(/^(\d{4})-(\d{2})$/);
    if (ym) {
      const y = Number(ym[1]);
      const m = Number(ym[2]);
      if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12) {
        return `${MONTHS[m - 1]} ${y}`;
      }
    }
    const yOnly = s.match(/^(\d{4})$/);
    if (yOnly) {
      const y = Number(yOnly[1]);
      if (y >= 1900 && y <= 2100) return String(y);
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getUTCFullYear();
      if (y >= 1900 && y <= 2100) {
        return `${MONTHS[parsed.getUTCMonth()]} ${parsed.getUTCDate()}, ${y}`;
      }
    }
    return '';
  }

  function buildSpotlightSummary(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const genre = typeof o.genre === 'string' ? o.genre.trim() : '';
    const releases = Array.isArray(o.releases) ? o.releases : [];
    const years = releases
      .map(r => (r && r.year ? Number(String(r.year).slice(0, 4)) : NaN))
      .filter(y => Number.isInteger(y) && y >= 1900 && y <= 2100)
      .sort((a, b) => a - b);

    const count = releases.length;
    const span = years.length
      ? (years[0] === years[years.length - 1] ? String(years[0]) : `${years[0]}–${years[years.length - 1]}`)
      : '';

    const parts = [];
    if (genre && !/^music$/i.test(genre)) {
      parts.push(`${genre} artist`);
    } else {
      parts.push('Catalogue spotlight');
    }

    if (count > 0 && span) {
      parts.push(`with ${count} selected release${count === 1 ? '' : 's'} (${span})`);
    } else if (count > 0) {
      parts.push(`with ${count} selected release${count === 1 ? '' : 's'}`);
    } else if (span) {
      parts.push(`with releases spanning ${span}`);
    }

    return `${parts.join(' ')} available for 30-second preview via Apple Music.`;
  }

  function distinguishChartSource(payload, regionName) {
    const isVerifiedChart = Boolean(payload && payload.source === 'chart');
    const region = typeof regionName === 'string' && regionName.trim() ? regionName.trim().toUpperCase() : 'US';
    if (isVerifiedChart) {
      return {
        isVerifiedChart: true,
        kicker: `Live chart · ${region}`,
        heading: 'Trending tracks',
        sourceNote: 'Verified Apple Music storefront chart'
      };
    }
    return {
      isVerifiedChart: false,
      kicker: 'Curated selection',
      heading: 'Curated tracks',
      sourceNote: 'Curated independent recommendations · live chart unavailable'
    };
  }

  function selectDailyItem(items, dayIndex) {
    if (!Array.isArray(items) || !items.length) return null;
    const n = Number.isFinite(Number(dayIndex)) ? Math.floor(Number(dayIndex)) : 0;
    const idx = ((n % items.length) + items.length) % items.length;
    return items[idx];
  }

  return {
    formatReleaseDate,
    buildSpotlightSummary,
    distinguishChartSource,
    selectDailyItem
  };
});
