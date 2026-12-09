/**
 * 3BV・効率(IOE)ランク評価 ＆ Wordle風シェアテキスト生成
 */
window.MS = window.MS || {};

window.MS.Share = (() => {
  const MODE_NAMES = {
    daily: 'Daily',
    beginner: '初級 (9×9)',
    intermediate: '中級 (16×16)',
    expert: '上級 (30×16)'
  };

  function formatTime(sec) {
    const whole = Math.max(0, Math.floor(sec));
    const m = String(Math.floor(whole / 60)).padStart(2, '0');
    const s = String(whole % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  /**
   * 3BVと手数から効率(IOE)とランクを算出
   */
  function evaluatePerformance({ won, bbbv, clicks, elapsedSec, pure }) {
    if (!won) {
      return {
        efficiency: 0,
        bbbvs: 0,
        rank: 'F'
      };
    }

    const safeClicks = Math.max(1, clicks);
    const efficiency = Math.min(100, Math.round((bbbv / safeClicks) * 100));
    const bbbvs = elapsedSec > 0 ? Number((bbbv / elapsedSec).toFixed(2)) : 0;

    // 効率ベース + Pure Clear ボーナス考慮
    let rank = 'C';
    if (efficiency >= 85 && pure) {
      rank = 'S';
    } else if (efficiency >= 72) {
      rank = 'A';
    } else if (efficiency >= 55) {
      rank = 'B';
    }

    return { efficiency, bbbvs, rank };
  }

  /**
   * 盤面を 5x5（上級は 8x4）のミニ絵文字グリッドに要約する
   */
  function buildEmojiGrid({ rows, cols, mines, revealed, flagged, boomIdx, scannedCells }) {
    const gridCols = cols >= 24 ? 8 : 5;
    const gridRows = cols >= 24 ? 4 : 5;
    const lines = [];

    for (let gr = 0; gr < gridRows; gr++) {
      const rStart = Math.floor((gr * rows) / gridRows);
      const rEnd = Math.max(rStart + 1, Math.floor(((gr + 1) * rows) / gridRows));
      let line = '';

      for (let gc = 0; gc < gridCols; gc++) {
        const cStart = Math.floor((gc * cols) / gridCols);
        const cEnd = Math.max(cStart + 1, Math.floor(((gc + 1) * cols) / gridCols));

        let hasBoom = false;
        let hasScanned = false;
        let safeCells = 0;
        let openedSafe = 0;

        for (let r = rStart; r < rEnd; r++) {
          for (let c = cStart; c < cEnd; c++) {
            const idx = r * cols + c;
            if (idx === boomIdx) hasBoom = true;
            if (scannedCells && scannedCells.has(idx)) hasScanned = true;
            if (!mines[idx]) {
              safeCells++;
              if (revealed[idx]) openedSafe++;
            }
          }
        }

        if (hasBoom) {
          line += '💥';
        } else if (hasScanned) {
          line += '🟪';
        } else if (safeCells === 0 || openedSafe === safeCells) {
          line += '🟩';
        } else if (openedSafe > 0) {
          line += '🟨';
        } else {
          line += '⬛';
        }
      }
      lines.push(line);
    }

    return lines.join('\n');
  }

  /**
   * シェア用テキスト生成
   */
  function buildShareText({
    mode,
    dateKey,
    won,
    elapsedSec,
    pure,
    rank,
    efficiency,
    bbbv,
    bbbvs,
    maxCombo,
    boardState
  }) {
    const title =
      mode === 'daily'
        ? `💣 Sweepdle Daily #${dateKey}`
        : `💣 Sweepdle ${MODE_NAMES[mode] || mode}`;

    const badge = won ? (pure ? '✨Pure' : '📡Scan') : '💥BOOM';
    const summary = won
      ? `⏱ ${formatTime(elapsedSec)} | ${badge} | 🏆Rank ${rank} (${efficiency}%)`
      : `⏱ ${formatTime(elapsedSec)} | ${badge}`;

    const metrics = `🔥 Max Combo: ${maxCombo} | 3BV: ${bbbv}${won ? ` (${bbbvs}/s)` : ''}`;
    const grid = buildEmojiGrid(boardState);
    const url = window.location.href.startsWith('http') ? `\n${window.location.href}` : '';

    return `${title}\n${summary}\n${metrics}\n${grid}${url}`;
  }

  return {
    formatTime,
    evaluatePerformance,
    buildShareText
  };
})();
