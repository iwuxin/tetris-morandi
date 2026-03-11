(() => {
    "use strict";

    // ── 常量 ────────────────────────────────────────
    const COLS = 10;
    const ROWS = 20;
    const BLOCK = 30;                       // 每格像素
    const NEXT_BLOCK = 24;                  // 预览区格子大小

    // 莫兰迪 / 马卡龙柔和色系（每种方块固定一色）
    const COLORS = {
        I: "#7ec8c8",   // 薄荷绿
        O: "#f0d8a8",   // 鹅黄
        T: "#b8a9d4",   // 丁香紫
        S: "#a8d8b0",   // 柔绿
        Z: "#e8a8a8",   // 珊瑚粉
        J: "#a0b8d8",   // 雾霭蓝
        L: "#d8b8a0",   // 奶茶棕
    };

    // 7 种方块定义（每个旋转态用 4×4 矩阵表示）
    const SHAPES = {
        I: [
            [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
            [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
            [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]],
        ],
        O: [
            [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
        ],
        T: [
            [[0,1,0,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,0,0],[0,1,1,0],[0,1,0,0],[0,0,0,0]],
            [[0,0,0,0],[1,1,1,0],[0,1,0,0],[0,0,0,0]],
            [[0,1,0,0],[1,1,0,0],[0,1,0,0],[0,0,0,0]],
        ],
        S: [
            [[0,1,1,0],[1,1,0,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,0,0],[0,1,1,0],[0,0,1,0],[0,0,0,0]],
            [[0,0,0,0],[0,1,1,0],[1,1,0,0],[0,0,0,0]],
            [[1,0,0,0],[1,1,0,0],[0,1,0,0],[0,0,0,0]],
        ],
        Z: [
            [[1,1,0,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,0,1,0],[0,1,1,0],[0,1,0,0],[0,0,0,0]],
            [[0,0,0,0],[1,1,0,0],[0,1,1,0],[0,0,0,0]],
            [[0,1,0,0],[1,1,0,0],[1,0,0,0],[0,0,0,0]],
        ],
        J: [
            [[1,0,0,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,1,0],[0,1,0,0],[0,1,0,0],[0,0,0,0]],
            [[0,0,0,0],[1,1,1,0],[0,0,1,0],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[1,1,0,0],[0,0,0,0]],
        ],
        L: [
            [[0,0,1,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[0,1,1,0],[0,0,0,0]],
            [[0,0,0,0],[1,1,1,0],[1,0,0,0],[0,0,0,0]],
            [[1,1,0,0],[0,1,0,0],[0,1,0,0],[0,0,0,0]],
        ],
    };

    const PIECE_NAMES = Object.keys(SHAPES);

    // 关卡速度（毫秒 / 下落一格），越高关卡越快
    function getSpeed(level) {
        return Math.max(80, 500 - (level - 1) * 40);
    }

    // ── DOM 元素 ────────────────────────────────────
    const boardCanvas = document.getElementById("board");
    const boardCtx    = boardCanvas.getContext("2d");
    const nextCanvas  = document.getElementById("next");
    const nextCtx     = nextCanvas.getContext("2d");
    const scoreEl     = document.getElementById("score");
    const levelEl     = document.getElementById("level");
    const linesEl     = document.getElementById("lines");
    const overlay     = document.getElementById("overlay");
    const overlayTitle = document.getElementById("overlayTitle");
    const overlayText  = document.getElementById("overlayText");

    // ── 游戏状态 ────────────────────────────────────
    let board;          // 20×10 二维数组，0 = 空，否则存颜色字符串
    let current;        // { name, rotation, x, y }
    let nextPiece;
    let score, level, totalLines;
    let dropInterval, lastDrop;
    let gameState;      // "idle" | "playing" | "paused" | "over"
    let rafId;

    // ── 棋盘操作 ────────────────────────────────────
    function createBoard() {
        const b = [];
        for (let r = 0; r < ROWS; r++) {
            b.push(new Array(COLS).fill(0));
        }
        return b;
    }

    function getShape(name, rot) {
        return SHAPES[name][rot % 4];
    }

    function randomPiece() {
        const name = PIECE_NAMES[Math.floor(Math.random() * PIECE_NAMES.length)];
        return { name, rotation: 0, x: 3, y: 0 };
    }

    function collides(piece, brd) {
        const shape = getShape(piece.name, piece.rotation);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (!shape[r][c]) continue;
                const nx = piece.x + c;
                const ny = piece.y + r;
                if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
                if (ny >= 0 && brd[ny][nx]) return true;
            }
        }
        return false;
    }

    function merge(piece, brd) {
        const shape = getShape(piece.name, piece.rotation);
        const color = COLORS[piece.name];
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (!shape[r][c]) continue;
                const ny = piece.y + r;
                const nx = piece.x + c;
                if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) {
                    brd[ny][nx] = color;
                }
            }
        }
    }

    function clearLines(brd) {
        let cleared = 0;
        for (let r = ROWS - 1; r >= 0; r--) {
            if (brd[r].every(cell => cell !== 0)) {
                brd.splice(r, 1);
                brd.unshift(new Array(COLS).fill(0));
                cleared++;
                r++;    // 重新检查同一行
            }
        }
        return cleared;
    }

    // 计分：1行100, 2行300, 3行500, 4行800
    const LINE_SCORES = [0, 100, 300, 500, 800];

    // ── 绘制 ────────────────────────────────────────
    function drawBlock(ctx, x, y, color, size) {
        const gap = 1;
        const radius = 4;
        const bx = x * size + gap;
        const by = y * size + gap;
        const bw = size - gap * 2;
        const bh = size - gap * 2;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(bx + radius, by);
        ctx.arcTo(bx + bw, by, bx + bw, by + bh, radius);
        ctx.arcTo(bx + bw, by + bh, bx, by + bh, radius);
        ctx.arcTo(bx, by + bh, bx, by, radius);
        ctx.arcTo(bx, by, bx + bw, by, radius);
        ctx.closePath();
        ctx.fill();

        // 高光
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(bx + 2, by + 2, bw - 4, 3);
    }

    function drawBoard() {
        boardCtx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

        // 极淡网格线
        boardCtx.strokeStyle = "rgba(255,255,255,0.03)";
        boardCtx.lineWidth = 1;
        for (let c = 1; c < COLS; c++) {
            boardCtx.beginPath();
            boardCtx.moveTo(c * BLOCK + 0.5, 0);
            boardCtx.lineTo(c * BLOCK + 0.5, ROWS * BLOCK);
            boardCtx.stroke();
        }
        for (let r = 1; r < ROWS; r++) {
            boardCtx.beginPath();
            boardCtx.moveTo(0, r * BLOCK + 0.5);
            boardCtx.lineTo(COLS * BLOCK, r * BLOCK + 0.5);
            boardCtx.stroke();
        }

        // 已锁定方块
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (board[r][c]) {
                    drawBlock(boardCtx, c, r, board[r][c], BLOCK);
                }
            }
        }

        if (!current) return;

        // 幽灵（投影）
        const ghost = { ...current };
        while (!collides({ ...ghost, y: ghost.y + 1 }, board)) ghost.y++;
        const ghostShape = getShape(ghost.name, ghost.rotation);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (!ghostShape[r][c]) continue;
                const gx = ghost.x + c;
                const gy = ghost.y + r;
                if (gy >= 0) {
                    boardCtx.fillStyle = "rgba(255,255,255,0.06)";
                    boardCtx.fillRect(gx * BLOCK + 1, gy * BLOCK + 1, BLOCK - 2, BLOCK - 2);
                }
            }
        }

        // 当前方块
        const shape = getShape(current.name, current.rotation);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (!shape[r][c]) continue;
                const px = current.x + c;
                const py = current.y + r;
                if (py >= 0) {
                    drawBlock(boardCtx, px, py, COLORS[current.name], BLOCK);
                }
            }
        }
    }

    function drawNext() {
        nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
        if (!nextPiece) return;
        const shape = getShape(nextPiece.name, 0);

        // 算出实际占据的宽高用于居中
        let minC = 4, maxC = 0, minR = 4, maxR = 0;
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (shape[r][c]) {
                    if (c < minC) minC = c;
                    if (c > maxC) maxC = c;
                    if (r < minR) minR = r;
                    if (r > maxR) maxR = r;
                }
            }
        }
        const pw = maxC - minC + 1;
        const ph = maxR - minR + 1;
        const offX = (nextCanvas.width - pw * NEXT_BLOCK) / 2 - minC * NEXT_BLOCK;
        const offY = (nextCanvas.height - ph * NEXT_BLOCK) / 2 - minR * NEXT_BLOCK;

        nextCtx.save();
        nextCtx.translate(offX, offY);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                if (shape[r][c]) {
                    drawBlock(nextCtx, c, r, COLORS[nextPiece.name], NEXT_BLOCK);
                }
            }
        }
        nextCtx.restore();
    }

    function updateUI() {
        scoreEl.textContent = score;
        levelEl.textContent = level;
        linesEl.textContent = totalLines;
    }

    // ── 游戏逻辑 ────────────────────────────────────
    function spawnPiece() {
        current = nextPiece || randomPiece();
        current.x = 3;
        current.y = 0;
        nextPiece = randomPiece();
        drawNext();

        if (collides(current, board)) {
            // 游戏结束
            gameState = "over";
            showOverlay("GAME OVER", "得分：" + score + "　按任意键重新开始");
        }
    }

    function drop() {
        const moved = { ...current, y: current.y + 1 };
        if (!collides(moved, board)) {
            current.y++;
        } else {
            lockPiece();
        }
    }

    function lockPiece() {
        merge(current, board);
        const cleared = clearLines(board);
        if (cleared > 0) {
            totalLines += cleared;
            score += LINE_SCORES[cleared] * level;
            level = Math.floor(totalLines / 10) + 1;
            dropInterval = getSpeed(level);
            updateUI();
        }
        spawnPiece();
    }

    function hardDrop() {
        while (!collides({ ...current, y: current.y + 1 }, board)) {
            current.y++;
            score += 2;
        }
        updateUI();
        lockPiece();
    }

    function moveLeft() {
        const moved = { ...current, x: current.x - 1 };
        if (!collides(moved, board)) current.x--;
    }

    function moveRight() {
        const moved = { ...current, x: current.x + 1 };
        if (!collides(moved, board)) current.x++;
    }

    function rotate() {
        const newRot = (current.rotation + 1) % 4;
        const rotated = { ...current, rotation: newRot };
        // 基本旋转
        if (!collides(rotated, board)) {
            current.rotation = newRot;
            return;
        }
        // 墙踢（Wall Kick）：左右各尝试偏移 1~2 格
        for (const offset of [1, -1, 2, -2]) {
            const kicked = { ...rotated, x: rotated.x + offset };
            if (!collides(kicked, board)) {
                current.rotation = newRot;
                current.x += offset;
                return;
            }
        }
    }

    // ── 覆盖层 ──────────────────────────────────────
    function showOverlay(title, text) {
        overlayTitle.textContent = title;
        overlayText.textContent = text;
        overlay.classList.remove("hidden");
    }

    function hideOverlay() {
        overlay.classList.add("hidden");
    }

    // ── 主循环 ──────────────────────────────────────
    function loop(timestamp) {
        rafId = requestAnimationFrame(loop);

        if (gameState !== "playing") {
            drawBoard();
            return;
        }

        if (timestamp - lastDrop >= dropInterval) {
            drop();
            lastDrop = timestamp;
        }

        drawBoard();
    }

    // ── 初始化与重置 ────────────────────────────────
    function resetGame() {
        board = createBoard();
        score = 0;
        level = 1;
        totalLines = 0;
        dropInterval = getSpeed(1);
        lastDrop = performance.now();
        current = null;
        nextPiece = null;
        updateUI();
        spawnPiece();
        gameState = "playing";
        hideOverlay();
    }

    // ── 键盘事件 ────────────────────────────────────
    document.addEventListener("keydown", (e) => {
        // 空闲或结束状态：按任意键开始 / 重新开始
        if (gameState === "idle" || gameState === "over") {
            resetGame();
            return;
        }

        // 暂停切换
        if (e.code === "KeyP") {
            if (gameState === "playing") {
                gameState = "paused";
                showOverlay("PAUSED", "按 P 继续");
            } else if (gameState === "paused") {
                gameState = "playing";
                lastDrop = performance.now();
                hideOverlay();
            }
            return;
        }

        if (gameState === "paused") {
            return;
        }

        // 游戏中的控制
        switch (e.code) {
            case "ArrowLeft":
                moveLeft();
                break;
            case "ArrowRight":
                moveRight();
                break;
            case "ArrowDown":
                drop();
                score += 1;
                updateUI();
                lastDrop = performance.now();
                break;
            case "ArrowUp":
                rotate();
                break;
            case "Space":
                hardDrop();
                break;
        }
        e.preventDefault();
    });

    // ── 启动 ────────────────────────────────────────
    board = createBoard();
    gameState = "idle";
    showOverlay("TETRIS", "按任意键开始游戏");
    drawBoard();
    requestAnimationFrame(loop);
})();
