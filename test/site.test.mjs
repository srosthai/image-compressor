import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import server from '../server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = ['index.html', 'legal.html', '404.html'];
const { resolveRequestPath } = server;

function read(relativePath) {
    return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

function localReferences(html) {
    const references = [];
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
        const value = match[1];
        if (
            value.startsWith('#') ||
            value.startsWith('mailto:') ||
            value.startsWith('data:') ||
            value.startsWith('//') ||
            /^https?:\/\//.test(value)
        ) {
            continue;
        }
        references.push(value);
    }
    return references;
}

test('all local page links and assets resolve to public files', () => {
    for (const page of PAGES) {
        const html = read(page);

        for (const reference of localReferences(html)) {
            const resolved = new URL(reference, 'https://compress.srosthai.me/');
            const result = resolveRequestPath(resolved.pathname);
            assert.equal(result.status, 200, `${page}: ${reference}`);
            assert.ok(fs.statSync(result.filePath).isFile(), `${page}: ${reference}`);
        }
    }
});

test('every page has unique ids and the required document metadata', () => {
    for (const page of PAGES) {
        const html = read(page);
        const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
        assert.equal(new Set(ids).size, ids.length, `${page} has duplicate ids`);
        assert.match(html, /<html[^>]*\blang="en"/, `${page} missing lang`);
        assert.match(html, /<meta[^>]*name="viewport"/, `${page} missing viewport`);
        assert.match(html, /<title>[^<]+<\/title>/, `${page} missing title`);
    }

    const home = read('index.html');
    assert.match(home, /<meta[^>]*name="description"[^>]*content="[^"]+"/);
    assert.match(home, /<link[^>]*rel="canonical"[^>]*href="https:\/\/compress\.srosthai\.me\/"/);
    assert.match(home, /<meta[^>]*property="og:title"[^>]*content="[^"]+"/);
    assert.match(home, /<meta[^>]*property="og:image"[^>]*content="https:\/\/compress\.srosthai\.me\/assets\/og-image\.png"/);
    assert.match(home, /<script type="application\/ld\+json">/);
});

test('sitemap entries point at public pages on the live site', () => {
    const sitemap = read('sitemap.xml');
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

    assert.ok(locations.length >= 2, 'sitemap should list the main pages');
    for (const location of locations) {
        const url = new URL(location);
        assert.equal(url.hostname, 'compress.srosthai.me');
        const result = resolveRequestPath(url.pathname);
        assert.equal(result.status, 200, location);
    }
});

test('README image references exist in the repository', () => {
    const readme = read('README.md');

    for (const match of readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
        const imagePath = match[1];
        assert.ok(fs.existsSync(path.join(ROOT, imagePath)), `README image missing: ${imagePath}`);
    }
});
