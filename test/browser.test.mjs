import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import server from '../server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME_CANDIDATES = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const chromePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectChrome(url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        let nextId = 1;
        const pending = new Map();
        const listeners = new Map();

        ws.addEventListener('error', () => reject(new Error('Could not connect to Chrome DevTools')));
        ws.addEventListener('open', () => {
            resolve({
                send(method, params = {}, sessionId) {
                    const id = nextId++;
                    const message = { id, method, params };
                    if (sessionId) message.sessionId = sessionId;
                    return new Promise((resolveRequest, rejectRequest) => {
                        pending.set(id, { resolve: resolveRequest, reject: rejectRequest });
                        ws.send(JSON.stringify(message));
                    });
                },
                on(method, listener) {
                    listeners.set(method, [...(listeners.get(method) ?? []), listener]);
                },
                close() {
                    ws.close();
                }
            });
        });
        ws.addEventListener('message', (event) => {
            const message = JSON.parse(event.data);
            if (message.id) {
                const request = pending.get(message.id);
                if (!request) return;
                pending.delete(message.id);
                if (message.error) request.reject(new Error(`${message.error.message} (${message.error.code})`));
                else request.resolve(message.result);
                return;
            }
            for (const listener of listeners.get(message.method) ?? []) {
                listener(message.params ?? {}, message.sessionId);
            }
        });
    });
}

async function launchChrome() {
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'compressit-chrome-'));
    const chrome = spawn(
        chromePath,
        [
            '--headless=new',
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--no-first-run',
            '--no-default-browser-check',
            '--no-sandbox',
            '--remote-debugging-port=0',
            `--user-data-dir=${profileDir}`,
            'about:blank'
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    const wsUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error(`Chrome did not expose DevTools: ${stderr}`)), 15000);
        chrome.stderr.on('data', (chunk) => {
            stderr += chunk.toString();
            const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
            if (match) {
                clearTimeout(timer);
                resolve(match[1]);
            }
        });
        chrome.once('exit', (code) => {
            clearTimeout(timer);
            reject(new Error(`Chrome exited early (${code}): ${stderr}`));
        });
    });

    return { chrome, profileDir, wsUrl };
}

async function openPage(cdp, baseUrl) {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    const errors = [];

    cdp.on('Runtime.exceptionThrown', (event) => {
        errors.push(event.exceptionDetails?.exception?.description ?? event.exceptionDetails?.text ?? 'page exception');
    });
    cdp.on('Runtime.consoleAPICalled', (event) => {
        if (event.type === 'error') {
            errors.push(event.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
        }
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('DOM.enable');
    await send('Page.navigate', { url: baseUrl });

    async function evaluate(expression) {
        const result = await send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true
        });
        if (result.exceptionDetails) {
            throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
        }
        return result.result.value;
    }

    async function waitFor(expression, timeoutMs = 30000) {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            if (await evaluate(expression)) return;
            await sleep(100);
        }
        throw new Error(`Timed out waiting for: ${expression}`);
    }

    async function setFile(filePath) {
        const document = await send('DOM.getDocument', { depth: -1 });
        const node = await send('DOM.querySelector', { nodeId: document.root.nodeId, selector: '#fileInput' });
        await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [filePath] });
    }

    await waitFor('document.readyState === "complete"');
    await waitFor('typeof imageCompression === "function"');
    return { evaluate, waitFor, setFile, errors };
}

test(
    'browser compression flows',
    { skip: chromePath ? false : 'Set CHROME_PATH to Chrome or Chromium to run browser tests', timeout: 90000 },
    async () => {
        const serverInstance = server.createServer();
        await new Promise((resolve, reject) => {
            serverInstance.once('error', reject);
            serverInstance.listen(0, '127.0.0.1', resolve);
        });
        const baseUrl = `http://127.0.0.1:${serverInstance.address().port}/`;
        const { chrome, profileDir, wsUrl } = await launchChrome();
        let cdp;
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'compressit-test-'));
        const textFile = path.join(tempDir, 'sample.txt');
        const badFile = path.join(tempDir, 'sample.bin');
        fs.writeFileSync(textFile, 'CompressIt browser test text.\n'.repeat(30));
        fs.writeFileSync(badFile, Buffer.from([0, 1, 2, 3]));

        try {
            cdp = await connectChrome(wsUrl);
            const page = await openPage(cdp, baseUrl);

            const footer = await page.evaluate(`({
                links: [...document.querySelectorAll(".project-updates a")].map((link) => link.href),
                newsletterForms: document.querySelectorAll(".newsletter-form").length
            })`);
            assert.equal(footer.newsletterForms, 0);
            assert.ok(footer.links.includes('https://github.com/srosthai/image-compressor/releases'));
            assert.ok(footer.links.includes('https://github.com/srosthai/image-compressor/issues'));
            assert.ok(footer.links.includes('https://github.com/srosthai/image-compressor'));

            await page.setFile(path.join(ROOT, 'assets/og-image.png'));
            await page.waitFor('document.getElementById("resultsContainer").classList.contains("active")');
            const image = await page.evaluate(`({
                original: document.getElementById("originalSize").textContent,
                compressed: document.getElementById("compressedSize").textContent,
                rate: document.getElementById("compressionRate").textContent,
                href: document.getElementById("downloadBtn").getAttribute("href"),
                download: document.getElementById("downloadBtn").getAttribute("download")
            })`);
            assert.equal(image.original, '44.0 KB');
            assert.notEqual(image.compressed, '0 KB');
            assert.match(image.rate, /^\d+(\.\d+)?%$/);
            assert.match(image.href, /^blob:/);
            assert.match(image.download, /^compressed-og-image\.(jpg|webp)$/);

            await page.evaluate(`document.querySelector('.preset[data-quality="55"]').click()`);
            await page.waitFor('document.getElementById("resultsContainer").classList.contains("active") && document.getElementById("downloadBtn").getAttribute("href") !== null');

            await page.evaluate('document.getElementById("resetBtn").click()');
            const reset = await page.evaluate(`({
                active: document.getElementById("resultsContainer").classList.contains("active"),
                href: document.getElementById("downloadBtn").getAttribute("href"),
                uploadDisplay: document.getElementById("uploadContainer").style.display
            })`);
            assert.equal(reset.active, false);
            assert.equal(reset.href, null);
            assert.equal(reset.uploadDisplay, 'flex');

            await page.setFile(textFile);
            await page.waitFor('document.getElementById("resultsContainer").classList.contains("active")');
            const text = await page.evaluate(`({
                note: document.getElementById("resultNote").textContent,
                download: document.getElementById("downloadBtn").getAttribute("download")
            })`);
            assert.match(text.note, /zip/i);
            assert.match(text.download, /\.zip$/);

            await page.evaluate('document.getElementById("resetBtn").click()');
            await page.setFile(badFile);
            await page.waitFor('document.getElementById("errorMessage").hidden === false');
            assert.match(await page.evaluate('document.getElementById("errorMessage").textContent'), /Choose an image/);

            await page.evaluate('document.getElementById("resetBtn").click()');
            await page.setFile(path.join(ROOT, 'assets/invoice_THAI.pdf'));
            await page.waitFor('document.getElementById("resultsContainer").classList.contains("active")', 60000);
            const pdf = await page.evaluate(`({
                note: document.getElementById("resultNote").textContent,
                download: document.getElementById("downloadBtn").getAttribute("download")
            })`);
            assert.match(pdf.note, /rebuilt/i);
            assert.equal(pdf.download, 'compressed-invoice_THAI.pdf');
            assert.deepEqual(page.errors, []);
        } finally {
            cdp?.close();
            chrome.kill('SIGKILL');
            await sleep(200);
            fs.rmSync(profileDir, { recursive: true, force: true });
            fs.rmSync(tempDir, { recursive: true, force: true });
            await new Promise((resolve) => {
                serverInstance.close(resolve);
                serverInstance.closeAllConnections();
            });
        }
    }
);
