import { describe, expect, it } from 'vitest';
import { formatCompactTimestamp } from '../src/utils/date';
import { makeUniqueLabel, nextSequentialLabel } from '../src/utils/label';
import { isPathInAutoBackupScope } from '../src/utils/path';
import {
	computeSpotlightLayout,
	unionRects,
} from '../src/utils/spotlight-layout';

describe('makeUniqueLabel', () => {
	it('returns the base label when it is free', () => {
		expect(makeUniqueLabel('09.12.2026 15:38', ['08.12.2026 10:00'])).toBe(
			'09.12.2026 15:38',
		);
	});

	it('appends (2) for the first same-minute collision', () => {
		expect(makeUniqueLabel('09.12.2026 15:38', ['09.12.2026 15:38'])).toBe(
			'09.12.2026 15:38 (2)',
		);
	});

	it('skips already used counters', () => {
		expect(
			makeUniqueLabel('09.12.2026 15:38', [
				'09.12.2026 15:38',
				'09.12.2026 15:38 (2)',
				'09.12.2026 15:38 (3)',
			]),
		).toBe('09.12.2026 15:38 (4)');
	});

	it('ignores surrounding whitespace when comparing', () => {
		expect(makeUniqueLabel(' v1 ', ['v1  '])).toBe('v1 (2)');
	});
});

describe('nextSequentialLabel', () => {
	it('starts at v1 for a note without manual versions', () => {
		expect(nextSequentialLabel([], 0)).toBe('v1');
	});

	it('uses manual count + 1', () => {
		expect(nextSequentialLabel(['v1', 'v2'], 2)).toBe('v3');
	});

	it('skips numbers that are already taken (e.g. after deletions)', () => {
		// v2 was deleted: two manual versions remain (v1, v3)
		expect(nextSequentialLabel(['v1', 'v3'], 2)).toBe('v4');
	});

	it('treats labels case-insensitively', () => {
		expect(nextSequentialLabel(['V1'], 0)).toBe('v2');
	});
});

describe('formatCompactTimestamp', () => {
	const now = new Date(2026, 11, 9, 15, 38);

	it('shows only the time for today', () => {
		expect(formatCompactTimestamp(new Date(2026, 11, 9, 8, 5), now)).toBe(
			'08:05',
		);
	});

	it('shows day, month and time within the same year', () => {
		expect(formatCompactTimestamp(new Date(2026, 0, 3, 21, 7), now)).toBe(
			'03.01 21:07',
		);
	});

	it('shows the full date for older years', () => {
		expect(formatCompactTimestamp(new Date(2025, 4, 17, 9, 0), now)).toBe(
			'17.05.2025',
		);
	});
});

describe('isPathInAutoBackupScope', () => {
	it('is false when auto-backup is disabled', () => {
		expect(isPathInAutoBackupScope('a.md', false, 'all', [])).toBe(false);
	});

	it('covers every note in "all" mode', () => {
		expect(isPathInAutoBackupScope('notes/a.md', true, 'all', [])).toBe(
			true,
		);
	});

	it('covers notes under tracked folders only in "tracked-only" mode', () => {
		const tracked = ['Projects/'];
		expect(
			isPathInAutoBackupScope('Projects/x.md', true, 'tracked-only', tracked),
		).toBe(true);
		expect(
			isPathInAutoBackupScope('Other/x.md', true, 'tracked-only', tracked),
		).toBe(false);
	});

	it('ignores non-markdown files and plugin storage', () => {
		expect(isPathInAutoBackupScope('img.png', true, 'all', [])).toBe(false);
		expect(
			isPathInAutoBackupScope('.metin-giti/history/x.md', true, 'all', []),
		).toBe(false);
	});
});

describe('computeSpotlightLayout', () => {
	const wide = { width: 1200, height: 800 };

	it('places the bubble to the right of the target on wide screens', () => {
		const layout = computeSpotlightLayout(
			{ top: 100, left: 200, width: 30, height: 300 },
			120,
			wide,
		);
		expect(layout.placement).toBe('right');
		expect(layout.hole).toEqual({
			top: 94,
			left: 194,
			width: 42,
			height: 312,
		});
		expect(layout.bubble.left).toBe(236 + 14);
		expect(layout.bubble.width).toBe(320);
		// vertically centred on the hole
		expect(layout.bubble.top).toBe(94 + 156 - 60);
		expect(layout.arrowOffset).toBe(60);
	});

	it('keeps the bubble inside the viewport vertically', () => {
		const layout = computeSpotlightLayout(
			{ top: 760, left: 200, width: 30, height: 20 },
			200,
			wide,
		);
		expect(layout.bubble.top).toBe(800 - 200 - 12);
		expect(layout.arrowOffset).toBeLessThanOrEqual(200 - 18);
	});

	it('uses top/bottom placement and full width on narrow screens', () => {
		const narrow = { width: 320, height: 700 };
		const layout = computeSpotlightLayout(
			{ top: 80, left: 260, width: 24, height: 200 },
			140,
			narrow,
		);
		expect(layout.placement).toBe('bottom');
		expect(layout.bubble.width).toBe(320 - 24);
		expect(layout.bubble.left).toBe(12);
		expect(layout.bubble.left + layout.bubble.width).toBeLessThanOrEqual(
			320 - 12,
		);
		expect(layout.bubble.top).toBe(80 + 200 + 6 + 14);
	});

	it('flips above the target when there is more room there', () => {
		const narrow = { width: 360, height: 700 };
		const layout = computeSpotlightLayout(
			{ top: 500, left: 300, width: 24, height: 150 },
			140,
			narrow,
		);
		expect(layout.placement).toBe('top');
		expect(layout.bubble.top).toBe(500 - 6 - 14 - 140);
	});

	it('falls back to below/above when there is no room on the right', () => {
		const layout = computeSpotlightLayout(
			{ top: 100, left: 1000, width: 30, height: 100 },
			120,
			wide,
		);
		expect(layout.placement).not.toBe('right');
	});
});

describe('unionRects', () => {
	it('returns null for no visible rects', () => {
		expect(unionRects([])).toBeNull();
		expect(unionRects([{ top: 0, left: 0, width: 0, height: 10 }])).toBeNull();
	});

	it('merges rects and clips them to a container', () => {
		const result = unionRects(
			[
				{ top: 10, left: 100, width: 20, height: 14 },
				{ top: 300, left: 96, width: 28, height: 14 },
			],
			{ top: 0, left: 0, width: 400, height: 200 },
		);
		expect(result).toEqual({ top: 10, left: 96, width: 28, height: 190 });
	});
});
