import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeContentHash, generateId } from '../src/utils/hash';

describe('hash utils', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	describe('computeContentHash', () => {
		it('returns deterministic 64-character lowercase SHA-256 hex digests', async () => {
			const text = 'Metin Giti — sürüm kontrol testi 🚀';
			const hash1 = await computeContentHash(text);
			const hash2 = await computeContentHash(text);

			expect(hash1).toBe(hash2);
			expect(hash1).toMatch(/^[0-9a-f]{64}$/);
		});

		it('produces distinct hashes for different contents', async () => {
			const hashA = await computeContentHash('hello world');
			const hashB = await computeContentHash('hello world!');
			const hashEmpty = await computeContentHash('');

			expect(hashA).not.toBe(hashB);
			expect(hashA).not.toBe(hashEmpty);
			expect(hashB).not.toBe(hashEmpty);
		});

		it('falls back to deterministic 64-bit FNV-1a hex when SubtleCrypto is unavailable', async () => {
			vi.stubGlobal('crypto', {});

			const hash1 = await computeContentHash('fallback content');
			const hash2 = await computeContentHash('fallback content');
			const hashDifferent = await computeContentHash('fallback content 2');

			expect(hash1).toBe(hash2);
			expect(hash1).toMatch(/^[0-9a-f]{16}$/);
			expect(hash1).not.toBe(hashDifferent);
		});
	});

	describe('generateId', () => {
		it('prefixes generated IDs and produces unique values across repeated calls', () => {
			const ids = new Set<string>();
			const count = 200;

			for (let i = 0; i < count; i++) {
				const id = generateId('ver');
				expect(id.startsWith('ver_')).toBe(true);
				ids.add(id);
			}

			expect(ids.size).toBe(count);
		});

		it('still generates prefixed IDs when crypto.randomUUID is unavailable', () => {
			vi.stubGlobal('crypto', {});

			const id = generateId('doc');
			expect(id).toMatch(/^doc_[0-9a-z]+_[0-9a-z]+$/);
		});
	});
});
