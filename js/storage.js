/**
 * ローカルストレージ管理（設定・ベストタイム・デイリー連続記録）
 */
window.MS = window.MS || {};

window.MS.Storage = (() => {
  const KEY = 'sweepdle_v1';

  const DEFAULT_DATA = {
    settings: {
      theme: 'dark',
      sound: true,
      noGuess: true
    },
    stats: {
      wins: 0,
      pureClears: 0,
      maxCombo: 0,
      dailyStreak: 0,
      lastDailyClearDate: null,
      bestTimes: {
        daily: null,
        beginner: null,
        intermediate: null,
        expert: null
      }
    },
    dailyResults: {} // dateKey -> { won, timeSec, pure, rank, efficiency, maxCombo }
  };

  function cloneDefault() {
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return cloneDefault();
      const parsed = JSON.parse(raw);
      const base = cloneDefault();
      return {
        settings: Object.assign(base.settings, parsed.settings || {}),
        stats: Object.assign(base.stats, parsed.stats || {}, {
          bestTimes: Object.assign(base.stats.bestTimes, (parsed.stats && parsed.stats.bestTimes) || {})
        }),
        dailyResults: parsed.dailyResults || {}
      };
    } catch {
      return cloneDefault();
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // プライベートブラウジング等で保存不可でもゲーム自体は継続
    }
  }

  function updateSetting(key, value) {
    const data = load();
    data.settings[key] = value;
    save(data);
    return data;
  }

  function recordWin({ mode, dateKey, timeSec, pure, rank, efficiency, maxCombo }) {
    const data = load();
    const s = data.stats;
    s.wins += 1;
    if (pure) s.pureClears += 1;
    if (maxCombo > s.maxCombo) s.maxCombo = maxCombo;

    let isNewBest = false;
    const prevBest = s.bestTimes[mode];
    if (prevBest === null || timeSec < prevBest) {
      s.bestTimes[mode] = timeSec;
      isNewBest = true;
    }

    if (mode === 'daily' && dateKey) {
      const alreadyClearedToday = Boolean(data.dailyResults[dateKey] && data.dailyResults[dateKey].won);
      if (!alreadyClearedToday) {
        const yesterday = window.MS.PRNG.getYesterdayKey();
        if (s.lastDailyClearDate === yesterday) {
          s.dailyStreak += 1;
        } else if (s.lastDailyClearDate !== dateKey) {
          s.dailyStreak = 1;
        }
        s.lastDailyClearDate = dateKey;
      }

      // 今日の記録を保存（既クリアの場合はより速いタイムを保持）
      const prevDaily = data.dailyResults[dateKey];
      if (!prevDaily || !prevDaily.won || timeSec < prevDaily.timeSec) {
        data.dailyResults[dateKey] = { won: true, timeSec, pure, rank, efficiency, maxCombo };
      }
    }

    save(data);
    return { data, isNewBest };
  }

  function resetStats() {
    const data = load();
    data.stats = cloneDefault().stats;
    data.dailyResults = {};
    save(data);
    return data;
  }

  return {
    load,
    save,
    updateSetting,
    recordWin,
    resetStats
  };
})();
