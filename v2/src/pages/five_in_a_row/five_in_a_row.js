export const BOARD_SIZE = 15;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = -1;

export function createBoard() {
    return new Int8Array(BOARD_SIZE * BOARD_SIZE);
}

export function toIndex(x, y) {
    return y * BOARD_SIZE + x;
}

export function inBoard(x, y) {
    return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

export function placeStone(board, x, y, color) {
    if (!inBoard(x, y)) {
        return false;
    }
    const index = toIndex(x, y);
    if (board[index] !== EMPTY) {
        return false;
    }
    board[index] = color;
    return true;
}

// 四个方向任一方向连成 5 个及以上即获胜
export function isWinningMove(board, x, y, color) {
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (const [dx, dy] of directions) {
        let total = 1;
        for (const step of [1, -1]) {
            let cx = x + dx * step;
            let cy = y + dy * step;
            while (inBoard(cx, cy) && board[toIndex(cx, cy)] === color) {
                total++;
                cx += dx * step;
                cy += dy * step;
            }
        }
        if (total >= 5) {
            return true;
        }
    }
    return false;
}

export function isBoardFull(board) {
    for (let i = 0; i < board.length; i++) {
        if (board[i] === EMPTY) {
            return false;
        }
    }
    return true;
}

export function unpackMove(index) {
    if (index < 0) {
        return null;
    }
    return {x: index % BOARD_SIZE, y: Math.floor(index / BOARD_SIZE)};
}
