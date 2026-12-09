export interface LayoutRect {
	top: number;
	left: number;
	width: number;
	height: number;
}

export interface ViewportSize {
	width: number;
	height: number;
}

export type SpotlightPlacement = 'right' | 'bottom' | 'top';

export interface SpotlightLayout {
	/** The highlighted cut-out area (target rect + padding, clamped to the viewport). */
	hole: LayoutRect;
	/** Absolute position and width of the hint bubble. */
	bubble: { top: number; left: number; width: number };
	/** Which side of the hole the bubble sits on. */
	placement: SpotlightPlacement;
	/**
	 * Offset (px) of the bubble arrow along the bubble edge facing the hole:
	 * from the bubble top for `right`, from the bubble left for `top`/`bottom`.
	 */
	arrowOffset: number;
}

export interface SpotlightLayoutOptions {
	margin?: number;
	gap?: number;
	padding?: number;
	maxBubbleWidth?: number;
	minSideBubbleWidth?: number;
	narrowBreakpoint?: number;
	arrowInset?: number;
}

const DEFAULTS: Required<SpotlightLayoutOptions> = {
	margin: 12,
	gap: 14,
	padding: 6,
	maxBubbleWidth: 320,
	minSideBubbleWidth: 220,
	narrowBreakpoint: 560,
	arrowInset: 18,
};

function clamp(value: number, min: number, max: number): number {
	if (max < min) {
		return min;
	}
	return Math.min(Math.max(value, min), max);
}

/**
 * Computes where to draw the spotlight cut-out and its hint bubble so that
 * both stay inside the viewport. Prefers placing the bubble to the right of
 * the target on wide screens and above/below it on narrow (mobile) screens.
 */
export function computeSpotlightLayout(
	target: LayoutRect,
	bubbleHeight: number,
	viewport: ViewportSize,
	options: SpotlightLayoutOptions = {},
): SpotlightLayout {
	const opts = { ...DEFAULTS, ...options };

	const holeLeft = clamp(target.left - opts.padding, 0, viewport.width);
	const holeTop = clamp(target.top - opts.padding, 0, viewport.height);
	const holeRight = clamp(
		target.left + target.width + opts.padding,
		holeLeft,
		viewport.width,
	);
	const holeBottom = clamp(
		target.top + target.height + opts.padding,
		holeTop,
		viewport.height,
	);
	const hole: LayoutRect = {
		top: holeTop,
		left: holeLeft,
		width: holeRight - holeLeft,
		height: holeBottom - holeTop,
	};
	const holeCenterX = holeLeft + hole.width / 2;
	const holeCenterY = holeTop + hole.height / 2;

	const isNarrow = viewport.width < opts.narrowBreakpoint;
	const spaceRight = viewport.width - holeRight - opts.gap - opts.margin;

	if (!isNarrow && spaceRight >= opts.minSideBubbleWidth) {
		const width = Math.min(opts.maxBubbleWidth, spaceRight);
		const top = clamp(
			holeCenterY - bubbleHeight / 2,
			opts.margin,
			viewport.height - bubbleHeight - opts.margin,
		);
		return {
			hole,
			bubble: { top, left: holeRight + opts.gap, width },
			placement: 'right',
			arrowOffset: clamp(
				holeCenterY - top,
				opts.arrowInset,
				bubbleHeight - opts.arrowInset,
			),
		};
	}

	const width = Math.max(
		0,
		Math.min(opts.maxBubbleWidth, viewport.width - opts.margin * 2),
	);
	const left = clamp(
		holeCenterX - width / 2,
		opts.margin,
		viewport.width - width - opts.margin,
	);
	const spaceBelow = viewport.height - holeBottom - opts.gap - opts.margin;
	const spaceAbove = holeTop - opts.gap - opts.margin;
	const placeBelow = spaceBelow >= bubbleHeight || spaceBelow >= spaceAbove;
	const maxTop = viewport.height - bubbleHeight - opts.margin;
	const top = placeBelow
		? clamp(holeBottom + opts.gap, opts.margin, maxTop)
		: clamp(holeTop - opts.gap - bubbleHeight, opts.margin, maxTop);

	return {
		hole,
		bubble: { top, left, width },
		placement: placeBelow ? 'bottom' : 'top',
		arrowOffset: clamp(
			holeCenterX - left,
			opts.arrowInset,
			width - opts.arrowInset,
		),
	};
}

/**
 * Returns the smallest rectangle containing all given rects, optionally
 * clipped to a bounding rect. Returns null when there is nothing visible.
 */
export function unionRects(
	rects: readonly LayoutRect[],
	clipTo?: LayoutRect,
): LayoutRect | null {
	let top = Number.POSITIVE_INFINITY;
	let left = Number.POSITIVE_INFINITY;
	let right = Number.NEGATIVE_INFINITY;
	let bottom = Number.NEGATIVE_INFINITY;

	for (const rect of rects) {
		if (rect.width <= 0 || rect.height <= 0) {
			continue;
		}
		top = Math.min(top, rect.top);
		left = Math.min(left, rect.left);
		right = Math.max(right, rect.left + rect.width);
		bottom = Math.max(bottom, rect.top + rect.height);
	}

	if (!Number.isFinite(top)) {
		return null;
	}

	if (clipTo) {
		top = Math.max(top, clipTo.top);
		left = Math.max(left, clipTo.left);
		right = Math.min(right, clipTo.left + clipTo.width);
		bottom = Math.min(bottom, clipTo.top + clipTo.height);
		if (right <= left || bottom <= top) {
			return null;
		}
	}

	return { top, left, width: right - left, height: bottom - top };
}
