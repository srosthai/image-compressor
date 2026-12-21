import { PDFDocument } from 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js';
import { zipSync, unzipSync } from 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js';
import * as pdfjs from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';

const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;

const PAGE_LIMIT = 30;
const MAX_PAGE_DIMENSION = 1800;
const MAX_OFFICE_ENTRIES = 10000;
const MAX_OFFICE_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;

function userError(message) {
    const error = new Error(message);
    error.userFacing = true;
    return error;
}

function normalizeQuality(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0.78;
    return Math.min(1, Math.max(0, numeric));
}

async function destroyQuietly(resource) {
    if (!resource || typeof resource.destroy !== 'function') return;
    try {
        await resource.destroy();
    } catch {
        // Cleanup failure must not hide the compression result or the original error.
    }
}

function pdfSettings(quality) {
    if (quality >= 0.85) return { scale: 1.35, jpeg: quality };
    if (quality >= 0.65) return { scale: 1.05, jpeg: quality };
    return { scale: 0.8, jpeg: Math.max(quality, 0.4) };
}

function zipLevel(quality) {
    if (quality >= 0.85) return 3;
    if (quality >= 0.65) return 6;
    return 9;
}

function canvasToJpeg(canvas, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (!blob) reject(userError('A PDF page could not be compressed.'));
            else resolve(blob);
        }, 'image/jpeg', quality);
    });
}

async function compressPdf(file, quality) {
    const settings = pdfSettings(quality);
    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjs.getDocument({ data, isEvalSupported: false });
    let source;

    try {
        source = await loadingTask.promise;
    } catch (error) {
        await destroyQuietly(loadingTask);
        if (error && error.name === 'PasswordException') {
            throw userError('This PDF is password protected. Remove the password, then compress it.');
        }
        throw userError('That PDF could not be read.');
    }

    try {
        if (source.numPages === 0) {
            throw userError('That PDF has no pages.');
        }
        if (source.numPages > PAGE_LIMIT) {
            throw userError(`This PDF has ${source.numPages} pages. Split it into ${PAGE_LIMIT} pages or fewer, then compress each part.`);
        }

        const output = await PDFDocument.create();

        for (let index = 1; index <= source.numPages; index += 1) {
            const page = await source.getPage(index);
            let canvas;

            try {
                const base = page.getViewport({ scale: 1 });
                if (!(base.width > 0) || !(base.height > 0)) {
                    throw userError('A PDF page could not be compressed.');
                }
                const scale = Math.min(
                    settings.scale,
                    MAX_PAGE_DIMENSION / base.width,
                    MAX_PAGE_DIMENSION / base.height
                );

                const viewport = page.getViewport({ scale });
                canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.floor(viewport.width));
                canvas.height = Math.max(1, Math.floor(viewport.height));
                const context = canvas.getContext('2d', { alpha: false });
                if (!context) {
                    throw userError('A PDF page could not be compressed.');
                }

                await page.render({ canvasContext: context, viewport }).promise;

                const blob = await canvasToJpeg(canvas, settings.jpeg);
                const bytes = new Uint8Array(await blob.arrayBuffer());
                const image = await output.embedJpg(bytes);
                const pdfPage = output.addPage([canvas.width, canvas.height]);
                pdfPage.drawImage(image, { x: 0, y: 0, width: canvas.width, height: canvas.height });
            } finally {
                if (canvas) {
                    canvas.width = 0;
                    canvas.height = 0;
                }
                page.cleanup();
            }
        }

        const saved = await output.save();
        const name = String(file.name || '').replace(/\.pdf$/i, '') || 'document';
        return {
            file: new File([saved], `compressed-${name}.pdf`, { type: 'application/pdf' }),
            note: 'Pages were rebuilt as images at the quality you chose.'
        };
    } finally {
        await destroyQuietly(source);
    }
}

function compressOffice(file, quality) {
    return file.arrayBuffer().then((buffer) => {
        const input = new Uint8Array(buffer);
        let entries;
        let entryCount = 0;
        let totalUncompressedBytes = 0;
        try {
            entries = unzipSync(input, {
                filter(entry) {
                    entryCount += 1;
                    const originalSize = Number(entry.originalSize);
                    if (entryCount > MAX_OFFICE_ENTRIES) {
                        throw userError('This document has too many parts to repack safely.');
                    }
                    if (!Number.isSafeInteger(originalSize) || originalSize < 0) {
                        throw userError('This document could not be repacked safely.');
                    }
                    totalUncompressedBytes += originalSize;
                    if (totalUncompressedBytes > MAX_OFFICE_UNCOMPRESSED_BYTES) {
                        throw userError('This document expands to more than 256 MB and cannot be repacked safely.');
                    }
                    return true;
                }
            });
        } catch (error) {
            if (error && error.userFacing) {
                throw error;
            }
            throw userError('That document could not be read. Use an XLSX, DOCX, or PPTX file.');
        }

        const packed = zipSync(entries, { level: zipLevel(quality) });
        if (packed.byteLength >= input.byteLength) {
            return {
                file,
                note: 'This file is already tightly packed.'
            };
        }

        return {
            file: new File([packed], `compressed-${file.name}`, {
                type: file.type || 'application/octet-stream'
            }),
            note: 'The package inside the file was repacked.'
        };
    });
}

function compressData(file, quality) {
    return file.arrayBuffer().then((buffer) => {
        const input = new Uint8Array(buffer);
        const packed = zipSync({ [file.name]: input }, { level: zipLevel(quality) });
        return {
            file: new File([packed], `${file.name}.zip`, { type: 'application/zip' }),
            note: 'Packed into a zip archive.'
        };
    });
}

window.fileTools = {
    async compress(file, quality) {
        const level = normalizeQuality(quality);
        const name = String((file && file.name) || '').toLowerCase();
        const type = String((file && file.type) || '').toLowerCase();
        if (type === 'application/pdf' || name.endsWith('.pdf')) return compressPdf(file, level);
        if (/\.(xlsx|docx|pptx)$/.test(name)) return compressOffice(file, level);
        if (type === 'image/svg+xml' || /\.(xls|csv|txt|json|xml|svg|html?|md)$/.test(name)) {
            return compressData(file, level);
        }
        throw userError('Choose an image, PDF, spreadsheet, document, or text file.');
    }
};
