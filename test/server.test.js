'use strict';

const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

let server;
let baseUrl;

before(async () => {
    server = createServer();
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
    });
});

test('serves the homepage with security headers', async () => {
    const response = await fetch(`${baseUrl}/`);
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/html/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.match(body, /<title>.*CompressIt<\/title>/);
});

test('serves static JavaScript with the correct content type', async () => {
    const response = await fetch(`${baseUrl}/js/script.js`);
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/javascript/);
    assert.match(body, /DOMContentLoaded/);
});

test('supports HEAD requests without a body', async () => {
    const response = await fetch(`${baseUrl}/css/style.css`, { method: 'HEAD' });

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/css/);
    assert.equal(await response.text(), '');
});

test('returns 405 for unsupported methods', async () => {
    const response = await fetch(`${baseUrl}/`, { method: 'POST' });

    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
});

test('returns the 404 page for missing files', async () => {
    const response = await fetch(`${baseUrl}/missing-file.js`);

    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type'), /^text\/html/);
});

test('does not serve internal project files', async () => {
    for (const path of ['/package.json', '/server.js', '/.git/config', '/.gitignore']) {
        const response = await fetch(`${baseUrl}${path}`);
        assert.equal(response.status, 404, path);
    }
});

test('rejects encoded path traversal attempts', async () => {
    const response = await fetch(`${baseUrl}/%2e%2e%2fpackage.json`);

    assert.equal(response.status, 404);
});

test('rejects malformed URL encoding', async () => {
    const response = await fetch(`${baseUrl}/%E0%A4%A`);

    assert.equal(response.status, 400);
});

test('returns 404 for directories without an index', async () => {
    const response = await fetch(`${baseUrl}/assets`);

    assert.equal(response.status, 404);
});
