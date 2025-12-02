# StealthGram - Disappearing Photos for Telegram Web

StealthGram is a privacy-focused Chrome extension that enables "Self-Destructing Media" (TTL) and "View Once" functionality on Telegram Web (versions A), a feature natively available on mobile but restricted on the web client.

## 🚀 Features

- **Self-Destruct Timer**: Send photos that vanish after 1s, 5s, 10s, 15s, 30s.
- **View Once Mode**: Send "Secret" photos that can be viewed only once.
- **Seamless Integration**: Adds a floating, non-intrusive UI directly into your chat window.
- **Privacy First**: Runs entirely locally in your browser. No external servers, no data collection.

## 💡 High-Level Overview (How it Works)

Telegram Web normally uses a strict security policy that prevents external code from modifying how messages are sent. StealthGram overcomes this by performing a "Brain Transplant" on the Telegram Web Worker:

1.  **Interception**: We catch the moment Telegram tries to start its encryption worker.
2.  **Isolation**: We move this worker into a "Clean Room" (a sandboxed environment) where we have control.
3.  **Micro-Surgery**: We use advanced pattern matching to find the exact line of code responsible for creating photo messages and inject the missing "Self-Destruct Timer" parameter.
4.  **Bridge**: We create a communication bridge so the main Telegram app talks to our modified worker without realizing it's been altered.

When you click "Send Photo", StealthGram sends a direct command to this modified worker, bypassing the regular UI limitations and enabling the hidden TTL features.

## 🛠️ Technical Architecture

Telegram Web uses strict **Content Security Policy (CSP)** and **Web Workers** for encryption, making standard extensions unable to modify message payloads. StealthGram bypasses this using a novel **Sandboxed Worker Interception** technique:

1.  **Worker Proxy**: The extension intercepts the creation of Telegram's main Web Worker.
2.  **Sandboxed Iframe**: It hosts the worker inside a secure, isolated Sandbox environment where we can modify its behavior.
3.  **Code Patching**: Using advanced Regex pattern matching, the extension dynamically patches the minified worker code to inject the missing `ttlSeconds` parameter into the `InputMediaUploadedPhoto` constructor.
4.  **Direct Payload Injection**: When you upload a photo via StealthGram, it bypasses the UI and directly commands the worker to encrypt and send the photo with the self-destruct timer attached.

## 📦 Installation

1.  **Clone or Download** this repository.
2.  Open Chrome/Brave/Edge and navigate to `chrome://extensions`.
3.  Enable **Developer Mode** (toggle in the top right).
4.  Click **"Load unpacked"**.
5.  Select the `telegram-worker-extension` folder.
6.  Open [Telegram Web A](https://web.telegram.org/a/) and refresh the page.

## 🎮 Usage

1.  Open any chat on Telegram Web A.
2.  Look for the **StealthGram** floating menu in the bottom-right corner.
3.  Select your desired timer (e.g., **5s** or **View Once**).
4.  Click **"Send Photo"** and select an image.
5.  The photo will be sent with a flame icon (🔥) indicating it is self-destructing.

## ⚠️ Important Notes

- **Compatibility**: Designed specifically for **Telegram Web A** (Z version).
- **Safety**: The extension strictly modifies only the `ttlSeconds` parameter. It does not read, store, or transmit your messages to any third party.
- **Disclaimer**: This is an unofficial tool and is not affiliated with Telegram FZ-LLC. Use responsibly.

## 📄 License

MIT License. Feel free to fork, modify, and improve!

