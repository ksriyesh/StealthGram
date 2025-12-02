// background.js

const RULE_ID = 1;

chrome.runtime.onInstalled.addListener(() => {
    console.log("[StealthGram] Setting up Network Rules...");

    chrome.declarativeNetRequest.updateDynamicRules({
        addRules: [
            {
                id: RULE_ID,
                priority: 999,
                action: {
                    type: "modifyHeaders",
                    requestHeaders: [
                        // Spoof Origin to look like legitimate Telegram Web to bypass server checks
                        { header: "Origin", operation: "set", value: "https://web.telegram.org" },
                        { header: "Referer", operation: "set", value: "https://web.telegram.org/" }
                    ],
                    responseHeaders: [
                        // Enable CORS to allow the Sandboxed Worker to communicate with Telegram servers
                        { header: "access-control-allow-origin", operation: "set", value: "*" },
                        { header: "access-control-allow-methods", operation: "set", value: "GET, POST, PUT, DELETE, OPTIONS" },
                        { header: "access-control-allow-headers", operation: "set", value: "*" },
                        { header: "access-control-allow-credentials", operation: "set", value: "true" }
                    ]
                },
                condition: {
                    // Apply to all URLs (API, WSS, Assets) to ensure connectivity
                    urlFilter: "*", 
                    resourceTypes: ["main_frame", "sub_frame", "script", "xmlhttprequest", "websocket", "other"]
                }
            }
        ],
        removeRuleIds: [RULE_ID]
    });
});
