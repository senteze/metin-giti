/**
 * Returns `base` if no existing label matches it; otherwise appends the
 * smallest free counter suffix, e.g. "09.12.2026 15:38 (2)".
 * Comparison is case-sensitive and ignores surrounding whitespace.
 */
export function makeUniqueLabel(
	base: string,
	existingLabels: Iterable<string>,
): string {
	const taken = new Set<string>();
	for (const label of existingLabels) {
		taken.add(label.trim());
	}

	const trimmedBase = base.trim();
	if (!taken.has(trimmedBase)) {
		return trimmedBase;
	}

	let counter = 2;
	while (taken.has(`${trimmedBase} (${counter})`)) {
		counter += 1;
	}
	return `${trimmedBase} (${counter})`;
}

/**
 * Computes the next sequential label ("v1", "v2", ...) for manual versions.
 * Starts at `manualCount + 1` and skips any numbers already used as labels
 * (e.g. after a manual version was deleted), so labels never collide.
 */
export function nextSequentialLabel(
	existingLabels: Iterable<string>,
	manualCount: number,
): string {
	const taken = new Set<string>();
	for (const label of existingLabels) {
		taken.add(label.trim().toLowerCase());
	}

	let next = Math.max(0, Math.floor(manualCount)) + 1;
	while (taken.has(`v${next}`)) {
		next += 1;
	}
	return `v${next}`;
}
