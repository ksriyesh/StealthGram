// content.js
console.log("[StealthGram] Content Script Loaded");

// 1. Inject the Sandbox Iframe (ASAP)
try {
    const iframe = document.createElement('iframe');
    iframe.src = chrome.runtime.getURL("sandbox.html");
    iframe.id = "stealthgram-sandbox";
    iframe.style.display = "none";
    (document.documentElement || document.body).appendChild(iframe);
} catch (e) {
    console.error("[StealthGram] Failed to inject iframe:", e);
}

// 2. Inject the Interceptor (ASAP)
try {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL("injected.js");
    script.onload = function() { this.remove(); };
    (document.head || document.documentElement).appendChild(script);
} catch (e) {
    console.error("[StealthGram] Failed to inject script:", e);
}

// 3. Floating UI Logic
let floatingUI = null;
let selectedTTL = 10; // Default 10s

function createFloatingUI() {
    try {
        if (floatingUI) return;
        if (!document.body) return;

        const ui = document.createElement('div');
        if (!ui) throw new Error("Failed to create UI element");

        ui.id = "stealthgram-ui";
        ui.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            z-index: 9999;
            background: white;
            border-radius: 12px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            padding: 12px;
            display: none;
            font-family: system-ui, -apple-system, sans-serif;
            width: 200px;
            transition: all 0.3s ease;
        `;

        const header = document.createElement('div');
        header.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
            color: #3390ec;
            font-weight: bold;
            cursor: pointer;
        `;
        header.innerHTML = `<span>StealthGram</span> <span>▼</span>`;
        header.onclick = () => {
            const content = ui.querySelector('.content');
            if (content) {
                content.style.display = content.style.display === 'none' ? 'block' : 'none';
            }
        };

        const content = document.createElement('div');
        content.className = 'content';
        content.style.display = 'block';

        // TTL Selector
        const ttlLabel = document.createElement('div');
        ttlLabel.innerText = "Self-Destruct Timer (s)";
        ttlLabel.style.fontSize = "12px";
        ttlLabel.style.color = "#707579";
        ttlLabel.style.marginBottom = "4px";

        const ttlSelect = document.createElement('select');
        ttlSelect.style.cssText = `
            width: 100%;
            padding: 6px;
            border: 1px solid #dfe1e5;
            border-radius: 6px;
            margin-bottom: 12px;
            outline: none;
        `;
        [1, 5, 10, 15, 30, 2147483647].forEach(val => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.text = val === 2147483647 ? "View Once" : `${val}s`;
            if (val === 10) opt.selected = true;
            ttlSelect.appendChild(opt);
        });
        ttlSelect.onchange = (e) => {
            selectedTTL = parseInt(e.target.value);
        };

        // Upload Button
        const uploadBtn = document.createElement('button');
        uploadBtn.innerText = "Send Photo";
        uploadBtn.style.cssText = `
            width: 100%;
            background: #3390ec;
            color: white;
            border: none;
            padding: 8px;
            border-radius: 6px;
            cursor: pointer;
            font-weight: 500;
            transition: background 0.2s;
        `;
        uploadBtn.onmouseover = () => uploadBtn.style.background = "#2b80d6";
        uploadBtn.onmouseout = () => uploadBtn.style.background = "#3390ec";
        
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.style.display = 'none';
        
        uploadBtn.onclick = () => fileInput.click();

        fileInput.onchange = async (e) => {
            if (fileInput.files.length > 0) {
                try {
                    const file = fileInput.files[0];
                    await handleFileUpload(file);
                    fileInput.value = ''; // Reset
                } catch (err) {
                    console.error("[StealthGram] Error handling file:", err);
                }
            }
        };

        if (content) {
            content.appendChild(ttlLabel);
            content.appendChild(ttlSelect);
            content.appendChild(uploadBtn);
        }
        
        if (ui) {
            ui.appendChild(header);
            ui.appendChild(content);
            if (document.body) {
                document.body.appendChild(ui);
                document.body.appendChild(fileInput); // Append file input
                floatingUI = ui;
            }
        }
    } catch (e) {
        console.error("[StealthGram] UI Creation Error:", e);
    }
}

async function handleFileUpload(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const event = new CustomEvent('STEALTHGRAM_UPLOAD', {
            detail: {
                buffer: arrayBuffer,
                ttl: selectedTTL,
                name: file.name,
                type: file.type,
                size: file.size
            }
        });
        document.dispatchEvent(event);
    } catch (e) {
        console.error("[StealthGram] Failed to read file or dispatch event:", e);
    }
}

function checkURL() {
    const hash = window.location.hash;
    const isChatOpen = hash.length > 1 && /#(-?\d+|@\w+)/.test(hash);

    if (isChatOpen) {
        if (document.body) {
            if (!floatingUI) createFloatingUI();
            if (floatingUI) floatingUI.style.display = 'block';
        }
    } else {
        if (floatingUI) floatingUI.style.display = 'none';
    }
}

setInterval(checkURL, 1000);
if (document.body) checkURL();
