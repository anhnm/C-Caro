/* ==========================================================================
   Cờ Caro - Logic game & điều khiển giao diện
   ========================================================================== */
(() => {
  'use strict';

  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  // ----- Trạng thái -----
  const config = {
    opponent: 'pvp',     // 'pvp' | 'pve'
    difficulty: 'normal',// 'easy' | 'normal' | 'hard'
    winLen: 5,           // 4 | 5
    size: 15,
  };
  const AI_PLAYER = 'O';
  const HUMAN_PLAYER = 'X'; // người luôn đi trước (X)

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
  const turnText = $('#turn-text');
  const turnStone = $('#turn-indicator .stone');
  const undoBtn = $('#undo-btn');
  const resultModal = $('#result-modal');
  const resultTitle = $('#result-title');
  const resultText = $('#result-text');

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

  $('#custom-size').addEventListener('input', e => {
    config.size = clampSize(e.target.value);
  });

  function clampSize(val) {
    let n = parseInt(val, 10);
    if (isNaN(n)) n = 15;
    return Math.max(5, Math.min(30, n));
  }

  // ----- Điều hướng màn hình -----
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

  function goHome() {
    closeModal();
    showScreen(homeScreen);
  }

  function startGame() {
    if (config.size === 'custom') config.size = clampSize($('#custom-size').value);
    state = newState(config.size);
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

    // Kích thước ô co giãn theo bàn để vừa màn hình
    const maxBoardPx = Math.min(window.innerWidth - 52, 680);
    let cell = Math.floor(maxBoardPx / size);
    cell = Math.max(20, Math.min(40, cell));
    boardEl.style.setProperty('--cell-size', cell + 'px');
    document.documentElement.style.setProperty('--cell-size', cell + 'px');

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

  function cellEl(r, c) {
    return boardEl.children[r * state.size + c];
  }

  // ----- Xử lý nước đi -----
  function onCellClick(e) {
    const btn = e.target.closest('.cell');
    if (!btn || state.finished || state.lockInput) return;
    const r = +btn.dataset.r, c = +btn.dataset.c;
    if (state.board[r][c]) return;

    // Ở chế độ với máy, chỉ cho người (X) click
    if (config.opponent === 'pve' && state.current !== HUMAN_PLAYER) return;

    place(r, c);

    if (!state.finished && config.opponent === 'pve' && state.current === AI_PLAYER) {
      state.lockInput = true;
      setTimeout(aiMove, 180);
    }
  }

  function place(r, c) {
    const player = state.current;
    state.board[r][c] = player;
    state.moves++;
    state.history.push([r, c]);

    // Xoá dấu "nước cuối" cũ
    boardEl.querySelectorAll('.cell.last').forEach(el => el.classList.remove('last'));

    const el = cellEl(r, c);
    el.textContent = player;
    el.classList.add('filled', player.toLowerCase(), 'last');

    const line = getWinningLine(r, c, player);
    if (line) return endGame(player, line);
    if (state.moves === state.size * state.size) return endGame('draw', null);

    state.current = player === 'X' ? 'O' : 'X';
    updateTurn();
  }

  function aiMove() {
    if (state.finished) { state.lockInput = false; return; }
    const [r, c] = AI.chooseMove(
      state.board, state.size, config.winLen, AI_PLAYER, HUMAN_PLAYER, config.difficulty
    );
    place(r, c);
    state.lockInput = false;
  }

  // ----- Kiểm tra thắng: trả về danh sách ô tạo thành hàng thắng -----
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

  // ----- Kết thúc ván -----
  function endGame(result, line) {
    state.finished = true;
    state.lockInput = false;
    if (line) line.forEach(([r, c]) => cellEl(r, c).classList.add('win'));

    setTimeout(() => {
      if (result === 'draw') {
        resultTitle.textContent = 'Hòa!';
        resultText.textContent = 'Bàn cờ đã đầy, không ai thắng.';
      } else {
        let who;
        if (config.opponent === 'pve') {
          who = result === HUMAN_PLAYER ? 'Bạn thắng! 🎉' : 'Máy thắng!';
        } else {
          who = `Người chơi ${result} thắng! 🎉`;
        }
        resultTitle.textContent = who;
        resultText.textContent = `${config.winLen} quân liên tiếp.`;
      }
      openModal();
    }, line ? 450 : 100);
  }

  // ----- Đi lại (Undo) -----
  function undoMove() {
    if (state.lockInput || !state.history.length) return;
    // PvE: undo cả nước máy lẫn nước người (2 nước) để về lượt của người
    const steps = (config.opponent === 'pve' && state.history.length >= 2) ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      const last = state.history.pop();
      if (!last) break;
      const [r, c] = last;
      state.board[r][c] = null;
      state.moves--;
      const el = cellEl(r, c);
      el.textContent = '';
      el.className = 'cell';
    }
    state.finished = false;
    state.current = (config.opponent === 'pve') ? HUMAN_PLAYER
                    : (state.moves % 2 === 0 ? 'X' : 'O');
    // Đánh dấu lại nước cuối
    if (state.history.length) {
      const [lr, lc] = state.history[state.history.length - 1];
      cellEl(lr, lc).classList.add('last');
    }
    updateTurn();
  }

  // ----- Cập nhật chỉ báo lượt -----
  function updateTurn() {
    undoBtn.disabled = state.history.length === 0;
    turnStone.className = 'stone ' + (state.current === 'X' ? 'stone-x' : 'stone-o');
    if (config.opponent === 'pve') {
      turnText.textContent = state.current === HUMAN_PLAYER ? 'Lượt của bạn (X)' : 'Máy đang nghĩ… (O)';
    } else {
      turnText.textContent = `Lượt: ${state.current}`;
    }
  }

  // ----- Modal -----
  function openModal() { resultModal.classList.add('open'); }
  function closeModal() { resultModal.classList.remove('open'); }

  // Vẽ lại kích thước ô khi xoay/resize màn hình
  window.addEventListener('resize', () => {
    if (state && gameScreen.classList.contains('active')) {
      const size = state.size;
      const maxBoardPx = Math.min(window.innerWidth - 52, 680);
      let cell = Math.max(20, Math.min(40, Math.floor(maxBoardPx / size)));
      boardEl.style.gridTemplateColumns = `repeat(${size}, var(--cell-size))`;
      boardEl.style.setProperty('--cell-size', cell + 'px');
    }
  });
})();
