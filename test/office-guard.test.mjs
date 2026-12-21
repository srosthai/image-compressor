import assert from 'node:assert/strict';
import test from 'node:test';
import {
    MAX_OFFICE_ENTRIES,
    MAX_OFFICE_UNCOMPRESSED_BYTES,
    OfficeArchiveLimitError,
    createOfficeArchiveGuard
} from '../js/office-guard.mjs';

test('accepts an archive at the entry and byte limits', () => {
    const guard = createOfficeArchiveGuard();

    for (let index = 0; index < MAX_OFFICE_ENTRIES; index += 1) {
        assert.equal(guard.filter({ originalSize: 0 }), true);
    }
});

test('accepts entries up to the uncompressed byte limit', () => {
    const guard = createOfficeArchiveGuard();

    assert.equal(guard.filter({ originalSize: MAX_OFFICE_UNCOMPRESSED_BYTES - 1 }), true);
    assert.equal(guard.filter({ originalSize: 1 }), true);
});

test('rejects an archive that exceeds the uncompressed byte limit', () => {
    const guard = createOfficeArchiveGuard();

    assert.equal(guard.filter({ originalSize: MAX_OFFICE_UNCOMPRESSED_BYTES }), true);
    assert.throws(
        () => guard.filter({ originalSize: 1 }),
        (error) => {
            assert.ok(error instanceof OfficeArchiveLimitError);
            assert.equal(error.code, 'too-large');
            assert.equal(error.userFacing, true);
            assert.match(error.message, /256 MB/);
            return true;
        }
    );
});

test('rejects an entry larger than the whole archive limit', () => {
    const guard = createOfficeArchiveGuard();

    assert.throws(
        () => guard.filter({ originalSize: MAX_OFFICE_UNCOMPRESSED_BYTES + 1 }),
        /more than 256 MB/
    );
});

test('rejects too many archive entries', () => {
    const guard = createOfficeArchiveGuard();

    for (let index = 0; index < MAX_OFFICE_ENTRIES; index += 1) {
        guard.filter({ originalSize: 0 });
    }
    assert.throws(
        () => guard.filter({ originalSize: 0 }),
        (error) => {
            assert.ok(error instanceof OfficeArchiveLimitError);
            assert.equal(error.code, 'too-many-parts');
            assert.match(error.message, /too many parts/);
            return true;
        }
    );
});

test('rejects invalid uncompressed sizes', () => {
    for (const originalSize of [undefined, null, '1', Number.NaN, Number.POSITIVE_INFINITY, -1, Number.MAX_SAFE_INTEGER + 1]) {
        const guard = createOfficeArchiveGuard();
        assert.throws(
            () => guard.filter({ originalSize }),
            (error) => {
                assert.ok(error instanceof OfficeArchiveLimitError);
                assert.equal(error.code, 'invalid-size');
                return true;
            }
        );
    }
});
