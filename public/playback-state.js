(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VelnqPlayState = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PREF_DEFAULTS = Object.freeze({
    vol: 0.8,
    muted: false,
    shuffle: false,
    repeat: 'off',
    sideCollapsed: false
  });

  const VALID_REPEAT = new Set(['off', 'all', 'one']);

  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const volNum = Number(src.vol);
    return {
      ...src,
      vol: Number.isFinite(volNum) ? Math.min(1, Math.max(0, volNum)) : PREF_DEFAULTS.vol,
      muted: Boolean(src.muted),
      shuffle: Boolean(src.shuffle),
      repeat: VALID_REPEAT.has(src.repeat) ? src.repeat : PREF_DEFAULTS.repeat,
      sideCollapsed: Boolean(src.sideCollapsed)
    };
  }

  function sanitizeTime(time, duration) {
    const t = Number(time);
    if (!Number.isFinite(t) || t < 0) return 0;
    const d = Number(duration);
    if (Number.isFinite(d) && d > 0) {
      if (t >= d) return Math.max(0, d - 0.5);
      return Number(t.toFixed(2));
    }
    return Number(t.toFixed(2));
  }

  function serializeTrackSnapshot(track) {
    if (!track || typeof track !== 'object' || !track.id) return null;
    if (!track.on && !track.path) return null;
    const art = typeof track.art === 'string' && /^https:\/\//.test(track.art) ? track.art : '';
    return {
      id: String(track.id),
      on: track.on || false,
      name: track.name || '',
      title: track.title || '',
      artist: track.artist || '',
      album: track.album || '',
      dur: Number.isFinite(Number(track.dur)) ? Number(track.dur) : 0,
      size: Number.isFinite(Number(track.size)) ? Number(track.size) : 0,
      label: track.label || '',
      stream: typeof track.stream === 'string' ? track.stream : '',
      art,
      link: typeof track.link === 'string' ? track.link : '',
      genre: track.genre || '',
      rel: track.rel || '',
      aid: track.aid || 0,
      path: track.path || ''
    };
  }

  function buildPlaybackSnapshot(state) {
    const s = state && typeof state === 'object' ? state : {};
    const cur = typeof s.cur === 'string' && s.cur ? s.cur : null;
    const rawQueue = Array.isArray(s.queue) ? s.queue : [];
    const seen = new Set();
    const queue = [];
    for (const id of rawQueue) {
      if (typeof id === 'string' && id && !seen.has(id) && queue.length < 100) {
        seen.add(id);
        queue.push(id);
      }
    }
    if (cur && !seen.has(cur)) {
      queue.unshift(cur);
      seen.add(cur);
    }

    const snaps = {};
    if (typeof s.trk === 'function') {
      if (cur) {
        const snap = serializeTrackSnapshot(s.trk(cur));
        if (snap) snaps[cur] = snap;
      }
      for (let i = 0; i < queue.length && Object.keys(snaps).length < 50; i++) {
        const id = queue[i];
        if (!snaps[id]) {
          const snap = serializeTrackSnapshot(s.trk(id));
          if (snap) snaps[id] = snap;
        }
      }
    }

    return {
      v: 1,
      cur,
      time: cur ? sanitizeTime(s.time, s.duration) : 0,
      queue,
      snaps,
      updatedAt: Date.now()
    };
  }

  function restorePlaybackSnapshot(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') {
      return { cur: null, time: 0, queue: [] };
    }
    const registerTrack = typeof opts.registerTrack === 'function' ? opts.registerTrack : null;
    const trk = typeof opts.trk === 'function' ? opts.trk : () => null;
    const snaps = raw.snaps && typeof raw.snaps === 'object' ? raw.snaps : {};

    if (registerTrack) {
      for (const id of Object.keys(snaps)) {
        const snap = snaps[id];
        if (snap && snap.id && !trk(snap.id)) {
          registerTrack(snap);
        }
      }
    }

    const rawQueue = Array.isArray(raw.queue) ? raw.queue : [];
    const seen = new Set();
    const queue = [];
    for (const id of rawQueue) {
      if (typeof id === 'string' && id && !seen.has(id) && trk(id)) {
        seen.add(id);
        queue.push(id);
      }
    }

    let cur = typeof raw.cur === 'string' && raw.cur && trk(raw.cur) ? raw.cur : null;
    if (cur && !seen.has(cur)) {
      queue.unshift(cur);
    }

    const curTrack = cur ? trk(cur) : null;
    const time = cur ? sanitizeTime(raw.time, curTrack && curTrack.dur) : 0;

    return { cur, time, queue };
  }

  return {
    PREF_DEFAULTS,
    normalizePrefs,
    sanitizeTime,
    serializeTrackSnapshot,
    buildPlaybackSnapshot,
    restorePlaybackSnapshot
  };
});
