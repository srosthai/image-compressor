'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = __dirname;
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 1024;

const MIME_TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.gif': 'image/gif',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webp': 'image/webp',
    '.xml': 'application/xml; charset=utf-8'
};

const PUBLIC_FILES = new Set([
    '404.html',
    'google50917d752e962737.html',
    'index.html',
    'legal.html',
    'robots.txt',
    'sitemap.xml'
]);

const PUBLIC_DIRECTORIES = ['assets/', 'css/', 'js/'];

const SECURITY_HEADERS = {
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
};

function contentTypeFor(filePath) {
    return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function resolveRequestPath(requestUrl) {
    let pathname;
    try {
        pathname = new URL(requestUrl, 'http://localhost').pathname;
    } catch {
        return { status: 400 };
    }

    if (pathname === '/') {
        return { status: 200, filePath: path.join(ROOT, 'index.html') };
    }

    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        return { status: 400 };
    }

    if (decoded.includes('\0') || decoded.includes('\\')) {
        return { status: 400 };
    }

    const segments = decoded.split('/').filter(Boolean);
    if (segments.length === 0) {
        return { status: 404 };
    }

    if (segments.some((segment) => segment === '.' || segment === '..' || segment.startsWith('.'))) {
        return { status: 404 };
    }

    const relativePath = segments.join('/');
    const allowed = PUBLIC_FILES.has(relativePath)
        || PUBLIC_DIRECTORIES.some((directory) => relativePath.startsWith(directory) && relativePath.length > directory.length);

    if (!allowed) {
        return { status: 404 };
    }

    const filePath = path.resolve(ROOT, ...segments);
    if (!filePath.startsWith(`${ROOT}${path.sep}`)) {
        return { status: 404 };
    }

    return { status: 200, filePath };
}

function writeText(res, statusCode, body, extraHeaders) {
    const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        ...extraHeaders
    };
    res.writeHead(statusCode, headers);
    res.end(body);
}

function streamFile(req, res, filePath, stats, statusCode) {
    const headers = {
        ...SECURITY_HEADERS,
        'Cache-Control': 'no-cache',
        'Content-Length': stats.size,
        'Content-Type': contentTypeFor(filePath)
    };
    res.writeHead(statusCode, headers);

    if (req.method === 'HEAD') {
        res.end();
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        const stream = fs.createReadStream(filePath);

        function finish() {
            resolve();
        }

        stream.once('error', () => {
            res.destroy();
            finish();
        });
        res.once('close', finish);
        res.once('finish', finish);
        stream.pipe(res);
    });
}

async function sendNotFound(req, res) {
    const notFoundPath = path.join(ROOT, '404.html');

    try {
        const stats = await fs.promises.stat(notFoundPath);
        if (stats.isFile()) {
            await streamFile(req, res, notFoundPath, stats, 404);
            return;
        }
    } catch {
        // Fall back to a plain response if the 404 page is unavailable.
    }

    writeText(res, 404, 'Not Found\n');
}

async function handleRequest(req, res) {
    const method = req.method || 'GET';

    if (method !== 'GET' && method !== 'HEAD') {
        writeText(res, 405, 'Method Not Allowed\n', { Allow: 'GET, HEAD' });
        return;
    }

    const resolution = resolveRequestPath(req.url || '/');

    if (resolution.status === 400) {
        writeText(res, 400, 'Bad Request\n');
        return;
    }

    if (resolution.status !== 200) {
        await sendNotFound(req, res);
        return;
    }

    let stats;
    try {
        stats = await fs.promises.stat(resolution.filePath);
    } catch {
        await sendNotFound(req, res);
        return;
    }

    if (!stats.isFile()) {
        await sendNotFound(req, res);
        return;
    }

    await streamFile(req, res, resolution.filePath, stats, 200);
}

function createServer() {
    return http.createServer((req, res) => {
        handleRequest(req, res).catch((error) => {
            console.error('Request failed:', error.message);
            if (!res.headersSent) {
                writeText(res, 500, 'Internal Server Error\n');
            } else {
                res.destroy();
            }
        });
    });
}

function readPort(value) {
    if (value === undefined || value === '') {
        return DEFAULT_PORT;
    }

    const port = Number(value);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw new Error('PORT must be an integer between 0 and 65535.');
    }
    return port;
}

function readHost(value) {
    const host = String(value || DEFAULT_HOST).trim();
    if (!host) {
        throw new Error('HOST must not be empty.');
    }
    return host;
}

function startServer(options = {}) {
    const host = options.host || DEFAULT_HOST;
    const port = options.port === undefined ? DEFAULT_PORT : options.port;
    const server = createServer();

    server.on('error', (error) => {
        console.error('Server error:', error.message);
        process.exitCode = 1;
    });

    server.listen(port, host, () => {
        const address = server.address();
        const activePort = address && typeof address === 'object' ? address.port : port;
        console.log(`CompressIt running at http://${host}:${activePort}`);
    });

    return server;
}

if (require.main === module) {
    try {
        startServer({
            host: readHost(process.env.HOST),
            port: readPort(process.env.PORT)
        });
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}

module.exports = {
    MIME_TYPES,
    createServer,
    resolveRequestPath
};
