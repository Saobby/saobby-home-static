var boardView = null;
var search = null;
var initPromise = null;

function post(message) {
    self.postMessage(message);
}

// 拿不到 content-length 时 total 为 0
function downloadWasm(url) {
    return fetch(url).then(function (response) {
        if (!response.ok) {
            throw new Error('下载 wasm 失败: HTTP ' + response.status);
        }
        var total = Number(response.headers.get('content-length')) || 0;
        if (!response.body || !response.body.getReader) {
            return response.arrayBuffer().then(function (buffer) {
                return new Uint8Array(buffer);
            });
        }
        var reader = response.body.getReader();
        var chunks = [];
        var loaded = 0;
        function pump() {
            return reader.read().then(function (result) {
                if (result.done) {
                    var bytes = new Uint8Array(loaded);
                    var offset = 0;
                    for (var i = 0; i < chunks.length; i++) {
                        bytes.set(chunks[i], offset);
                        offset += chunks[i].length;
                    }
                    return bytes;
                }
                chunks.push(result.value);
                loaded += result.value.length;
                post({ type: 'progress', loaded: loaded, total: total });
                return pump();
            });
        }
        return pump();
    });
}

// 依次尝试多个 wasm，实例化失败就换下一个
function tryLoad(urls, index) {
    if (index >= urls.length) {
        return Promise.reject(new Error('没有可用的 wasm'));
    }
    return downloadWasm(urls[index]).then(function (bytes) {
        return WebAssembly.instantiate(bytes, {});
    }).catch(function (error) {
        if (index + 1 < urls.length) {
            return tryLoad(urls, index + 1);
        }
        throw error;
    });
}

function init(urls) {
    if (!initPromise) {
        initPromise = tryLoad(urls, 0).then(function (result) {
            var exportsRef = result.instance.exports;
            boardView = new Int32Array(exportsRef.memory.buffer, exportsRef.get_board(), 225);
            search = exportsRef.search;
            post({ type: 'ready' });
        });
        initPromise.catch(function (error) {
            post({ type: 'error', message: String(error && error.message || error) });
        });
    }
    return initPromise;
}

self.onmessage = function (event) {
    var data = event.data;
    if (data.type === 'init') {
        init(data.wasmUrls);
        return;
    }
    if (data.type !== 'search') {
        return;
    }
    if (!search) {
        post({ type: 'error', id: data.id, message: 'AI 还没准备好' });
        return;
    }
    try {
        var board = data.board;
        for (var i = 0; i < board.length; i++) {
            boardView[i] = board[i];
        }
        var move = search(data.color);
        post({ type: 'result', id: data.id, move: move });
    } catch (error) {
        post({ type: 'error', id: data.id, message: String(error && error.message || error) });
    }
};
