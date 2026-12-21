export const MAX_OFFICE_ENTRIES = 10000;
export const MAX_OFFICE_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;

export class OfficeArchiveLimitError extends Error {
    constructor(message, code) {
        super(message);
        this.name = 'OfficeArchiveLimitError';
        this.code = code;
        this.userFacing = true;
    }
}

export function createOfficeArchiveGuard() {
    let entryCount = 0;
    let totalUncompressedBytes = 0;

    return {
        filter(entry) {
            entryCount += 1;
            if (entryCount > MAX_OFFICE_ENTRIES) {
                throw new OfficeArchiveLimitError(
                    'This document has too many parts to repack safely.',
                    'too-many-parts'
                );
            }

            const originalSize = entry ? entry.originalSize : undefined;
            if (!Number.isSafeInteger(originalSize) || originalSize < 0) {
                throw new OfficeArchiveLimitError(
                    'This document could not be repacked safely.',
                    'invalid-size'
                );
            }

            totalUncompressedBytes += originalSize;
            if (totalUncompressedBytes > MAX_OFFICE_UNCOMPRESSED_BYTES) {
                throw new OfficeArchiveLimitError(
                    'This document expands to more than 256 MB and cannot be repacked safely.',
                    'too-large'
                );
            }

            return true;
        }
    };
}
