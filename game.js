/* ==========================================================================
   Cờ Caro - Logic game & điều khiển giao diện
   ========================================================================== */
(() => {
  'use strict';

  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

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

  // Marks trang trí + chip
  $('#brand-marks').innerHTML = markSVG('X', false) + markSVG('O', false);
  chipX.querySelector('.mark-slot').innerHTML = markSVG('X', false);
  chipO.querySelector('.mark-slot').innerHTML = markSVG('O', false);

  // ----- Home: chọn tuỳ chọn -----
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
    });
  });

  $('#custom-size').addEventListener('input', e => { config.size = clampSize(e.target.value); });

  function clampSize(val) {
    let n = parseInt(val, 10);
    if (isNaN(n)) n = 15;
    return Math.max(5, Math.min(30, n));
  }

  // ----- Điều hướng -----
  $('#start-btn').addEventListener('click', startGame);
  $('#home-btn').addEventListener('click', goHome);
  $('#restart-btn').addEventListener('click', () => startGame());
  $('#undo-btn').addEventListener('click', undoMove);
  $('#play-again-btn').addEventListener('click', () => { closeModal(); startGame(); });
  $('#to-home-btn').addEventListener('click', () => { closeModal(); goHome(); });

  function showScreen(el) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    el.classList.add('active');
  }
  function goHome() { closeModal(); showScreen(homeScreen); }

  function startGame() {
    if (config.size === 'custom') config.size = clampSize($('#custom-size').value);
    state = newState(config.size);
    // Nhãn chip theo chế độ
    chipX.querySelector('.pchip-label').textContent = config.opponent === 'pve' ? 'Bạn' : 'Người 1';
    chipO.querySelector('.pchip-label').textContent = config.opponent === 'pve' ? 'Máy' : 'Người 2';
    renderBoard();
    updateTurn();
    closeModal();
    showScreen(gameScreen);
  }

  // ----- Vẽ bàn cờ -----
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

  // ----- Nước đi -----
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
  }

  function aiMove() {
    if (state.finished) { state.lockInput = false; return; }
    const [r, c] = AI.chooseMove(state.board, state.size, config.winLen, AI_PLAYER, HUMAN_PLAYER, config.difficulty);
    place(r, c);
    state.lockInput = false;
  }

  // ----- Kiểm tra thắng -----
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

  // ----- Kết thúc -----
  function endGame(result, line) {
    state.finished = true;
    state.lockInput = false;
    if (line) line.forEach(([r, c]) => cellEl(r, c).classList.add('win'));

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

  // ----- Đi lại -----
  function undoMove() {
    if (state.lockInput || !state.history.length) return;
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
    state.current = (config.opponent === 'pve') ? HUMAN_PLAYER
                    : (state.moves % 2 === 0 ? 'X' : 'O');
    if (state.history.length) {
      const [lr, lc] = state.history[state.history.length - 1];
      cellEl(lr, lc).classList.add('last');
    }
    updateTurn();
  }

  // ----- Chỉ báo lượt -----
  function updateTurn() {
    undoBtn.disabled = state.history.length === 0;
    chipX.classList.toggle('active', state.current === 'X');
    chipO.classList.toggle('active', state.current === 'O');
  }

  function openModal() { resultModal.classList.add('open'); }
  function closeModal() { resultModal.classList.remove('open'); }

  window.addEventListener('resize', () => {
    if (state && gameScreen.classList.contains('active')) applyCellSize(state.size);
  });
})();
