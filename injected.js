(function() {
    console.log("[StealthGram] 🚀 Injected Script Loaded");

    if (!window.__STEALTH_WORKER_REF__) {
        window.__STEALTH_WORKER_REF__ = null;
    }

    const OriginalWorker = window.Worker;

    function getSandbox() {
        const frame = document.getElementById('stealthgram-sandbox');
        return frame ? frame.contentWindow : null;
    }

    // --- UNIVERSAL IDB EXPORTER ---
    async function exportAllIndexedDBs() {
        if (!indexedDB.databases) return fallbackExport();

        try {
            const dbs = await indexedDB.databases();
            const exportData = {};
            for (const dbInfo of dbs) {
                if (!dbInfo.name) continue;
                const data = await exportSingleDB(dbInfo.name, dbInfo.version);
                if (data) exportData[dbInfo.name] = { version: dbInfo.version, stores: data };
            }
            return exportData;
        } catch (e) {
            return fallbackExport();
        }
    }

    async function fallbackExport() {
        const names = ['tt-web', 'tt-data', 'tweb-common', 'tweb-account-1', 'tweb-account-2', 'tweb-account-3'];
        const exportData = {};
        for (const name of names) {
            const data = await exportSingleDB(name);
            if (data) exportData[name] = { version: 1, stores: data };
        }
        return exportData;
    }

    async function exportSingleDB(name, version) {
        return new Promise((resolve) => {
            const req = indexedDB.open(name, version);
            req.onerror = () => resolve(null);
            req.onblocked = () => resolve(null);
            req.onsuccess = async (e) => {
                const db = e.target.result;
                const storeNames = Array.from(db.objectStoreNames);
                if (storeNames.length === 0) {
                    db.close();
                    resolve(null);
                    return;
                }
                try {
                    const tx = db.transaction(storeNames, 'readonly');
                    const dbData = {};
                    const storePromises = [];
                    storeNames.forEach(storeName => {
                        const promise = new Promise((storeResolve) => {
                            const store = tx.objectStore(storeName);
                            const keyReq = store.getAllKeys();
                            const valReq = store.getAll();
                            let keys = null, values = null;
                            const checkDone = () => {
                                if (keys && values) {
                                    const storeData = [];
                                    keys.forEach((k, i) => storeData.push({ key: k, value: values[i] }));
                                    dbData[storeName] = storeData;
                                    storeResolve();
                                }
                            };
                            keyReq.onsuccess = () => { keys = keyReq.result; checkDone(); };
                            valReq.onsuccess = () => { values = valReq.result; checkDone(); };
                            keyReq.onerror = () => { keys = []; checkDone(); };
                            valReq.onerror = () => { values = []; checkDone(); };
                        });
                        storePromises.push(promise);
                    });
                    await Promise.all(storePromises);
                    db.close();
                    resolve(dbData);
                } catch (err) {
                    db.close();
                    resolve(null);
                }
            };
        });
    }

    class ProxyWorker {
        constructor(url, options) {
            this.id = Math.random().toString(36).substr(2, 9);
            this.onmessage = null;
            this.onerror = null;
            this._listeners = {};
            
            this.isReady = false;
            this.msgQueue = [];

        const stringUrl = String(url);
            
            // Intercept main Telegram Worker
            if (stringUrl.includes('worker') || stringUrl.includes('2026') || stringUrl.includes('blob:')) {
                this.isProxy = true;
                this.initProxy(stringUrl, options);
                // Store reference to this proxy worker globally
                window.__STEALTH_WORKER_REF__ = this;
            } else {
                this.realWorker = new OriginalWorker(url, options);
                this.isProxy = false;
                this.isReady = true;
                
                this.realWorker.onmessage = (e) => {
                    if (this.onmessage) this.onmessage(e);
                    this.dispatchEvent(new MessageEvent('message', { data: e.data }));
                };
                this.realWorker.onerror = (e) => {
                    if (this.onerror) this.onerror(e);
                    this.dispatchEvent(new ErrorEvent('error', e));
                };
            }
        }

        async initProxy(url, options) {
            try {
                const authData = await exportAllIndexedDBs();
                const urlObj = new URL(url, window.location.href);
                const baseUrl = urlObj.href.substring(0, urlObj.href.lastIndexOf('/') + 1);
                
                const response = await fetch(url);
                let code = await response.text();

                // --- TTL Patch: Proximity Variable Capture ---
                const constructorRegex = /new \w+\.InputMediaUploadedPhoto\(\s*\{[\s\S]*?spoiler\s*:\s*\w+\s*\}/;
                const constructorMatch = constructorRegex.exec(code);
                
                if (constructorMatch) {
                    const constructorIndex = constructorMatch.index;
                    
                    // Find closest ttlSeconds variable
                    const ttlVarRegex = /ttlSeconds:\s*(\w+)\s*[,}]/g; 
                    let match;
                    let bestVarName = null;
                    let minDistance = Infinity;
                    
                    while ((match = ttlVarRegex.exec(code)) !== null) {
                        const varName = match[1];
                        const distance = constructorIndex - match.index;
                        
                        if (distance > 0) {
                            if (varName !== "void" && varName !== "undefined") {
                                if (distance < minDistance) {
                                    minDistance = distance;
                                    bestVarName = varName;
                                }
                            }
                        }
                    }
                    
                    if (bestVarName) {
                         const replaceRegex = /(new \w+\.InputMediaUploadedPhoto\(\s*\{[\s\S]*?spoiler\s*:\s*\w+\s*)(\}\))/;
                         const newCode = code.replace(replaceRegex, `$1,ttlSeconds:${bestVarName}$2`);
                         if (newCode !== code) {
                            code = newCode;
                            console.log(`[StealthGram] ✅ Patch Applied (Captured variable '${bestVarName}')`);
                         }
                    } else {
                        console.error("[StealthGram] ❌ No suitable 'ttlSeconds' variable found.");
                    }
                } else {
                    console.error("[StealthGram] ❌ InputMediaUploadedPhoto constructor not found.");
                }

                // --- WORKER SHIM ---
                const shim = `
                self.addEventListener('error', (e) => {
                    console.error("[Worker] ❌ Global Error:", e.message);
                });
                
                // 1. ImportScripts Shim
                const originalImportScripts = self.importScripts;
                const baseUrl = "${baseUrl}";
                self.__webpack_public_path__ = baseUrl;
                
                self.importScripts = function(...urls) {
                    const absoluteUrls = urls.map(u => {
                        if (typeof u === 'string' && u.startsWith('null/')) return baseUrl + u.substring(5);
                        if (typeof u === 'string' && !u.match(/^https?:/) && !u.startsWith('blob:')) return baseUrl + u;
                        return u;
                    });
                    try { 
                        return originalImportScripts.apply(self, absoluteUrls);
                    } catch (e) {
                        for (const url of absoluteUrls) {
                            try {
                                const xhr = new XMLHttpRequest();
                                xhr.open('GET', url, false);
                                xhr.send();
                                (0, eval)(xhr.responseText);
                            } catch (xhrErr) {}
                        }
                    }
                };

                // 2. In-Memory IndexedDB Shim & Bridge Handlers
                (function() {
                    let dbData = {}; 
                    let isHydrated = false;
                    let pendingOpens = [];

                    self.addEventListener('message', (e) => {
                        // Hydrate DB
                        if (e.data && e.data.type === 'HYDRATE_DB') {
                            const rawData = e.data.authData;
                            Object.keys(rawData).forEach(dbName => {
                                dbData[dbName] = {};
                                const stores = rawData[dbName].stores || {};
                                Object.keys(stores).forEach(storeName => {
                                    const map = new Map();
                                    stores[storeName].forEach(item => map.set(item.key, item.value));
                                    dbData[dbName][storeName] = map;
                                });
                            });
                            isHydrated = true;
                            pendingOpens.forEach(fn => fn());
                            pendingOpens = [];
                            e.stopImmediatePropagation();
                        }
                        // Bridge Responses
                        if (e.data && (e.data.type === 'CRYPTO_RESULT' || e.data.type === 'FETCH_RESULT')) {
                            e.stopImmediatePropagation(); 
                            e.preventDefault();
                            const p = pending.get(e.data.id);
                            if (p) {
                                pending.delete(e.data.id);
                                if (e.data.error) p.reject(new Error(e.data.error));
                                else p.resolve(e.data.type === 'FETCH_RESULT' ? new Response(e.data.result) : e.data.result);
                            }
                        }
                    });

                    // Fake IDB Interface (Minimal required implementation)
                    const fakeIDB = {
                        open: (name, version) => {
                            const request = new EventTarget();
                            const execute = () => {
                                if (!dbData[name]) dbData[name] = {};
                                const dbObj = {
                                    name: name,
                                    version: version || 1,
                                    objectStoreNames: {
                                        contains: (n) => !!dbData[name][n],
                                        item: (i) => Object.keys(dbData[name])[i],
                                        length: Object.keys(dbData[name]).length,
                                        [Symbol.iterator]: function* () { yield* Object.keys(dbData[name]); }
                                    },
                                    createObjectStore: (storeName) => {
                                        if (!dbData[name][storeName]) dbData[name][storeName] = new Map();
                                        return { transaction: { db: dbObj } };
                                    },
                                    transaction: (stores, mode) => {
                                        return {
                                            objectStore: (storeName) => {
                                                const map = dbData[name][storeName] || new Map();
                                                return {
                                                    get: (key) => {
                                                        const r = new EventTarget();
                                                        setTimeout(() => { r.result = map.get(key); r.dispatchEvent(new Event('success')); }, 0);
                                                        return r;
                                                    },
                                                    getAll: () => {
                                                        const r = new EventTarget();
                                                        setTimeout(() => { r.result = Array.from(map.values()); r.dispatchEvent(new Event('success')); }, 0);
                                                        return r;
                                                    },
                                                    getAllKeys: () => {
                                                        const r = new EventTarget();
                                                        setTimeout(() => { r.result = Array.from(map.keys()); r.dispatchEvent(new Event('success')); }, 0);
                                                        return r;
                                                    },
                                                    put: (val, key) => {
                                                        if (key) map.set(key, val);
                                                        const r = new EventTarget();
                                                        setTimeout(() => r.dispatchEvent(new Event('success')), 0);
                                                        return r;
                                                    },
                                                    delete: (key) => {
                                                        map.delete(key);
                                                        const r = new EventTarget();
                                                        setTimeout(() => r.dispatchEvent(new Event('success')), 0);
                                                        return r;
                                                    },
                                                    clear: () => {
                                                        map.clear();
                                                        const r = new EventTarget();
                                                        setTimeout(() => r.dispatchEvent(new Event('success')), 0);
                                                        return r;
                                                    },
                                                    count: () => {
                                                        const r = new EventTarget();
                                                        setTimeout(() => { r.result = map.size; r.dispatchEvent(new Event('success')); }, 0);
                                                        return r;
                                                    }
                                                };
                                            },
                                            oncomplete: null, onerror: null, abort: () => {}
                                        };
                                    },
                                    close: () => {}
                                };
                                request.result = dbObj;
                                request.readyState = 'done';
                                setTimeout(() => {
                                    if (request.onupgradeneeded && !dbData[name]) request.dispatchEvent(new Event('upgradeneeded'));
                                    if (request.onsuccess) request.onsuccess({ target: request });
                                }, 0);
                            };
                            if (isHydrated) execute(); else pendingOpens.push(execute);
                            return request;
                        },
                        databases: async () => Object.keys(dbData).map(name => ({ name, version: 1 })),
                        cmp: (a, b) => a < b ? -1 : a > b ? 1 : 0
                    };
                    self.indexedDB = fakeIDB;

                    // Bridge Logic
                    let msgId = 0;
                    const pending = new Map();
                    const callMain = (type, method, args) => {
                        return new Promise((resolve, reject) => {
                            const id = ++msgId;
                            pending.set(id, { resolve, reject });
                            self.postMessage({ type: type, id: id, method: method, args: args });
                        });
                    };
                    
                    // Web Crypto Polyfill (Bridged)
                    const subtleShim = {
                        digest: (algo, data) => callMain('CRYPTO_REQ', 'digest', [algo, data]),
                        importKey: (...args) => callMain('CRYPTO_REQ', 'importKey', args),
                        encrypt: (...args) => callMain('CRYPTO_REQ', 'encrypt', args),
                        decrypt: (...args) => callMain('CRYPTO_REQ', 'decrypt', args),
                        sign: (...args) => callMain('CRYPTO_REQ', 'sign', args),
                        verify: (...args) => callMain('CRYPTO_REQ', 'verify', args),
                        deriveBits: (...args) => callMain('CRYPTO_REQ', 'deriveBits', args),
                        deriveKey: (...args) => callMain('CRYPTO_REQ', 'deriveKey', args),
                        exportKey: (...args) => callMain('CRYPTO_REQ', 'exportKey', args),
                        generateKey: (...args) => callMain('CRYPTO_REQ', 'generateKey', args),
                        wrapKey: (...args) => callMain('CRYPTO_REQ', 'wrapKey', args),
                        unwrapKey: (...args) => callMain('CRYPTO_REQ', 'unwrapKey', args)
                    };
                    const cryptoPolyfill = {
                        getRandomValues: (arr) => { for(let i=0; i<arr.length; i++) arr[i] = Math.floor(Math.random()*256); return arr; },
                        subtle: subtleShim,
                        fake: true
                    };
                    try { if (!self.crypto) self.crypto = cryptoPolyfill; else if (!self.crypto.subtle) self.crypto.subtle = subtleShim; } catch(e) {}
                    if (!self.crypto || !self.crypto.subtle) { try { Object.defineProperty(self, 'crypto', { value: cryptoPolyfill, writable: true, configurable: true }); } catch(e) {} }
                    
                    // Fetch Polyfill (Bridged for Blob support)
                    const originalFetch = self.fetch;
                    self.fetch = async function(input, init) {
                        if (typeof input === 'string' && input.startsWith('blob:')) return await callMain('FETCH_REQ', 'fetch', [input]);
                        return originalFetch(input, init);
                    };
                })();
                `;
                code = shim + "\n" + code;

                const waitForSandbox = async () => {
                    if (window.__SANDBOX_READY__) return true;
                    for (let i = 0; i < 20; i++) {
                        if (window.__SANDBOX_READY__) return true;
                        await new Promise(r => setTimeout(r, 100));
                    }
                    return false;
                };

                if (await waitForSandbox()) {
                    const sandbox = getSandbox();
                    if (sandbox) {
                        sandbox.postMessage({
                            type: 'CREATE_WORKER',
                            payload: { id: this.id, code: code, options: options, authData: authData }
                        }, '*');
                    }
                } else {
                    console.error("[StealthGram] ❌ Sandbox timed out.");
                }
            } catch (e) {
                console.error("[StealthGram] ❌ Init Proxy Failed:", e);
            }
        }

        postMessage(msg, transfer) {
            if (this.isProxy) {
                if (this.isReady) {
                    const sandbox = getSandbox();
                    if (sandbox) sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: this.id, message: msg, transfer: transfer } }, '*');
                } else {
                    this.msgQueue.push({ message: msg, transfer: transfer });
                }
            } else {
                this.realWorker.postMessage(msg, transfer);
            }
        }

        terminate() {
            if (this.isProxy) {
                const sandbox = getSandbox();
                if (sandbox) sandbox.postMessage({ type: 'TERMINATE', payload: { id: this.id } }, '*');
            } else {
                this.realWorker.terminate();
            }
        }

        addEventListener(type, listener) {
            if (!this._listeners[type]) this._listeners[type] = [];
            this._listeners[type].push(listener);
        }

        removeEventListener(type, listener) {
            if (this._listeners[type]) this._listeners[type] = this._listeners[type].filter(l => l !== listener);
        }

        dispatchEvent(event) {
            const listeners = this._listeners[event.type];
            if (listeners && Array.isArray(listeners)) listeners.forEach(l => l(event));
        }
    }

    // --- GLOBAL REGISTRY FOR WORKERS ---
    if (!window.__PROXY_WORKERS__) {
        window.__PROXY_WORKERS__ = new Map();
    }

    // --- EVENT LISTENER FOR UPLOAD (From Content Script) ---
    document.addEventListener('STEALTHGRAM_UPLOAD', async (e) => {
        const { buffer, ttl, name, type } = e.detail;

        // 1. Find active proxy worker
        let worker = null;
        let attempts = 0;
        
        while (!worker && attempts < 30) {
             if (window.__PROXY_WORKERS__.size > 0) {
                 const workerId = window.__PROXY_WORKERS__.keys().next().value;
                 worker = window.__PROXY_WORKERS__.get(workerId);
                 if (!worker.isReady && worker.isProxy) {
                     worker = null;
                 } else {
                     break;
                 }
             }
             await new Promise(r => setTimeout(r, 500));
             attempts++;
        }

        if (worker) {
            try {
                const blob = new Blob([buffer], { type: type });
                const blobUrl = URL.createObjectURL(blob);
                
                // Extract Chat ID from URL
                let peerId = window.location.hash.replace('#', '');
                if (!peerId || isNaN(parseInt(peerId))) {
                    peerId = '777000'; 
                }

                // Construct Payload
                const params = {
                    chat: {
                        id: peerId,
                        accessHash: '0', 
                        title: 'StealthGram Chat',
                        type: 'chatTypePrivate', 
                        isMin: false,
                        isForum: false
                    },
                    text: '',
                    entities: undefined,
                    replyInfo: undefined,
                    messageList: { chatId: peerId, threadId: -1, type: 'thread' },
                    shouldGroupMessages: true,
                    isSilent: false,
                    wasDrafted: false,
                    attachment: {
                        blobUrl: blobUrl,
                        filename: name,
                        size: buffer.byteLength,
                        mimeType: type, 
                        quick: { 
                            width: 512, 
                            height: 512, 
                            duration: 1 
                        },
                        ttlSeconds: ttl 
                    }
                };

                const messageId = Math.random().toString(36).substring(7);
                
                worker.postMessage({
                    payloads: [{
                        type: 'callMethod',
                        name: 'sendMessage',
                        args: [params],
                        withCallback: true, 
                        messageId: messageId 
                    }]
                });
                
                console.log("[StealthGram] ✅ Photo sent!");
                
            } catch (err) {
                console.error("[StealthGram] ❌ Failed to send message:", err);
            }
        } else {
            alert("StealthGram Error: Telegram Worker not ready. Please refresh.");
        }
    });

    window.addEventListener('message', async (event) => {
        const data = event.data;
        if (!data || !data.type) return;

        // Handle Sandbox Ready Handshake
        if (data.type === 'SANDBOX_READY') {
            window.__SANDBOX_READY__ = true;
            return;
        }

        // Flush Queue when Worker is Ready
        if (data.type === 'WORKER_CREATED') {
            const workerId = data.id;
            const worker = window.__PROXY_WORKERS__.get(workerId);
            if (worker) {
                worker.isReady = true;
                const sandbox = getSandbox();
                worker.msgQueue.forEach(item => {
                    sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: workerId, message: item.message, transfer: item.transfer } }, '*');
                });
                worker.msgQueue = [];
            }
            return;
        }

        // Handle Crypto Bridge
        if (data.type === 'WORKER_MESSAGE' && data.payload && data.payload.type === 'CRYPTO_REQ') {
             const payload = data.payload;
             try {
                const { method, args, id } = payload;
                const result = await window.crypto.subtle[method](...args);
                const sandbox = getSandbox();
                if (sandbox) sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: data.id, message: { type: 'CRYPTO_RESULT', id: id, result: result, payloads: [] } } }, '*');
            } catch (e) {
                const sandbox = getSandbox();
                if (sandbox) sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: data.id, message: { type: 'CRYPTO_RESULT', id: payload.id, error: e.toString(), payloads: [] } } }, '*');
            }
            return; 
        }

        // Handle Fetch Bridge
        if (data.type === 'WORKER_MESSAGE' && data.payload && data.payload.type === 'FETCH_REQ') {
             const payload = data.payload;
             try {
                const { args, id } = payload;
                const response = await fetch(args[0]);
                const buffer = await response.arrayBuffer();
                const sandbox = getSandbox();
                if (sandbox) sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: data.id, message: { type: 'FETCH_RESULT', id: id, result: buffer, payloads: [] }, transfer: [buffer] } }, '*');
            } catch (e) {
                const sandbox = getSandbox();
                if (sandbox) sandbox.postMessage({ type: 'POST_MESSAGE', payload: { id: data.id, message: { type: 'FETCH_RESULT', id: payload.id, error: e.toString(), payloads: [] } } }, '*');
            }
            return; 
        }

        if (data.type === 'WORKER_MESSAGE') {
            const worker = window.__PROXY_WORKERS__.get(data.id);
            if (worker) {
                const msgEvent = new MessageEvent('message', { data: data.payload });
                if (worker.onmessage) worker.onmessage(msgEvent);
                worker.dispatchEvent(msgEvent);
            }
            return;
        }
        
        if (data.type === 'WORKER_ERROR') {
            const worker = window.__PROXY_WORKERS__.get(data.id);
            if (worker) {
                try {
                    const errEvent = new ErrorEvent('error', data.payload);
                    if (worker.onerror) worker.onerror(errEvent);
                    worker.dispatchEvent(errEvent);
                } catch (e) {}
            }
            return;
        }
    });

    // Ensure window.__PROXY_WORKERS__ is initialized
    if (!window.__PROXY_WORKERS__) {
        window.__PROXY_WORKERS__ = new Map();
    }

    const OldWorker = window.Worker;
    window.Worker = function(url, options) {
        const w = new ProxyWorker(url, options);
        if (w.isProxy) window.__PROXY_WORKERS__.set(w.id, w);
        return w;
    }
    window.Worker.prototype = OldWorker.prototype;

})();
