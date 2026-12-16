<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {IconRefresh, IconSwitchHorizontal} from '@tabler/icons-vue';
import {GomokuAI} from './ai.js';
import {
    BLACK,
    WHITE,
    EMPTY,
    BOARD_SIZE,
    createBoard,
    isBoardFull,
    isWinningMove,
    placeStone,
    toIndex,
    unpackMove
} from './five_in_a_row.js';
import {drawBoard, pointToCell} from './board.js';

const homePageUrl = import.meta.env.VITE_HOME_PAGE_URL;

// loading / choose / playing / finished / error
const state = ref('loading');
const progress = ref(null);      // null 时进度条为不确定态
const errorMsg = ref('');
const result = ref('');          // win / lose / draw
const thinking = ref(false);
const userColor = ref(BLACK);
const canvasRef = ref(null);
const moveCount = ref(0);
const elapsedSeconds = ref(0);

let board = createBoard();
let lastMove = null;
let ai = null;
let gameId = 0;                  // 丢弃上一局未完成的 AI 结果
let startTime = 0;
let timerId = null;

const statusText = computed(() => {
    if (state.value === 'finished') {
        if (result.value === 'win') {
            return '你赢了';
        }
        if (result.value === 'lose') {
            return '你输了';
        }
        return '平局';
    }
    if (state.value !== 'playing') {
        return '';
    }
    return thinking.value ? 'AI正在思考' : '请你落子';
});

const durationText = computed(() => {
    const minutes = Math.floor(elapsedSeconds.value / 60);
    const seconds = elapsedSeconds.value % 60;
    return (minutes < 10 ? '0' : '') + minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
});

function stopTimer() {
    if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
    }
}

function startTimer() {
    stopTimer();
    startTime = Date.now();
    elapsedSeconds.value = 0;
    timerId = setInterval(() => {
        elapsedSeconds.value = Math.floor((Date.now() - startTime) / 1000);
    }, 500);
}

function draw() {
    if (canvasRef.value && (state.value === 'playing' || state.value === 'finished')) {
        drawBoard(canvasRef.value, board, lastMove);
    }
}

function onResize() {
    draw();
}

function finish(outcome) {
    result.value = outcome;
    state.value = 'finished';
    thinking.value = false;
    stopTimer();
}

function applyMove(x, y, color) {
    placeStone(board, x, y, color);
    moveCount.value++;
    lastMove = {x, y};
    draw();
    if (isWinningMove(board, x, y, color)) {
        finish(color === userColor.value ? 'win' : 'lose');
        return true;
    }
    if (isBoardFull(board)) {
        finish('draw');
        return true;
    }
    return false;
}

async function aiMove() {
    if (state.value !== 'playing') {
        return;
    }
    const currentGame = gameId;
    thinking.value = true;
    const aiColor = -userColor.value;
    try {
        // AI 先手第一手固定下天元
        let moveIndex = moveCount.value === 0 ? toIndex(7, 7) : await ai.search(board, aiColor);
        if (currentGame !== gameId || state.value !== 'playing') {
            return;
        }
        const move = unpackMove(moveIndex);
        if (!move) {
            finish('draw');
            return;
        }
        applyMove(move.x, move.y, aiColor);
    } catch (e) {
        if (currentGame === gameId && state.value === 'playing') {
            errorMsg.value = e.message || String(e);
            state.value = 'error';
        }
    } finally {
        if (currentGame === gameId) {
            thinking.value = false;
        }
    }
}

function startGame() {
    gameId++;
    stopTimer();
    board = createBoard();
    moveCount.value = 0;
    elapsedSeconds.value = 0;
    lastMove = null;
    result.value = '';
    errorMsg.value = '';
    thinking.value = false;
    state.value = 'playing';
    startTimer();
    nextTick(() => {
        draw();
        if (userColor.value === WHITE) {
            aiMove();
        }
    });
}

function choose(isFirst) {
    userColor.value = isFirst ? BLACK : WHITE;
    startGame();
}

function backToChoose() {
    gameId++;
    stopTimer();
    thinking.value = false;
    state.value = 'choose';
}

function onCanvasClick(event) {
    if (state.value !== 'playing' || thinking.value) {
        return;
    }
    const cell = pointToCell(event.clientX, event.clientY, canvasRef.value);
    if (!cell) {
        return;
    }
    if (board[cell.y * BOARD_SIZE + cell.x] !== EMPTY) {
        return;
    }
    if (applyMove(cell.x, cell.y, userColor.value)) {
        return;
    }
    aiMove();
}

onMounted(async () => {
    window.addEventListener('resize', onResize);
    ai = new GomokuAI();
    try {
        await ai.load((ratio) => {
            progress.value = ratio;
        });
        state.value = 'choose';
    } catch (e) {
        errorMsg.value = e.message || String(e);
        state.value = 'error';
    }
});

onBeforeUnmount(() => {
    stopTimer();
    window.removeEventListener('resize', onResize);
    if (ai) {
        ai.destroy();
        ai = null;
    }
});
</script>

<template>
    <div class="wux-container">
        <ul class="wux-breadcrumb">
            <li class="wux-breadcrumb-item"><a :href="homePageUrl">主页</a></li>
            <li class="wux-breadcrumb-item">五子棋</li>
        </ul>
        <div class="wux-typo">
            <h2 class="mt gomoku-title">五子棋人机对战</h2>

            <div :hidden="state !== 'loading'">
                <p>正在下载资源<span v-if="progress !== null">:{{ Math.round(progress * 100) }}%</span></p>
                <progress class="wux-progress" max="1" :value="progress === null ? undefined : progress"></progress>
            </div>

            <div :hidden="state !== 'choose'" class="gomoku-choose">
                <hr>
                <p>请选择你的先后手:</p>
                <button type="button" class="wux-btn wux-btn-primary" @click="choose(true)"><span class="middle">我先手(执黑)</span></button>
                <button type="button" class="wux-btn wux-btn-primary" style="margin-left:8px;" @click="choose(false)"><span class="middle">我后手(执白)</span></button>
            </div>

            <div :hidden="state !== 'playing' && state !== 'finished'" class="gomoku-board-area">
                <canvas ref="canvasRef" class="gomoku-canvas" width="1080" height="1080" @click="onCanvasClick"></canvas>
                <div class="gomoku-panel">
                    <div class="gomoku-status">{{ statusText }}</div>
                    <div class="gomoku-info gray">我方: {{ userColor === BLACK ? '黑' : '白' }}</div>
                    <div class="gomoku-info gray">总步数: {{ moveCount }}</div>
                    <div class="gomoku-info gray">对局总时长: {{ durationText }}</div>
                    <button type="button" class="wux-btn wux-btn-outline" @click="startGame()"><IconRefresh width="16px" height="16px" class="middle"/><span class="middle">重新开始</span></button>
                    <button type="button" class="wux-btn wux-btn-outline" @click="backToChoose()"><IconSwitchHorizontal width="16px" height="16px" class="middle"/><span class="middle">重新选择先后手</span></button>
                </div>
            </div>

            <div :hidden="state !== 'error'">
                <h2>发生错误</h2>
                <span>错误信息:</span><span class="result">{{ errorMsg }}</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.gomoku-title {
    text-align: center;
}
.gomoku-choose {
    display: table;
    width: fit-content;
    margin-left: auto;
    margin-right: auto;
    text-align: left;
}
/* 棋盘居中，信息在右侧 */
.gomoku-board-area {
    display: grid;
    grid-template-columns: 1fr 560px 1fr;
    column-gap: 16px;
    row-gap: 12px;
    align-items: start;
}
.gomoku-canvas {
    grid-column: 2;
    display: block;
    width: 100%;
    max-width: 560px;
    height: auto;
    background-color: #fff;
    border-radius: 4px;
    cursor: crosshair;
    touch-action: manipulation;
}
.gomoku-panel {
    grid-column: 3;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
    padding-top: 4px;
}
.gomoku-status {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.3;
}
.gomoku-info {
    font-size: 16px;
}
.gomoku-panel .wux-btn {
    min-width: 176px;
}

/* 窄屏：信息移到棋盘下方 */
@media (max-width: 960px) {
    .gomoku-board-area {
        grid-template-columns: minmax(0, 560px);
        justify-content: center;
    }
    .gomoku-canvas,
    .gomoku-panel {
        grid-column: 1;
    }
}
</style>
