import { BLACK, BOARD_SIZE, inBoard } from './five_in_a_row.js';

export const CANVAS_SIZE = 1080;
const MAX_CSS_SIZE = 560;
const PADDING_RATIO = 0.06;

function computeLayout(size, dpr) {
    const padding = Math.round(size * PADDING_RATIO);
    const cell = Math.max(2, Math.floor((size - 2 * padding) / (BOARD_SIZE - 1)));
    const margin = Math.floor((size - cell * (BOARD_SIZE - 1)) / 2);
    return {
        size,
        cell,
        margin,
        lineWidth: Math.max(1, Math.round(dpr))
    };
}

function currentLayout(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cssSize = Math.min(rect.width || MAX_CSS_SIZE, MAX_CSS_SIZE);
    const size = Math.max(1, Math.round(cssSize * dpr));
    return computeLayout(size, dpr);
}

function stoneCenter(layout, x, y) {
    return {
        cx: layout.margin + x * layout.cell,
        cy: layout.margin + y * layout.cell
    };
}

function drawStone(ctx, layout, x, y, color) {
    const {cx, cy} = stoneCenter(layout, x, y);
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.42, 0, Math.PI * 2);
    if (color === BLACK) {
        ctx.fillStyle = "#000";
        ctx.fill();
    } else {
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.lineWidth = layout.lineWidth * 2;
        ctx.strokeStyle = "#000";
        ctx.stroke();
    }
}

function drawCenterDot(ctx, layout) {
    const center = (BOARD_SIZE - 1) / 2;
    const {cx, cy} = stoneCenter(layout, center, center);
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = "#000";
    ctx.fill();
}

function drawLastMoveMarker(ctx, layout, x, y, color) {
    const {cx, cy} = stoneCenter(layout, x, y);
    const side = layout.cell * 0.3;
    ctx.fillStyle = color === BLACK ? "#fff" : "#000";
    ctx.fillRect(cx - side / 2, cy - side / 2, side, side);
}

export function drawBoard(canvas, board, lastMove) {
    const layout = currentLayout(canvas);
    if (canvas.width !== layout.size) {
        canvas.width = layout.size;
    }
    if (canvas.height !== layout.size) {
        canvas.height = layout.size;
    }

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, layout.size, layout.size);
    // 固定白底，暗色主题下也能看清
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, layout.size, layout.size);

    // 奇数线宽偏移半像素，避免线条发虚
    ctx.strokeStyle = "#000";
    ctx.lineWidth = layout.lineWidth;
    ctx.beginPath();
    const offset = layout.lineWidth % 2 === 1 ? 0.5 : 0;
    const start = layout.margin + offset;
    const end = layout.margin + (BOARD_SIZE - 1) * layout.cell + offset;
    for (let i = 0; i < BOARD_SIZE; i++) {
        const pos = layout.margin + i * layout.cell + offset;
        ctx.moveTo(start, pos);
        ctx.lineTo(end, pos);
        ctx.moveTo(pos, start);
        ctx.lineTo(pos, end);
    }
    ctx.stroke();

    drawCenterDot(ctx, layout);

    for (let y = 0; y < BOARD_SIZE; y++) {
        for (let x = 0; x < BOARD_SIZE; x++) {
            const color = board[y * BOARD_SIZE + x];
            if (color !== 0) {
                drawStone(ctx, layout, x, y, color);
            }
        }
    }

    if (lastMove) {
        drawLastMoveMarker(ctx, layout, lastMove.x, lastMove.y, board[lastMove.y * BOARD_SIZE + lastMove.x]);
    }
}

export function pointToCell(clientX, clientY, canvas) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        return null;
    }
    const layout = currentLayout(canvas);
    const scale = layout.size / rect.width;
    const px = (clientX - rect.left) * scale;
    const py = (clientY - rect.top) * scale;
    const x = Math.round((px - layout.margin) / layout.cell);
    const y = Math.round((py - layout.margin) / layout.cell);
    if (!inBoard(x, y)) {
        return null;
    }
    const {cx, cy} = stoneCenter(layout, x, y);
    if (Math.hypot(px - cx, py - cy) > layout.cell / 2) {
        return null;
    }
    return {x, y};
}
