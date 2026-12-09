/**
 * 盤面生成・No-Guess論理ソルバー・3BV計算エンジン
 */
window.MS = window.MS || {};

window.MS.Solver = (() => {
  const DIRS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];

  function getNeighbors(r, c, rows, cols) {
    const list = [];
    for (let i = 0; i < 8; i++) {
      const nr = r + DIRS[i][0];
      const nc = c + DIRS[i][1];
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        list.push(nr * cols + nc);
      }
    }
    return list;
  }

  function buildAdjacency(rows, cols, mines) {
    const total = rows * cols;
    const adj = new Uint8Array(total);
    for (let idx = 0; idx < total; idx++) {
      if (!mines[idx]) continue;
      const r = (idx / cols) | 0;
      const c = idx % cols;
      for (let i = 0; i < 8; i++) {
        const nr = r + DIRS[i][0];
        const nc = c + DIRS[i][1];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          adj[nr * cols + nc]++;
        }
      }
    }
    return adj;
  }

  /**
   * 3BV（最小必要クリック数）を計算
   */
  function compute3BV(rows, cols, mines, adj) {
    const total = rows * cols;
    const visited = new Uint8Array(total);
    let openings = 0;
    const queue = [];

    // 1. 0マスの連結成分（Opening）を数え、その周囲の数字マスもカバー済みにする
    for (let i = 0; i < total; i++) {
      if (mines[i] || adj[i] !== 0 || visited[i]) continue;
      openings++;
      visited[i] = 1;
      queue.length = 0;
      queue.push(i);
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const r = (cur / cols) | 0;
        const c = cur % cols;
        for (let d = 0; d < 8; d++) {
          const nr = r + DIRS[d][0];
          const nc = c + DIRS[d][1];
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const nIdx = nr * cols + nc;
          if (!visited[nIdx] && !mines[nIdx]) {
            visited[nIdx] = 1;
            if (adj[nIdx] === 0) {
              queue.push(nIdx);
            }
          }
        }
      }
    }

    // 2. Openingに隣接していない孤立数字マスを数える
    let isolatedNumbers = 0;
    for (let i = 0; i < total; i++) {
      if (!mines[i] && !visited[i]) {
        isolatedNumbers++;
      }
    }

    return openings + isolatedNumbers;
  }

  /**
   * 推測なしで100%解けるか判定する論理ソルバー
   * 基本制約 + 集合包含（サブセット）推論 + 全体残地雷数推論
   */
  function evaluateSolvability(rows, cols, mines, adj, mineCount, startIdx) {
    const total = rows * cols;
    const safeTotal = total - mineCount;
    const revealed = new Uint8Array(total);
    const flagged = new Uint8Array(total);
    let revealedCount = 0;
    let flaggedCount = 0;

    // 隣接テーブルを事前生成
    const neighbors = new Array(total);
    for (let i = 0; i < total; i++) {
      neighbors[i] = getNeighbors((i / cols) | 0, i % cols, rows, cols);
    }

    const revealQueue = [];
    function revealCell(idx) {
      if (revealed[idx] || flagged[idx]) return;
      revealed[idx] = 1;
      revealedCount++;
      if (adj[idx] === 0) {
        revealQueue.push(idx);
      }
    }

    function flushRevealQueue() {
      let head = 0;
      while (head < revealQueue.length) {
        const cur = revealQueue[head++];
        const nbs = neighbors[cur];
        for (let i = 0; i < nbs.length; i++) {
          const nIdx = nbs[i];
          if (!revealed[nIdx] && !flagged[nIdx]) {
            revealed[nIdx] = 1;
            revealedCount++;
            if (adj[nIdx] === 0) {
              revealQueue.push(nIdx);
            }
          }
        }
      }
      revealQueue.length = 0;
    }

    // 初手オープン
    revealCell(startIdx);
    flushRevealQueue();

    // 論理推論ループ
    let progress = true;
    while (progress && revealedCount < safeTotal) {
      progress = false;

      // Step 1: 基本制約（単一セル推論）
      const constraints = [];
      for (let i = 0; i < total; i++) {
        if (!revealed[i] || adj[i] === 0) continue;
        const nbs = neighbors[i];
        let flags = 0;
        const unknown = [];
        for (let k = 0; k < nbs.length; k++) {
          const nIdx = nbs[k];
          if (flagged[nIdx]) {
            flags++;
          } else if (!revealed[nIdx]) {
            unknown.push(nIdx);
          }
        }
        if (unknown.length === 0) continue;

        const rem = adj[i] - flags;
        if (rem === 0) {
          for (let k = 0; k < unknown.length; k++) revealCell(unknown[k]);
          progress = true;
        } else if (rem === unknown.length) {
          for (let k = 0; k < unknown.length; k++) {
            const u = unknown[k];
            if (!flagged[u]) {
              flagged[u] = 1;
              flaggedCount++;
            }
          }
          progress = true;
        } else {
          constraints.push({ idx: i, unknown, rem });
        }
      }

      if (progress) {
        flushRevealQueue();
        continue;
      }

      // Step 2: 集合包含（サブセット）推論
      // 近接する制約同士（行・列距離2以内）のみ比較して高速化
      const cLen = constraints.length;
      for (let a = 0; a < cLen; a++) {
        const ca = constraints[a];
        const ra = (ca.idx / cols) | 0;
        const colA = ca.idx % cols;

        for (let b = 0; b < cLen; b++) {
          if (a === b) continue;
          const cb = constraints[b];
          if (ca.unknown.length >= cb.unknown.length) continue;

          const rb = (cb.idx / cols) | 0;
          const colB = cb.idx % cols;
          if (Math.abs(ra - rb) > 2 || Math.abs(colA - colB) > 2) continue;

          // ca.unknown が cb.unknown の部分集合か判定
          let isSubset = true;
          for (let k = 0; k < ca.unknown.length; k++) {
            if (cb.unknown.indexOf(ca.unknown[k]) === -1) {
              isSubset = false;
              break;
            }
          }
          if (!isSubset) continue;

          const diff = [];
          for (let k = 0; k < cb.unknown.length; k++) {
            const u = cb.unknown[k];
            if (ca.unknown.indexOf(u) === -1) diff.push(u);
          }

          const remDiff = cb.rem - ca.rem;
          if (remDiff === 0) {
            for (let k = 0; k < diff.length; k++) revealCell(diff[k]);
            progress = true;
          } else if (remDiff === diff.length) {
            for (let k = 0; k < diff.length; k++) {
              const u = diff[k];
              if (!flagged[u]) {
                flagged[u] = 1;
                flaggedCount++;
              }
            }
            progress = true;
          }
        }
      }

      if (progress) {
        flushRevealQueue();
        continue;
      }

      // Step 3: 残地雷数による全体推論
      const remainingMines = mineCount - flaggedCount;
      const remainingUnknown = total - revealedCount - flaggedCount;
      if (remainingUnknown > 0) {
        if (remainingMines === 0) {
          for (let i = 0; i < total; i++) {
            if (!revealed[i] && !flagged[i]) revealCell(i);
          }
          flushRevealQueue();
          progress = true;
        } else if (remainingMines === remainingUnknown) {
          for (let i = 0; i < total; i++) {
            if (!revealed[i] && !flagged[i]) {
              flagged[i] = 1;
              flaggedCount++;
            }
          }
          progress = true;
        }
      }
    }

    return {
      solvable: revealedCount === safeTotal,
      ratio: revealedCount / safeTotal
    };
  }

  /**
   * ランダムに地雷を配置（startIdx とその周囲8マスは安全保証）
   */
  function placeMines(rows, cols, mineCount, startIdx, rng) {
    const total = rows * cols;
    const mines = new Uint8Array(total);
    const forbidden = new Set([startIdx]);
    const sr = (startIdx / cols) | 0;
    const sc = startIdx % cols;
    for (let i = 0; i < 8; i++) {
      const nr = sr + DIRS[i][0];
      const nc = sc + DIRS[i][1];
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        forbidden.add(nr * cols + nc);
      }
    }

    const candidates = [];
    for (let i = 0; i < total; i++) {
      if (!forbidden.has(i)) candidates.push(i);
    }

    // Fisher-Yates シャッフルで先頭 mineCount 個を地雷にする
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const count = Math.min(mineCount, candidates.length);
    for (let i = 0; i < count; i++) {
      mines[candidates[i]] = 1;
    }
    return mines;
  }

  /**
   * 盤面を生成する
   */
  function generateBoard({ rows, cols, mineCount, startR, startC, noGuess = true, rng = Math.random }) {
    const startIdx = startR * cols + startC;

    if (!noGuess) {
      const mines = placeMines(rows, cols, mineCount, startIdx, rng);
      const adj = buildAdjacency(rows, cols, mines);
      const bbbv = compute3BV(rows, cols, mines, adj);
      return { mines, adj, bbbv, verifiedNoGuess: false, startR, startC };
    }

    const maxAttempts = rows * cols >= 400 ? 350 : 250;
    const timeLimitMs = 320;
    const t0 = performance.now();

    let bestCandidate = null;
    let bestRatio = -1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const mines = placeMines(rows, cols, mineCount, startIdx, rng);
      const adj = buildAdjacency(rows, cols, mines);
      const res = evaluateSolvability(rows, cols, mines, adj, mineCount, startIdx);

      if (res.solvable) {
        const bbbv = compute3BV(rows, cols, mines, adj);
        return { mines, adj, bbbv, verifiedNoGuess: true, startR, startC };
      }

      if (res.ratio > bestRatio) {
        bestRatio = res.ratio;
        bestCandidate = { mines, adj };
      }

      if (attempt > 15 && performance.now() - t0 > timeLimitMs) {
        break;
      }
    }

    // 時間上限時は最も論理進行率の高かった盤面を返す
    const fallback = bestCandidate;
    const bbbv = compute3BV(rows, cols, fallback.mines, fallback.adj);
    return {
      mines: fallback.mines,
      adj: fallback.adj,
      bbbv,
      verifiedNoGuess: false,
      startR,
      startC
    };
  }

  /**
   * デイリーチャレンジ用の世界共通盤面を生成（12x12 / 22地雷 / No-Guess）
   */
  function generateDailyBoard(dateKey) {
    const rows = 12;
    const cols = 12;
    const mineCount = 22;
    const rng = window.MS.PRNG.createRng(`sweepdle-daily-v2-${dateKey}`);
    // 中央寄りの安全なスタート位置を決定論的に選出
    const startR = 3 + Math.floor(rng() * (rows - 6));
    const startC = 3 + Math.floor(rng() * (cols - 6));

    // デイリーは必ず100% No-Guess盤面になるまで決定論的に探索
    const startIdx = startR * cols + startC;
    for (let attempt = 0; attempt < 600; attempt++) {
      const mines = placeMines(rows, cols, mineCount, startIdx, rng);
      const adj = buildAdjacency(rows, cols, mines);
      const res = evaluateSolvability(rows, cols, mines, adj, mineCount, startIdx);
      if (res.solvable) {
        const bbbv = compute3BV(rows, cols, mines, adj);
        return { rows, cols, mineCount, mines, adj, bbbv, verifiedNoGuess: true, startR, startC };
      }
    }

    // 万が一のフォールバック
    return Object.assign(
      { rows, cols, mineCount },
      generateBoard({ rows, cols, mineCount, startR, startC, noGuess: false, rng })
    );
  }

  return {
    DIRS,
    compute3BV,
    generateBoard,
    generateDailyBoard
  };
})();
