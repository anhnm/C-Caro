/* ==========================================================================
   Cờ Caro - Logic game & điều khiển giao diện
   ========================================================================== */
(() => {
  'use strict';

  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const STORAGE_KEY = 'caro-save-v1';
  const UNDO_LIMIT = { easy: 2, normal: 4, hard: 6 }; // số lần đi lại khi đấu máy
  const DIFF_LABEL = { easy: 'Dễ', normal: 'Bình thường', hard: 'Khó' };

  // ----- Quân X / O vẽ bằng SVG -----
  function markSVG(type, animated) {
    const anim = animated ? ' mark--anim' : '';
    if (type === 'X') {
      return `<svg class="mark mark-x${anim}" viewBox="0 0 100 100" aria-hidden="true">`
           + `<path pathLength="1" d="M30 30 L70 70"/><path pathLength="1" d="M70 30 L30 70"/></svg>`;
    }
    return `<svg class="mark mark-o${anim}" viewBox="0 0 100 100" aria-hidden="true">`
         + `<circle pathLength="1" cx="50" cy="50" r="26"/></svg>`;
  }

  // ----- Trạng thái -----
  const config = { opponent: 'pvp', difficulty: 'normal', winLen: 5, size: 15 };
  const AI_PLAYER = 'O';
  const HUMAN_PLAYER = 'X';
  let state = null;

  function newState(size) {
    return {
      size,
      board: Array.from({ length: size }, () => Array(size).fill(null)),
      current: 'X',
      history: [],
      finished: false,
      moves: 0,
      result: null,
      winLine: null,
      undosLeft: -1, // -1 = không giới hạn (chế độ 2 người)
      lockInput: false,
    };
  }

  // ----- DOM -----
  const $ = sel => document.querySelector(sel);
  const homeScreen = $('#home');
  const gameScreen = $('#game');
  const boardEl = $('#board');
  const chipX = $('#chip-x');
  const chipO = $('#chip-o');
  const undoBtn = $('#undo-btn');
  const resultModal = $('#result-modal');
  const resultTitle = $('#result-title');
  const resultText = $('#result-text');
  const resultMark = $('#result-mark');
  const modeInfo = $('#mode-info');
  const showResultBtn = $('#show-result-btn');

  $('#brand-marks').innerHTML = markSVG('X', false) + markSVG('O', false);
  chipX.querySelector('.mark-slot').innerHTML = markSVG('X', false);
  chipO.querySelector('.mark-slot').innerHTML = markSVG('O', false);

  /* ===================== LƯU / KHÔI PHỤC VÁN ===================== */
  function snapshot(screen) {
    return {
      v: 1,
      screen,
      config: { ...config },
      s: state ? {
        size: state.size,
        board: state.board,
        current: state.current,
        history: state.history,
        finished: state.finished,
        moves: state.moves,
        result: state.result,
        winLine: state.winLine,
        undosLeft: state.undosLeft,
      } : null,
    };
  }
  function saveState(screen) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot(screen))); } catch (e) { /* bỏ qua */ }
  }
  function clearSaved() { try { localStorage.removeItem(STORAGE_KEY); } catch (e) {} }

  function restore() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { data = null; }
    if (!data || data.v !== 1) return false;

    if (data.config) Object.assign(config, data.config);
    syncHomeButtons();

    if (data.screen === 'game' && data.s && Array.isArray(data.s.board)) {
      state = {
        size: data.s.size,
        board: data.s.board,
        current: data.s.current || 'X',
        history: data.s.history || [],
        finished: !!data.s.finished,
        moves: data.s.moves || 0,
        result: data.s.result || null,
        winLine: data.s.winLine || null,
        undosLeft: (typeof data.s.undosLeft === 'number')
          ? data.s.undosLeft
          : (config.opponent === 'pve' ? UNDO_LIMIT[config.difficulty] : -1),
        lockInput: false,
      };
      setChipLabels();
      updateModeInfo();
      renderBoard();
      // Vẽ lại các quân đã đánh
      for (let r = 0; r < state.size; r++) {
        for (let c = 0; c < state.size; c++) {
          if (state.board[r][c]) {
            const el = cellEl(r, c);
            el.innerHTML = markSVG(state.board[r][c], false);
            el.classList.add('filled');
          }
        }
      }
      if (state.history.length) {
        const [lr, lc] = state.history[state.history.length - 1];
        cellEl(lr, lc).classList.add('last');
      }
      if (state.finished && state.winLine) {
        state.winLine.forEach(([r, c]) => cellEl(r, c).classList.add('win'));
      }
      updateTurn();
      showScreen(gameScreen);
      // Ván đã kết thúc -> hiện nút mở lại kết quả (không tự bật popup)
      if (state.finished) showResultBtn.hidden = false;
      // Nếu refresh đúng lúc tới lượt máy -> để máy đi tiếp
      if (!state.finished && config.opponent === 'pve' && state.current === AI_PLAYER) {
        state.lockInput = true;
        setTimeout(aiMove, 300);
      }
      return true;
    }
    return false;
  }

  function syncHomeButtons() {
    document.querySelectorAll('.options').forEach(group => {
      const g = group.dataset.group;
      let val;
      if (g === 'opponent') val = config.opponent;
      else if (g === 'difficulty') val = config.difficulty;
      else if (g === 'win') val = String(config.winLen);
      else if (g === 'size') val = [10, 15, 19].includes(config.size) ? String(config.size) : 'custom';
      group.querySelectorAll('.opt').forEach(b => b.classList.toggle('active', b.dataset.value === val));
    });
    $('#difficulty-field').hidden = config.opponent !== 'pve';
    const isCustom = ![10, 15, 19].includes(config.size);
    $('#custom-size-wrap').hidden = !isCustom;
    if (isCustom) $('#custom-size').value = config.size;
  }

  function setChipLabels() {
    chipX.querySelector('.pchip-label').textContent = config.opponent === 'pve' ? 'Bạn' : 'Người 1';
    chipO.querySelector('.pchip-label').textContent = config.opponent === 'pve' ? 'Máy' : 'Người 2';
  }

  function updateModeInfo() {
    let html = `<span class="mode-badge">${config.opponent === 'pve' ? 'Đấu máy' : '2 người'}</span>`;
    html += `<span class="mode-badge">${config.winLen} nước ăn</span>`;
    if (config.opponent === 'pve') {
      html += `<span class="mode-badge diff-${config.difficulty}">${DIFF_LABEL[config.difficulty]}</span>`;
    }
    modeInfo.innerHTML = html;
  }

  /* ===================== HOME: chọn tuỳ chọn ===================== */
  document.querySelectorAll('.options').forEach(group => {
    group.addEventListener('click', e => {
      const btn = e.target.closest('.opt');
      if (!btn) return;
      group.querySelectorAll('.opt').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const g = group.dataset.group;
      const v = btn.dataset.value;
      if (g === 'opponent') {
        config.opponent = v;
        $('#difficulty-field').hidden = v !== 'pve';
      } else if (g === 'difficulty') {
        config.difficulty = v;
      } else if (g === 'win') {
        config.winLen = parseInt(v, 10);
      } else if (g === 'size') {
        $('#custom-size-wrap').hidden = v !== 'custom';
        if (v !== 'custom') config.size = parseInt(v, 10);
        else config.size = clampSize($('#custom-size').value);
      }
      saveState('home'); // nhớ cấu hình đã chọn
    });
  });

  $('#custom-size').addEventListener('input', e => {
    config.size = clampSize(e.target.value);
    saveState('home');
  });

  function clampSize(val) {
    let n = parseInt(val, 10);
    if (isNaN(n)) n = 15;
    return Math.max(5, Math.min(30, n));
  }

  /* ===================== Điều hướng ===================== */
  $('#start-btn').addEventListener('click', startGame);
  $('#home-btn').addEventListener('click', goHome);
  $('#restart-btn').addEventListener('click', () => startGame());
  $('#undo-btn').addEventListener('click', undoMove);
  $('#play-again-btn').addEventListener('click', () => { closeModal(); startGame(); });
  $('#to-home-btn').addEventListener('click', () => { closeModal(); goHome(); });
  $('#review-btn').addEventListener('click', () => closeModal());   // tắt popup để xem lại bàn cờ
  showResultBtn.addEventListener('click', () => openModal());       // mở lại popup kết quả

  function showScreen(el) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    el.classList.add('active');
  }
  function goHome() {
    closeModal();
    showResultBtn.hidden = true;
    showScreen(homeScreen);
    saveState('home');
  }

  function startGame() {
    if (config.size === 'custom') config.size = clampSize($('#custom-size').value);
    state = newState(config.size);
    state.undosLeft = config.opponent === 'pve' ? UNDO_LIMIT[config.difficulty] : -1;
    setChipLabels();
    updateModeInfo();
    renderBoard();
    updateTurn();
    closeModal();
    showResultBtn.hidden = true;
    showScreen(gameScreen);
    saveState('game');
  }

  /* ===================== Vẽ bàn cờ ===================== */
  function renderBoard() {
    const size = state.size;
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateColumns = `repeat(${size}, var(--cell-size))`;
    applyCellSize(size);
    const frag = document.createDocumentFragment();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const b = document.createElement('button');
        b.className = 'cell';
        b.dataset.r = r;
        b.dataset.c = c;
        frag.appendChild(b);
      }
    }
    boardEl.appendChild(frag);
    boardEl.onclick = onCellClick;
  }

  function applyCellSize(size) {
    const maxBoardPx = Math.min(window.innerWidth - 60, 660);
    let cell = Math.floor(maxBoardPx / size);
    cell = Math.max(22, Math.min(42, cell));
    document.documentElement.style.setProperty('--cell-size', cell + 'px');
  }

  function cellEl(r, c) { return boardEl.children[r * state.size + c]; }

  /* ===================== Nước đi ===================== */
  function onCellClick(e) {
    const btn = e.target.closest('.cell');
    if (!btn || state.finished || state.lockInput) return;
    const r = +btn.dataset.r, c = +btn.dataset.c;
    if (state.board[r][c]) return;
    if (config.opponent === 'pve' && state.current !== HUMAN_PLAYER) return;
    place(r, c);
    if (!state.finished && config.opponent === 'pve' && state.current === AI_PLAYER) {
      state.lockInput = true;
      setTimeout(aiMove, 220);
    }
  }

  function place(r, c) {
    const player = state.current;
    state.board[r][c] = player;
    state.moves++;
    state.history.push([r, c]);
    boardEl.querySelectorAll('.cell.last').forEach(el => el.classList.remove('last'));
    const el = cellEl(r, c);
    el.innerHTML = markSVG(player, true);
    el.classList.add('filled', 'last');

    const line = getWinningLine(r, c, player);
    if (line) return endGame(player, line);
    if (state.moves === state.size * state.size) return endGame('draw', null);
    state.current = player === 'X' ? 'O' : 'X';
    updateTurn();
    saveState('game');
  }

  function aiMove() {
    if (state.finished) { state.lockInput = false; return; }
    const [r, c] = AI.chooseMove(state.board, state.size, config.winLen, AI_PLAYER, HUMAN_PLAYER, config.difficulty);
    place(r, c);
    state.lockInput = false;
  }

  /* ===================== Kiểm tra thắng ===================== */
  function getWinningLine(r, c, player) {
    const size = state.size, need = config.winLen, board = state.board;
    for (const [dr, dc] of DIRS) {
      const cells = [[r, c]];
      for (let s = 1; s < need; s++) {
        const nr = r + dr * s, nc = c + dc * s;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === player) cells.push([nr, nc]);
        else break;
      }
      for (let s = 1; s < need; s++) {
        const nr = r - dr * s, nc = c - dc * s;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === player) cells.unshift([nr, nc]);
        else break;
      }
      if (cells.length >= need) return cells;
    }
    return null;
  }

  /* ===================== Kết thúc ===================== */
  function endGame(result, line) {
    state.finished = true;
    state.lockInput = false;
    state.result = result;
    state.winLine = line;
    if (line) line.forEach(([r, c]) => cellEl(r, c).classList.add('win'));
    saveState('game');

    setTimeout(() => {
      if (result === 'draw') {
        resultMark.innerHTML = markSVG('X', false) + markSVG('O', false);
        resultMark.style.display = 'flex';
        resultMark.style.justifyContent = 'center';
        resultMark.style.gap = '6px';
        resultTitle.textContent = 'Hòa!';
        resultText.textContent = 'Bàn cờ đã đầy, không ai thắng.';
      } else {
        resultMark.style.display = 'block';
        resultMark.innerHTML = markSVG(result, false);
        let who;
        if (config.opponent === 'pve') {
          who = result === HUMAN_PLAYER ? 'Bạn thắng!' : 'Máy thắng!';
        } else {
          who = `${result === 'X' ? 'Người 1' : 'Người 2'} thắng!`;
        }
        resultTitle.textContent = who;
        resultText.textContent = `${config.winLen} quân liên tiếp.`;
      }
      openModal();
    }, line ? 500 : 100);
  }

  /* ===================== Đi lại ===================== */
  function undoMove() {
    if (state.lockInput || !state.history.length) return;
    // Hết lượt đi lại (chỉ áp dụng khi đấu máy)
    if (config.opponent === 'pve' && state.undosLeft === 0) return;
    const steps = (config.opponent === 'pve' && state.history.length >= 2) ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      const last = state.history.pop();
      if (!last) break;
      const [r, c] = last;
      state.board[r][c] = null;
      state.moves--;
      const el = cellEl(r, c);
      el.innerHTML = '';
      el.className = 'cell';
    }
    state.finished = false;
    state.result = null;
    state.winLine = null;
    if (config.opponent === 'pve' && state.undosLeft > 0) state.undosLeft--;
    state.current = (config.opponent === 'pve') ? HUMAN_PLAYER
                    : (state.moves % 2 === 0 ? 'X' : 'O');
    if (state.history.length) {
      const [lr, lc] = state.history[state.history.length - 1];
      cellEl(lr, lc).classList.add('last');
    }
    updateTurn();
    saveState('game');
  }

  /* ===================== Chỉ báo lượt ===================== */
  function updateTurn() {
    const pve = config.opponent === 'pve';
    const noUndo = state.history.length === 0 || (pve && state.undosLeft === 0);
    undoBtn.disabled = noUndo;
    undoBtn.textContent = pve ? `↶ Đi lại (${Math.max(0, state.undosLeft)})` : '↶ Đi lại';
    chipX.classList.toggle('active', state.current === 'X');
    chipO.classList.toggle('active', state.current === 'O');
  }

  function openModal() {
    resultModal.classList.add('open');
    showResultBtn.hidden = true;
  }
  function closeModal() {
    resultModal.classList.remove('open');
    // Nếu ván đã xong -> để lại nút mở lại kết quả để xem tiếp
    if (state && state.finished) showResultBtn.hidden = false;
  }

  window.addEventListener('resize', () => {
    if (state && gameScreen.classList.contains('active')) applyCellSize(state.size);
  });

  /* ===================== Khởi động: khôi phục ván cũ ===================== */
  restore();
})();
