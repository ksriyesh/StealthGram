// sandbox.js
console.log("[Sandbox] Initialized.");

// Signal readiness to main thread
window.parent.postMessage({ type: 'SANDBOX_READY' }, '*');

const workers = new Map();

window.addEventListener('message', async (event) => {
    const data = event.data;
    if (!data || !data.type) return;

    // 1. Create Worker
    if (data.type === 'CREATE_WORKER') {
        const { id, code, options, authData } = data.payload;
        console.log("[Sandbox] Creating worker:", id);

        try {
            const blob = new Blob([code], { type: 'text/javascript' });
            const blobUrl = URL.createObjectURL(blob);
            const worker = new Worker(blobUrl, options);

            // Hydrate Auth Data immediately
            if (authData) {
                worker.postMessage({ type: 'HYDRATE_DB', authData: authData });
            }

            worker.onmessage = (e) => {
                event.source.postMessage({
                    type: 'WORKER_MESSAGE',
                    id: id,
                    payload: e.data
                }, '*');
            };

            worker.onerror = (e) => {
                console.error("[Sandbox] Worker Runtime Error:", e.message);
                event.source.postMessage({
                    type: 'WORKER_ERROR',
                    id: id,
                    payload: { message: e.message, lineno: e.lineno, filename: e.filename }
                }, '*');
            };

            workers.set(id, worker);
            event.source.postMessage({ type: 'WORKER_CREATED', id: id }, '*');

        } catch (e) {
            console.error("[Sandbox] Worker Creation Failed:", e);
        }
    }

    // 2. Send Message to Worker
    if (data.type === 'POST_MESSAGE') {
        const { id, message, transfer } = data.payload;
        const worker = workers.get(id);
        if (worker) {
            worker.postMessage(message, transfer);
        }
    }

    // 3. Terminate
    if (data.type === 'TERMINATE') {
        const { id } = data.payload;
        const worker = workers.get(id);
        if (worker) {
            worker.terminate();
            workers.delete(id);
        }
    }
});
