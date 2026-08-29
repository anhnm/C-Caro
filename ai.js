/* ==========================================================================
   AI cho Cờ Caro (Gomoku)
   - 3 mức: easy (dễ), normal (bình thường), hard (khó)
   - Dùng heuristic đánh giá theo "cửa sổ" (sliding window) + look-ahead 1 lượt
   - Luôn: bắt nước thắng của mình, chặn nước thắng của đối thủ (trừ khi easy bỏ lỡ)
   ========================================================================== */
const AI = (() => {
  const DIRS = [
    [0, 1],  // ngang
    [1, 0],  // dọc
    [1, 1],  // chéo \
    [1, -1], // chéo /
  ];

  const inBounds = (size, r, c) => r >= 0 && r < size && c >= 0 && c < size;

  // Đặt tạm quân player tại (r,c) -> có tạo được winLen quân liên tiếp không?
  function wouldWin(board, size, r, c, player, winLen) {
    for (const [dr, dc] of DIRS) {
      let count = 1;
      for (let s = 1; s < winLen; s++) {
        const nr = r + dr * s, nc = c + dc * s;
        if (inBounds(size, nr, nc) && board[nr][nc] === player) count++; else break;
      }
      for (let s = 1; s < winLen; s++) {
        const nr = r - dr * s, nc = c - dc * s;
        if (inBounds(size, nr, nc) && board[nr][nc] === player) count++; else break;
      }
      if (count >= winLen) return true;
    }
    return false;
  }

  // Điểm cho một "cửa sổ" winLen ô: chỉ có quân của player (không lẫn đối thủ)
  const WINDOW_POINTS = [0, 2, 24, 260, 2600, 26000, 260000];

  function windowScore(k, winLen) {
    if (k >= winLen) return 1e8;        // đã đủ để thắng
    return WINDOW_POINTS[k] || 0;
  }

  // Đánh giá toàn bàn cho player: quét mọi cửa sổ winLen ô theo 4 hướng
  function evaluateBoard(board, size, player, winLen) {
    const opp = player === 'X' ? 'O' : 'X';
    let total = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        for (const [dr, dc] of DIRS) {
          const endR = r + dr * (winLen - 1);
          const endC = c + dc * (winLen - 1);
          if (!inBounds(size, endR, endC)) continue;
          let mine = 0, blocked = false;
          for (let s = 0; s < winLen; s++) {
            const v = board[r + dr * s][c + dc * s];
            if (v === opp) { blocked = true; break; }
            if (v === player) mine++;
          }
          if (!blocked && mine > 0) total += windowScore(mine, winLen);
        }
      }
    }
    return total;
  }

  // Các ô trống nằm gần quân đã đánh (bán kính radius) -> ứng viên
  function candidateCells(board, size, radius) {
    const set = new Set();
    let hasStone = false;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c]) {
          hasStone = true;
          for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
              const nr = r + dr, nc = c + dc;
              if (inBounds(size, nr, nc) && !board[nr][nc]) set.add(nr * size + nc);
            }
          }
        }
      }
    }
    if (!hasStone) {
      const mid = Math.floor(size / 2);
      return [[mid, mid]];
    }
    return [...set].map(v => [Math.floor(v / size), v % size]);
  }

  // Điểm heuristic của 1 ô: giá trị tấn công (mình đánh) + phòng thủ (chặn đối thủ)
  function scoreCell(board, size, r, c, ai, human, winLen, defenseWeight) {
    board[r][c] = ai;
    const attack = evaluateBoard(board, size, ai, winLen);
    board[r][c] = human;
    const defense = evaluateBoard(board, size, human, winLen);
    board[r][c] = null;
    return attack + defense * defenseWeight;
  }

  function findImmediateWin(board, size, player, winLen, candidates) {
    for (const [r, c] of candidates) {
      if (wouldWin(board, size, r, c, player, winLen)) return [r, c];
    }
    return null;
  }

  /* -------- Chọn nước đi chính -------- */
  function chooseMove(board, size, winLen, ai, human, difficulty) {
    const radius = difficulty === 'hard' ? 2 : (difficulty === 'normal' ? 2 : 1);
    const candidates = candidateCells(board, size, radius);

    // 1) Nếu thắng được ngay -> đánh luôn (mọi cấp độ, trừ easy đôi khi bỏ lỡ)
    if (!(difficulty === 'easy' && Math.random() < 0.3)) {
      const win = findImmediateWin(board, size, ai, winLen, candidates);
      if (win) return win;
    }

    // 2) Chặn nước thắng của đối thủ
    const mustBlockChance = difficulty === 'easy' ? 0.5 : 1;
    if (Math.random() < mustBlockChance) {
      const block = findImmediateWin(board, size, human, winLen, candidates);
      if (block) return block;
    }

    // 3) EASY: phần lớn đi ngẫu nhiên quanh khu vực có quân
    if (difficulty === 'easy') {
      if (Math.random() < 0.6) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
    }

    // 4) Chấm điểm heuristic từng ô, chọn ô cao nhất
    const defenseWeight = difficulty === 'hard' ? 1.15 : 1.0;
    let scored = candidates.map(([r, c]) => ({
      r, c,
      score: scoreCell(board, size, r, c, ai, human, winLen, defenseWeight),
    }));
    scored.sort((a, b) => b.score - a.score);

    // NORMAL / EASY (phần còn lại): chọn greedy trong nhóm top (thêm chút ngẫu nhiên)
    if (difficulty !== 'hard') {
      const topN = difficulty === 'easy' ? 5 : 2;
      const pool = scored.slice(0, Math.min(topN, scored.length));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return [pick.r, pick.c];
    }

    // 5) HARD: look-ahead 1 lượt cho vài ứng viên tốt nhất
    const top = scored.slice(0, Math.min(6, scored.length));
    let best = top[0], bestVal = -Infinity;
    for (const cand of top) {
      board[cand.r][cand.c] = ai;
      // Nếu nước này tạo thế thắng ngay lượt sau, ưu tiên rất cao
      if (wouldWin(board, size, cand.r, cand.c, ai, winLen)) {
        board[cand.r][cand.c] = null;
        return [cand.r, cand.c];
      }
      // Đối thủ phản đòn tốt nhất -> giá trị bàn cờ nhìn từ AI
      const oppCands = candidateCells(board, size, 1);
      let oppBest = 0;
      const oppWin = findImmediateWin(board, size, human, winLen, oppCands);
      if (oppWin) {
        oppBest = 1e8; // để đối thủ thắng -> nước này rất tệ
      } else {
        for (const [or, oc] of oppCands) {
          board[or][oc] = human;
          const val = evaluateBoard(board, size, human, winLen);
          board[or][oc] = null;
          if (val > oppBest) oppBest = val;
        }
      }
      board[cand.r][cand.c] = null;
      const myVal = cand.score - oppBest * 1.2;
      if (myVal > bestVal) { bestVal = myVal; best = cand; }
    }
    return [best.r, best.c];
  }

  return { chooseMove };
})();
