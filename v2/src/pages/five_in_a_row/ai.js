import AiWorker from './ai_worker.js?worker';
import modernWasmUrl from './wasm/ai_modern.wasm?url';
import legacyWasmUrl from './wasm/ai_legacy.wasm?url';

// 能力探测模块（含 memory.copy 与 i32.extend8_s）
const FEATURE_PROBE = 'AGFzbQEAAAABDAJgA39/fwBgAX8BfwMDAgABBQMBAAIGCAF/AUGAiAQLByMDBm1lbW9yeQIACnByb2JlX2NvcHkAAAlwcm9iZV9leHQAAQoUAgwAIAAgASAC/AoAAAsFACAAwAs=';

function decodeBase64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// 支持新指令用 modern 版（快约 11%），否则用 legacy 版
function pickWasmUrl() {
    try {
        if (typeof WebAssembly === 'object' && WebAssembly.validate(decodeBase64(FEATURE_PROBE))) {
            return modernWasmUrl;
        }
    } catch (e) {
    }
    return legacyWasmUrl;
}

export class GomokuAI {
    constructor() {
        this.worker = null;
        this.ready = false;
        this.requestId = 0;
        this.pending = new Map();
        this.loadPromise = null;
        this.progressHandler = null;
        this.resolveLoad = null;
        this.rejectLoad = null;
    }

    // onProgress(ratio)：0~1，拿不到文件大小时为 null
    load(onProgress) {
        if (this.loadPromise) {
            return this.loadPromise;
        }
        this.progressHandler = onProgress;
        this.worker = new AiWorker();
        this.worker.onmessage = (event) => this.handleMessage(event.data);
        this.worker.onerror = (event) => {
            this.fail(event.message || "AI worker 出错");
        };
        const wasmUrls = [pickWasmUrl()];
        if (wasmUrls[0] !== legacyWasmUrl) {
            wasmUrls.push(legacyWasmUrl);
        }
        this.loadPromise = new Promise((resolve, reject) => {
            this.resolveLoad = resolve;
            this.rejectLoad = reject;
            this.worker.postMessage({type: "init", wasmUrls});
        });
        this.loadPromise.catch(() => {
            this.loadPromise = null;
        });
        return this.loadPromise;
    }

    // 返回 Promise<落子序号 y * 15 + x>，-1 表示棋盘已满。
    search(board, color) {
        if (!this.ready) {
            return Promise.reject(new Error("AI 还没准备好"));
        }
        const id = ++this.requestId;
        return new Promise((resolve, reject) => {
            this.pending.set(id, {resolve, reject});
            this.worker.postMessage({type: "search", id, board, color});
        });
    }

    handleMessage(message) {
        if (message.type === "progress") {
            const ratio = message.total > 0 ? message.loaded / message.total : null;
            if (this.progressHandler) {
                this.progressHandler(ratio);
            }
        } else if (message.type === "ready") {
            this.ready = true;
            if (this.resolveLoad) {
                this.resolveLoad();
            }
        } else if (message.type === "result") {
            const request = this.pending.get(message.id);
            if (request) {
                this.pending.delete(message.id);
                request.resolve(message.move);
            }
        } else if (message.type === "error") {
            if (message.id) {
                const request = this.pending.get(message.id);
                if (request) {
                    this.pending.delete(message.id);
                    request.reject(new Error(message.message));
                }
            } else {
                this.fail(message.message);
            }
        }
    }

    fail(message) {
        const error = new Error(message);
        if (this.rejectLoad) {
            this.rejectLoad(error);
        }
        for (const request of this.pending.values()) {
            request.reject(error);
        }
        this.pending.clear();
    }

    destroy() {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
        this.fail("AI 已停止");
        this.ready = false;
    }
}
