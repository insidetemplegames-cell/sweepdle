/**
 * Sweepdle — Daily Minesweeper メインゲーム制御
 */
window.MS = window.MS || {};

(() => {
  const { PRNG, Solver, Sound, Storage, Share } = window.MS;

  const MODES = {
    daily: { rows: 12, cols: 12, mines: 22, label: 'デイリー' },
    beginner: { rows: 9, cols: 9, mines: 10, label: '初級' },
    intermediate: { rows: 16, cols: 16, mines: 40, label: '中級' },
    expert: { rows: 16, cols: 30, mines: 99, label: '上級' }
  };

  const COMBO_WINDOW_MS = 2600;
  const LONG_PRESS_MS = 380;

  // DOM 参照
  const el = {
    modeTabs: document.querySelectorAll('.mode-tab'),
    dailyStatusBadge: document.getElementById('daily-status-badge'),
    noGuessWrapper: document.getElementById('no-guess-wrapper'),
    toggleNoGuess: document.getElementById('toggle-no-guess'),
    dailyInfo: document.getElementById('daily-info'),
    dailyDateLabel: document.getElementById('daily-date-label'),
    streakPill: document.getElementById('streak-pill'),
    board3bvPill: document.getElementById('board-3bv-pill'),
    btnRestart: document.getElementById('btn-restart'),
    hudMines: document.getElementById('hud-mines'),
    hudTimer: document.getElementById('hud-timer'),
    comboMeter: document.getElementById('combo-meter'),
    comboCount: document.getElementById('combo-count'),
    comboBarFill: document.getElementById('combo-bar-fill'),
    btnToolDig: document.getElementById('btn-tool-dig'),
    btnToolFlag: document.getElementById('btn-tool-flag'),
    btnScanner: document.getElementById('btn-scanner'),
    scannerCount: document.getElementById('scanner-count'),
    statusBanner: document.getElementById('status-banner'),
    boardFrame: document.getElementById('board-frame'),
    boardGrid: document.getElementById('board-grid'),
    btnSound: document.getElementById('btn-sound'),
    btnTheme: document.getElementById('btn-theme'),
    btnStats: document.getElementById('btn-stats'),
    btnHelp: document.getElementById('btn-help'),
    // モーダル類
    resultModal: document.getElementById('result-modal'),
    resultBadges: document.getElementById('result-badges'),
    resultTitle: document.getElementById('result-title'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultRank: document.getElementById('result-rank'),
    resEfficiency: document.getElementById('res-efficiency'),
    res3bvs: document.getElementById('res-3bvs'),
    resTime: document.getElementById('res-time'),
    res3bv: document.getElementById('res-3bv'),
    resCombo: document.getElementById('res-combo'),
    resBest: document.getElementById('res-best'),
    sharePreviewText: document.getElementById('share-preview-text'),
    btnCopyShare: document.getElementById('btn-copy-share'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    statsModal: document.getElementById('stats-modal'),
    statStreak: document.getElementById('stat-streak'),
    statWins: document.getElementById('stat-wins'),
    statPure: document.getElementById('stat-pure'),
    statMaxCombo: document.getElementById('stat-max-combo'),
    bestTimesList: document.getElementById('best-times-list'),
    btnResetStats: document.getElementById('btn-reset-stats'),
    helpModal: document.getElementById('help-modal'),
    toast: document.getElementById('toast')
  };

  // ゲーム状態
  const state = {
    mode: 'daily',
    dateKey: PRNG.getTodayKey(),
    rows: 12,
    cols: 12,
    mineCount: 22,
    noGuess: true,
    tool: 'dig', // 'dig' | 'flag'

    // 盤面データ
    generated: false,
    mines: null,
    adj: null,
    revealed: null,
    flagged: null,
    bbbv: 0,
    startHintIdx: -1,
    boomIdx: -1,

    // 進行状態
    status: 'ready', // 'ready' | 'playing' | 'won' | 'lost'
    revealedCount: 0,
    flaggedCount: 0,
    clicks: 0,
    startTimeMs: 0,
    elapsedSec: 0,
    timerId: null,

    // コンボ
    combo: 0,
    maxCombo: 0,
    comboExpiresAt: 0,
    comboRafId: null,

    // スキャナー
    scannerRemaining: 1,
    scannerArmed: false,
    scannerUsed: false,
    scannedCells: new Set(),

    // DOM セル配列
    cellEls: [],
    lastShareText: ''
  };

  let toastTimer = null;
  let longPressTimer = null;
  let longPressTriggered = false;

  // =========================================================================
  // 初期化
  // =========================================================================
  function init() {
    const saved = Storage.load();
    applyTheme(saved.settings.theme);
    Sound.setEnabled(saved.settings.sound);
    el.btnSound.textContent = saved.settings.sound ? '🔊' : '🔇';
    state.noGuess = saved.settings.noGuess;
    el.toggleNoGuess.checked = state.noGuess;

    bindEvents();
    updateDailyMetaUI();
    startNewGame('daily');
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    el.btnTheme.textContent = theme === 'dark' ? '🌙' : '☀️';
  }

  function showToast(msg, duration = 2200) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, duration);
  }

  // =========================================================================
  // 新規ゲーム開始・盤面構築
  // =========================================================================
  function startNewGame(mode = state.mode) {
    stopTimer();
    stopComboLoop();
    clearPreviewClasses();

    state.mode = mode;
    state.dateKey = PRNG.getTodayKey();
    const cfg = MODES[mode];
    state.rows = cfg.rows;
    state.cols = cfg.cols;
    state.mineCount = cfg.mines;

    state.generated = false;
    state.mines = new Uint8Array(state.rows * state.cols);
    state.adj = new Uint8Array(state.rows * state.cols);
    state.revealed = new Uint8Array(state.rows * state.cols);
    state.flagged = new Uint8Array(state.rows * state.cols);
    state.bbbv = 0;
    state.startHintIdx = -1;
    state.boomIdx = -1;

    state.status = 'ready';
    state.revealedCount = 0;
    state.flaggedCount = 0;
    state.clicks = 0;
    state.elapsedSec = 0;

    state.combo = 0;
    state.maxCombo = 0;
    state.comboExpiresAt = 0;

    state.scannerRemaining = 1;
    state.scannerArmed = false;
    state.scannerUsed = false;
    state.scannedCells = new Set();

    // UI 更新
    el.modeTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    const isDaily = mode === 'daily';
    el.dailyInfo.hidden = !isDaily;
    el.noGuessWrapper.classList.toggle('disabled', isDaily);
    el.toggleNoGuess.disabled = isDaily;
    el.toggleNoGuess.checked = isDaily ? true : state.noGuess;

    if (isDaily) {
      // デイリーは世界共通盤面を事前生成し、安全なスタート地点（★）を表示
      const daily = Solver.generateDailyBoard(state.dateKey);
      state.mines = daily.mines;
      state.adj = daily.adj;
      state.bbbv = daily.bbbv;
      state.generated = true;
      state.startHintIdx = daily.startR * state.cols + daily.startC;
      el.board3bvPill.textContent = `3BV: ${state.bbbv}`;
      setBanner(`📅 今日のデイリー（No-Guess保証） — 光っている ★ マスからスタート！`);
    } else {
      el.board3bvPill.textContent = '3BV: --';
      setBanner('');
    }

    updateDailyMetaUI();
    updateHud();
    updateComboUI(0);
    updateScannerUI();
    renderBoard();
  }

  function setBanner(text) {
    if (!text) {
      el.statusBanner.hidden = true;
      el.statusBanner.textContent = '';
    } else {
      el.statusBanner.textContent = text;
      el.statusBanner.hidden = false;
    }
  }

  function updateDailyMetaUI() {
    const data = Storage.load();
    const today = PRNG.getTodayKey();
    el.dailyDateLabel.textContent = `#${today}`;
    el.streakPill.textContent = `🔥 ${data.stats.dailyStreak}日連続`;
    const clearedToday = Boolean(data.dailyResults[today] && data.dailyResults[today].won);
    el.dailyStatusBadge.hidden = !clearedToday;
  }

  function updateCellSize() {
    const vw = Math.min(window.innerWidth - 36, 1060);
    let size;
    if (state.cols <= 9) {
      size = Math.min(44, Math.floor((vw - 24) / state.cols) - 3);
    } else if (state.cols <= 12) {
      size = Math.min(38, Math.max(22, Math.floor((vw - 24) / state.cols) - 3));
    } else if (state.cols <= 16) {
      size = Math.min(34, Math.max(20, Math.floor((vw - 24) / state.cols) - 3));
    } else {
      size = Math.min(31, Math.max(24, Math.floor((vw - 24) / state.cols) - 3));
    }
    document.documentElement.style.setProperty('--cell-size', `${size}px`);
  }

  function renderBoard() {
    updateCellSize();
    el.boardGrid.innerHTML = '';
    el.boardGrid.style.gridTemplateColumns = `repeat(${state.cols}, var(--cell-size))`;
    el.boardFrame.classList.remove('combo-glow', 'scanner-armed');

    const frag = document.createDocumentFragment();
    state.cellEls = new Array(state.rows * state.cols);

    for (let i = 0; i < state.rows * state.cols; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell closed';
      btn.dataset.idx = String(i);
      btn.setAttribute('aria-label', `行${((i / state.cols) | 0) + 1} 列${(i % state.cols) + 1}`);
      if (i === state.startHintIdx) {
        btn.classList.add('start-hint');
      }
      state.cellEls[i] = btn;
      frag.appendChild(btn);
    }

    el.boardGrid.appendChild(frag);
  }

  // =========================================================================
  // タイマー & HUD
  // =========================================================================
  function startTimer() {
    if (state.timerId) return;
    state.startTimeMs = performance.now();
    state.timerId = setInterval(() => {
      state.elapsedSec = (performance.now() - state.startTimeMs) / 1000;
      el.hudTimer.textContent = Share.formatTime(state.elapsedSec);
    }, 200);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateHud() {
    const remaining = state.mineCount - state.flaggedCount;
    const sign = remaining < 0 ? '-' : '';
    el.hudMines.textContent = `${sign}${String(Math.abs(remaining)).padStart(3, '0')}`;
    el.hudTimer.textContent = Share.formatTime(state.elapsedSec);
  }

  function updateScannerUI() {
    el.scannerCount.textContent = String(state.scannerRemaining);
    const canUse =
      state.scannerRemaining > 0 &&
      (state.status === 'playing' || (state.status === 'ready' && state.generated));
    el.btnScanner.disabled = !canUse;
    el.btnScanner.classList.toggle('armed', state.scannerArmed);
    el.boardFrame.classList.toggle('scanner-armed', state.scannerArmed);
  }

  // =========================================================================
  // コンボ演出
  // =========================================================================
  function triggerCombo(openedCount, isChord) {
    const now = performance.now();
    if (now <= state.comboExpiresAt) {
      state.combo += 1;
    } else {
      state.combo = 1;
    }
    if (state.combo > state.maxCombo) {
      state.maxCombo = state.combo;
    }
    state.comboExpiresAt = now + COMBO_WINDOW_MS;

    if (isChord) {
      Sound.playChord(state.combo, openedCount);
    } else {
      Sound.playReveal(state.combo, openedCount);
    }

    updateComboUI(100);
    el.comboMeter.classList.remove('pop');
    void el.comboMeter.offsetWidth;
    el.comboMeter.classList.add('pop');

    if (!state.comboRafId) {
      state.comboRafId = requestAnimationFrame(tickCombo);
    }
  }

  function tickCombo() {
    const remaining = state.comboExpiresAt - performance.now();
    if (remaining <= 0 || state.status !== 'playing') {
      state.combo = 0;
      updateComboUI(0);
      state.comboRafId = null;
      return;
    }
    const pct = Math.max(0, (remaining / COMBO_WINDOW_MS) * 100);
    updateComboUI(pct);
    state.comboRafId = requestAnimationFrame(tickCombo);
  }

  function stopComboLoop() {
    if (state.comboRafId) {
      cancelAnimationFrame(state.comboRafId);
      state.comboRafId = null;
    }
  }

  function updateComboUI(barPercent) {
    el.comboCount.textContent = String(state.combo);
    el.comboBarFill.style.width = `${barPercent}%`;
    el.comboMeter.classList.toggle('active', state.combo >= 3);
    el.comboMeter.classList.toggle('hot', state.combo >= 8);
    el.boardFrame.classList.toggle('combo-glow', state.combo >= 6 && state.status === 'playing');
  }

  // =========================================================================
  // セル操作（掘る / 旗 / Chording / スキャナー）
  // =========================================================================
  function getNeighbors(idx) {
    const r = (idx / state.cols) | 0;
    const c = idx % state.cols;
    const list = [];
    for (let i = 0; i < 8; i++) {
      const nr = r + Solver.DIRS[i][0];
      const nc = c + Solver.DIRS[i][1];
      if (nr >= 0 && nr < state.rows && nc >= 0 && nc < state.cols) {
        list.push(nr * state.cols + nc);
      }
    }
    return list;
  }

  function getArea3x3(idx) {
    const list = getNeighbors(idx);
    list.push(idx);
    return list;
  }

  function ensureBoardGenerated(firstIdx) {
    if (state.generated) return;
    const r = (firstIdx / state.cols) | 0;
    const c = firstIdx % state.cols;
    const board = Solver.generateBoard({
      rows: state.rows,
      cols: state.cols,
      mineCount: state.mineCount,
      startR: r,
      startC: c,
      noGuess: state.noGuess
    });
    state.mines = board.mines;
    state.adj = board.adj;
    state.bbbv = board.bbbv;
    state.generated = true;
    el.board3bvPill.textContent = `3BV: ${state.bbbv}`;
    if (state.noGuess && !board.verifiedNoGuess) {
      showToast('論理優先盤面を生成しました（超高密度のため一部推測の可能性あり）', 2600);
    }
  }

  function handlePrimaryAction(idx) {
    if (state.status === 'won' || state.status === 'lost') return;

    // スキャナー武装中
    if (state.scannerArmed) {
      executeScanner(idx);
      return;
    }

    // すでに開いている数字マスなら Chording を試行
    if (state.revealed[idx]) {
      if (state.adj[idx] > 0) {
        attemptChord(idx);
      }
      return;
    }

    // モバイル等の「旗」ツール選択時
    if (state.tool === 'flag') {
      toggleFlag(idx);
      return;
    }

    // 旗が立っているマスは掘らない
    if (state.flagged[idx]) return;

    // 初手処理
    if (state.status === 'ready') {
      ensureBoardGenerated(idx);
      state.status = 'playing';
      clearStartHint();
      setBanner('');
      startTimer();
      updateScannerUI();
    }

    state.clicks += 1;
    revealFrom(idx, false);
  }

  function clearStartHint() {
    if (state.startHintIdx >= 0 && state.cellEls[state.startHintIdx]) {
      state.cellEls[state.startHintIdx].classList.remove('start-hint');
    }
    state.startHintIdx = -1;
  }

  function toggleFlag(idx) {
    if (state.status === 'won' || state.status === 'lost') return;
    if (state.scannerArmed) {
      disarmScanner();
      return;
    }
    if (state.revealed[idx]) return;

    if (state.status === 'ready' && state.generated) {
      state.status = 'playing';
      clearStartHint();
      setBanner('');
      startTimer();
      updateScannerUI();
    }

    const cellEl = state.cellEls[idx];
    if (state.flagged[idx]) {
      state.flagged[idx] = 0;
      state.flaggedCount--;
      cellEl.classList.remove('flagged', 'scanned-flag');
      cellEl.textContent = '';
      Sound.playFlag(false);
    } else {
      state.flagged[idx] = 1;
      state.flaggedCount++;
      cellEl.classList.add('flagged');
      cellEl.textContent = '🚩';
      Sound.playFlag(true);
    }
    state.clicks += 1;
    updateHud();
  }

  function revealFrom(startIdx, isChord) {
    if (state.mines[startIdx]) {
      triggerLoss(startIdx);
      return;
    }

    const originR = (startIdx / state.cols) | 0;
    const originC = startIdx % state.cols;
    const queue = [startIdx];
    const newlyOpened = [];

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (state.revealed[cur] || state.flagged[cur]) continue;

      state.revealed[cur] = 1;
      state.revealedCount++;
      newlyOpened.push(cur);

      if (state.adj[cur] === 0) {
        const nbs = getNeighbors(cur);
        for (let i = 0; i < nbs.length; i++) {
          const nIdx = nbs[i];
          if (!state.revealed[nIdx] && !state.flagged[nIdx] && !state.mines[nIdx]) {
            queue.push(nIdx);
          }
        }
      }
    }

    if (newlyOpened.length === 0) return;

    // 距離に応じた波紋アニメーションで描画
    for (let i = 0; i < newlyOpened.length; i++) {
      const idx = newlyOpened[i];
      const r = (idx / state.cols) | 0;
      const c = idx % state.cols;
      const dist = Math.hypot(r - originR, c - originC);
      const delayMs = Math.min(260, Math.round(dist * 24));
      renderOpenCell(idx, delayMs);
    }

    triggerCombo(newlyOpened.length, isChord);
    checkWinCondition();
  }

  function renderOpenCell(idx, delayMs = 0) {
    const cellEl = state.cellEls[idx];
    const num = state.adj[idx];
    cellEl.classList.remove('closed', 'flagged', 'start-hint', 'chord-preview');
    cellEl.classList.add('open', 'reveal-anim');
    cellEl.style.setProperty('--delay', `${delayMs}ms`);
    if (num > 0) {
      cellEl.classList.add(`n${num}`, 'has-num');
      cellEl.textContent = String(num);
    } else {
      cellEl.textContent = '';
    }
  }

  /**
   * Chording（コード操作）
   */
  function attemptChord(idx) {
    const nbs = getNeighbors(idx);
    let flags = 0;
    const toOpen = [];

    for (let i = 0; i < nbs.length; i++) {
      const nIdx = nbs[i];
      if (state.flagged[nIdx]) {
        flags++;
      } else if (!state.revealed[nIdx]) {
        toOpen.push(nIdx);
      }
    }

    if (toOpen.length === 0) return;

    // 周囲の旗数が数字と一致しない場合は一瞬ハイライトだけ見せる
    if (flags !== state.adj[idx]) {
      toOpen.forEach((nIdx) => state.cellEls[nIdx].classList.add('chord-preview'));
      setTimeout(() => {
        toOpen.forEach((nIdx) => state.cellEls[nIdx].classList.remove('chord-preview'));
      }, 150);
      return;
    }

    state.clicks += 1;

    // 地雷が混ざっていたら爆発
    for (let i = 0; i < toOpen.length; i++) {
      if (state.mines[toOpen[i]]) {
        triggerLoss(toOpen[i]);
        return;
      }
    }

    // すべて安全なら一括オープン
    const originR = (idx / state.cols) | 0;
    const originC = idx % state.cols;
    const queue = toOpen.slice();
    const newlyOpened = [];

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (state.revealed[cur] || state.flagged[cur]) continue;
      state.revealed[cur] = 1;
      state.revealedCount++;
      newlyOpened.push(cur);

      if (state.adj[cur] === 0) {
        const subNbs = getNeighbors(cur);
        for (let k = 0; k < subNbs.length; k++) {
          const sIdx = subNbs[k];
          if (!state.revealed[sIdx] && !state.flagged[sIdx] && !state.mines[sIdx]) {
            queue.push(sIdx);
          }
        }
      }
    }

    for (let i = 0; i < newlyOpened.length; i++) {
      const nIdx = newlyOpened[i];
      const r = (nIdx / state.cols) | 0;
      const c = nIdx % state.cols;
      const dist = Math.hypot(r - originR, c - originC);
      renderOpenCell(nIdx, Math.min(220, Math.round(dist * 22)));
    }

    if (newlyOpened.length > 0) {
      triggerCombo(newlyOpened.length, true);
      checkWinCondition();
    }
  }

  /**
   * 1ゲーム1回限定 3×3 スキャナー
   */
  function armScanner() {
    if (state.scannerRemaining <= 0) return;
    if (state.status !== 'playing' && !(state.status === 'ready' && state.generated)) return;

    state.scannerArmed = !state.scannerArmed;
    clearPreviewClasses();
    updateScannerUI();
    if (state.scannerArmed) {
      setBanner('📡 スキャナー待機中：調査したい 3×3 エリアの中心マスをクリック（右クリックでキャンセル）');
    } else {
      setBanner(state.status === 'ready' && state.mode === 'daily'
        ? '📅 今日のデイリー（No-Guess保証） — 光っている ★ マスからスタート！'
        : '');
    }
  }

  function disarmScanner() {
    state.scannerArmed = false;
    clearPreviewClasses();
    updateScannerUI();
    setBanner('');
  }

  function executeScanner(centerIdx) {
    if (state.status === 'ready' && state.generated) {
      state.status = 'playing';
      clearStartHint();
      startTimer();
    }

    const area = getArea3x3(centerIdx);
    let detectedMines = 0;
    const safeUnopened = [];

    for (let i = 0; i < area.length; i++) {
      const idx = area[i];
      state.scannedCells.add(idx);
      if (state.mines[idx]) {
        detectedMines++;
        if (!state.flagged[idx]) {
          state.flagged[idx] = 1;
          state.flaggedCount++;
          const cellEl = state.cellEls[idx];
          cellEl.classList.add('flagged', 'scanned-flag');
          cellEl.textContent = '🚩';
        }
      } else {
        // 誤って旗が立っていたら外す
        if (state.flagged[idx]) {
          state.flagged[idx] = 0;
          state.flaggedCount--;
          const cellEl = state.cellEls[idx];
          cellEl.classList.remove('flagged', 'scanned-flag');
          cellEl.textContent = '';
        }
        if (!state.revealed[idx]) {
          safeUnopened.push(idx);
        }
      }
    }

    state.scannerRemaining = 0;
    state.scannerUsed = true;
    state.scannerArmed = false;
    clearPreviewClasses();
    setBanner('');
    Sound.playScanner();
    updateScannerUI();
    updateHud();

    // 範囲内に地雷が0個だった場合は、安全マスを自動オープンしてあげる
    if (detectedMines === 0 && safeUnopened.length > 0) {
      showToast('📡 スキャン完了：この 3×3 エリアは安全でした！');
      revealFrom(safeUnopened[0], false);
    } else {
      showToast(`📡 スキャン完了：地雷を ${detectedMines} 個検知しました！`);
    }
  }

  // =========================================================================
  // 勝敗判定 & リザルト表示
  // =========================================================================
  function checkWinCondition() {
    const safeTotal = state.rows * state.cols - state.mineCount;
    if (state.revealedCount < safeTotal) return;

    state.status = 'won';
    stopTimer();
    stopComboLoop();
    state.elapsedSec = state.startTimeMs ? (performance.now() - state.startTimeMs) / 1000 : 0;
    el.hudTimer.textContent = Share.formatTime(state.elapsedSec);

    // 残りの地雷すべてに自動で旗を立てる
    for (let i = 0; i < state.mines.length; i++) {
      if (state.mines[i] && !state.flagged[i]) {
        state.flagged[i] = 1;
        state.flaggedCount++;
        state.cellEls[i].classList.add('flagged');
        state.cellEls[i].textContent = '🚩';
      }
    }
    updateHud();
    updateScannerUI();
    Sound.playWin();

    const pure = !state.scannerUsed;
    const perf = Share.evaluatePerformance({
      won: true,
      bbbv: state.bbbv,
      clicks: state.clicks,
      elapsedSec: state.elapsedSec,
      pure
    });

    const { isNewBest } = Storage.recordWin({
      mode: state.mode,
      dateKey: state.dateKey,
      timeSec: state.elapsedSec,
      pure,
      rank: perf.rank,
      efficiency: perf.efficiency,
      maxCombo: state.maxCombo
    });

    updateDailyMetaUI();
    setTimeout(() => showResultModal(true, perf, pure, isNewBest), 380);
  }

  function triggerLoss(boomIdx) {
    state.status = 'lost';
    state.boomIdx = boomIdx;
    stopTimer();
    stopComboLoop();
    state.elapsedSec = state.startTimeMs ? (performance.now() - state.startTimeMs) / 1000 : 0;
    updateScannerUI();
    Sound.playBoom();

    // すべての地雷と誤旗を表示
    for (let i = 0; i < state.mines.length; i++) {
      const cellEl = state.cellEls[i];
      if (i === boomIdx) {
        cellEl.classList.remove('closed');
        cellEl.classList.add('open', 'boom');
        cellEl.textContent = '💥';
      } else if (state.mines[i] && !state.flagged[i]) {
        cellEl.classList.remove('closed');
        cellEl.classList.add('open', 'mine');
        cellEl.textContent = '💣';
      } else if (!state.mines[i] && state.flagged[i]) {
        cellEl.classList.remove('closed', 'flagged');
        cellEl.classList.add('open', 'wrong-flag');
        cellEl.textContent = '✕';
      }
    }

    const perf = Share.evaluatePerformance({
      won: false,
      bbbv: state.bbbv,
      clicks: state.clicks,
      elapsedSec: state.elapsedSec,
      pure: false
    });

    setTimeout(() => showResultModal(false, perf, false, false), 520);
  }

  function showResultModal(won, perf, pure, isNewBest) {
    el.resultBadges.innerHTML = '';
    if (state.mode === 'daily') {
      el.resultBadges.insertAdjacentHTML('beforeend', `<span class="badge-pill badge-daily">📅 Daily #${state.dateKey}</span>`);
    }
    if (won && pure) {
      el.resultBadges.insertAdjacentHTML('beforeend', `<span class="badge-pill badge-pure">✨ Pure Clear</span>`);
    } else if (won && !pure) {
      el.resultBadges.insertAdjacentHTML('beforeend', `<span class="badge-pill badge-assisted">📡 Scanner Used</span>`);
    }

    el.resultTitle.textContent = won ? 'CLEAR!' : 'GAME OVER';
    el.resultSubtitle.textContent = won
      ? `${MODES[state.mode].label}をクリアしました！`
      : '地雷を踏んでしまいました…もう一回挑戦！';

    el.resultRank.textContent = perf.rank;
    el.resultRank.className = `rank-emblem rank-${perf.rank}`;
    el.resEfficiency.textContent = won ? `${perf.efficiency}%` : '--';
    el.res3bvs.textContent = won ? `${perf.bbbvs}` : '--';

    el.resTime.textContent = Share.formatTime(state.elapsedSec);
    el.res3bv.textContent = `${state.bbbv} / ${state.clicks}`;
    el.resCombo.textContent = `${state.maxCombo}`;
    el.resBest.textContent = won ? (isNewBest ? '🎉 NEW BEST!' : '—') : '—';

    const shareText = Share.buildShareText({
      mode: state.mode,
      dateKey: state.dateKey,
      won,
      elapsedSec: state.elapsedSec,
      pure,
      rank: perf.rank,
      efficiency: perf.efficiency,
      bbbv: state.bbbv,
      bbbvs: perf.bbbvs,
      maxCombo: state.maxCombo,
      boardState: {
        rows: state.rows,
        cols: state.cols,
        mines: state.mines,
        revealed: state.revealed,
        flagged: state.flagged,
        boomIdx: state.boomIdx,
        scannedCells: state.scannedCells
      }
    });

    state.lastShareText = shareText;
    el.sharePreviewText.textContent = shareText;
    el.resultModal.hidden = false;
  }

  function openStatsModal() {
    const { stats } = Storage.load();
    el.statStreak.textContent = `${stats.dailyStreak}日`;
    el.statWins.textContent = String(stats.wins);
    el.statPure.textContent = String(stats.pureClears);
    el.statMaxCombo.textContent = String(stats.maxCombo);

    el.bestTimesList.innerHTML = '';
    const order = ['daily', 'beginner', 'intermediate', 'expert'];
    order.forEach((m) => {
      const t = stats.bestTimes[m];
      const timeStr = t === null ? '--:--' : Share.formatTime(t);
      el.bestTimesList.insertAdjacentHTML(
        'beforeend',
        `<div class="best-row"><span>${MODES[m].label}</span><strong class="mono">${timeStr}</strong></div>`
      );
    });

    el.statsModal.hidden = false;
  }

  // =========================================================================
  // プレビュー・イベントバインド
  // =========================================================================
  function clearPreviewClasses() {
    el.boardGrid.querySelectorAll('.chord-preview, .scanner-preview').forEach((node) => {
      node.classList.remove('chord-preview', 'scanner-preview');
    });
  }

  function bindEvents() {
    // モード切替
    el.modeTabs.forEach((btn) => {
      btn.addEventListener('click', () => startNewGame(btn.dataset.mode));
    });

    // No-Guess トグル
    el.toggleNoGuess.addEventListener('change', () => {
      state.noGuess = el.toggleNoGuess.checked;
      Storage.updateSetting('noGuess', state.noGuess);
      if (state.mode !== 'daily') {
        startNewGame(state.mode);
      }
    });

    // リセット
    el.btnRestart.addEventListener('click', () => startNewGame(state.mode));

    // 掘る / 旗 ツール切替
    [el.btnToolDig, el.btnToolFlag].forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tool = btn.dataset.tool;
        el.btnToolDig.classList.toggle('active', state.tool === 'dig');
        el.btnToolFlag.classList.toggle('active', state.tool === 'flag');
      });
    });

    // スキャナー
    el.btnScanner.addEventListener('click', armScanner);

    // テーマ・サウンド・モーダルボタン
    el.btnTheme.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      Storage.updateSetting('theme', next);
    });

    el.btnSound.addEventListener('click', () => {
      const next = !Sound.isEnabled();
      Sound.setEnabled(next);
      el.btnSound.textContent = next ? '🔊' : '🔇';
      Storage.updateSetting('sound', next);
    });

    el.btnStats.addEventListener('click', openStatsModal);
    el.btnHelp.addEventListener('click', () => { el.helpModal.hidden = false; });

    // モーダル閉じる
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeModal).hidden = true;
      });
    });

    [el.resultModal, el.statsModal, el.helpModal].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });

    el.btnPlayAgain.addEventListener('click', () => {
      el.resultModal.hidden = true;
      startNewGame(state.mode);
    });

    el.btnCopyShare.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(state.lastShareText);
        showToast('📋 結果をクリップボードにコピーしました！');
      } catch {
        // Clipboard API 非対応時のフォールバック
        const ta = document.createElement('textarea');
        ta.value = state.lastShareText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('📋 結果をコピーしました！');
      }
    });

    el.btnResetStats.addEventListener('click', () => {
      if (window.confirm('統計・ベストタイム・連続記録をすべて初期化しますか？')) {
        Storage.resetStats();
        updateDailyMetaUI();
        openStatsModal();
        showToast('記録を初期化しました');
      }
    });

    // 盤面イベント（デリゲーション）
    el.boardGrid.addEventListener('click', (e) => {
      if (longPressTriggered) {
        longPressTriggered = false;
        return;
      }
      const cell = e.target.closest('.cell');
      if (!cell) return;
      handlePrimaryAction(Number(cell.dataset.idx));
    });

    el.boardGrid.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const cell = e.target.closest('.cell');
      if (!cell) return;
      toggleFlag(Number(cell.dataset.idx));
    });

    // 中クリックでの Chording 対応
    el.boardGrid.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      const cell = e.target.closest('.cell');
      if (!cell) return;
      const idx = Number(cell.dataset.idx);
      if (state.revealed[idx] && state.adj[idx] > 0) {
        attemptChord(idx);
      }
    });

    // スキャナー・Chording プレビュー（ホバー / 押下）
    el.boardGrid.addEventListener('mouseover', (e) => {
      const cell = e.target.closest('.cell');
      clearPreviewClasses();
      if (!cell || !state.scannerArmed) return;
      const area = getArea3x3(Number(cell.dataset.idx));
      area.forEach((nIdx) => state.cellEls[nIdx].classList.add('scanner-preview'));
    });

    el.boardGrid.addEventListener('mouseleave', clearPreviewClasses);

    el.boardGrid.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || state.scannerArmed) return;
      const cell = e.target.closest('.cell');
      if (!cell) return;
      const idx = Number(cell.dataset.idx);
      if (state.revealed[idx] && state.adj[idx] > 0) {
        const nbs = getNeighbors(idx);
        nbs.forEach((nIdx) => {
          if (!state.revealed[nIdx] && !state.flagged[nIdx]) {
            state.cellEls[nIdx].classList.add('chord-preview');
          }
        });
      }
    });

    window.addEventListener('mouseup', clearPreviewClasses);

    // モバイル長押しで旗を立てる
    el.boardGrid.addEventListener('touchstart', (e) => {
      const cell = e.target.closest('.cell');
      if (!cell || state.scannerArmed) return;
      longPressTriggered = false;
      const idx = Number(cell.dataset.idx);
      longPressTimer = setTimeout(() => {
        longPressTriggered = true;
        toggleFlag(idx);
        if (navigator.vibrate) navigator.vibrate(20);
      }, LONG_PRESS_MS);
    }, { passive: true });

    el.boardGrid.addEventListener('touchmove', () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    }, { passive: true });

    el.boardGrid.addEventListener('touchend', () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    });

    // キーボードショートカット
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        el.resultModal.hidden = true;
        el.statsModal.hidden = true;
        el.helpModal.hidden = true;
        if (state.scannerArmed) disarmScanner();
        return;
      }
      if (!el.resultModal.hidden || !el.statsModal.hidden || !el.helpModal.hidden) return;
      if (e.key === 'r' || e.key === 'R') {
        startNewGame(state.mode);
      } else if (e.key === 's' || e.key === 'S') {
        armScanner();
      }
    });

    window.addEventListener('resize', updateCellSize);
  }

  // 起動
  init();
})();
