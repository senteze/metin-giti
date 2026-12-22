import { diffWords } from 'diff';
import { WorkspaceLeaf, setIcon } from 'obsidian';
import { t } from '../i18n';

export const CANVAS_OVERLAY_ACTIVE_CLASS = 'mg-canvas-diff-active';
export const CANVAS_OVERLAY_BAR_CLASS = 'mg-canvas-diff-bar';
export const CANVAS_DIFF_ADDED_CLASS = 'mg-canvas-diff-added';
export const CANVAS_DIFF_CHANGED_CLASS = 'mg-canvas-diff-changed';
export const CANVAS_DIFF_MOVED_CLASS = 'mg-canvas-diff-moved';
export const CANVAS_DIFF_FOCUSED_CLASS = 'mg-canvas-diff-focused';
export const CANVAS_DIFF_BADGE_CLASS = 'mg-canvas-diff-badge';
export const CANVAS_MENU_DIFF_BTN_CLASS = 'mg-canvas-menu-diff-btn';
export const CANVAS_GHOST_NODE_CLASS = 'mg-canvas-ghost-node';
export const CANVAS_DIFF_POPOVER_CLASS = 'mg-canvas-diff-popover';

const DEFAULT_OBSERVER_DEBOUNCE_MS = 80;
const WORD_DIFF_CHAR_LIMIT = 8000;
const POPOVER_DEFAULT_WIDTH = 340;
const POPOVER_DEFAULT_HEIGHT = 260;
const POPOVER_GAP_PX = 12;
const POPOVER_EDGE_MARGIN_PX = 12;
const POPOVER_TOP_CLEARANCE_PX = 64;
const FOCUS_SORT_ROW_BAND_PX = 80;

export type CanvasNodeType = 'text' | 'file' | 'link' | 'group';

export interface CanvasOverlayNodeBounds {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface CanvasOverlayNodeSnapshot extends CanvasOverlayNodeBounds {
	id: string;
	/** JSON Canvas 1.0 node type ('text' | 'file' | 'link' | 'group', or custom). */
	type?: string;
	/** Optional pre-resolved title/heading for UI headers and tooltips. */
	title?: string;
	/** Text body for text nodes (or descriptive summary for other node types). */
	text?: string;
	file?: string;
	url?: string;
	label?: string;
	color?: string;
	/** Optional raw JSON Canvas node payload forwarded to restore callbacks. */
	raw?: Record<string, unknown>;
}

export interface CanvasOverlayAddedNode {
	id: string;
	node: CanvasOverlayNodeSnapshot;
}

export interface CanvasOverlayChangedNode {
	id: string;
	oldNode: CanvasOverlayNodeSnapshot;
	newNode: CanvasOverlayNodeSnapshot;
	/** Optional precomputed old display text; falls back to extracting from oldNode. */
	oldText?: string;
	/** Optional precomputed new display text; falls back to extracting from newNode. */
	newText?: string;
	/** True when position/size also changed alongside content. */
	geometryChanged?: boolean;
}

export interface CanvasOverlayMovedNode {
	id: string;
	oldBounds: CanvasOverlayNodeBounds;
	newBounds: CanvasOverlayNodeBounds;
	title?: string;
}

export interface CanvasOverlayRemovedNode {
	id: string;
	oldNode: CanvasOverlayNodeSnapshot;
}

export interface CanvasOverlayDiffInput {
	/** Label of the compared snapshot (e.g. "v2" or "12.05.2026 14:20"). */
	versionLabel: string;
	/** Optional label for the live/current side (defaults to localized current version label). */
	currentLabel?: string;
	/** Optional display name of the canvas file. */
	fileName?: string;
	added: CanvasOverlayAddedNode[];
	changed: CanvasOverlayChangedNode[];
	removed: CanvasOverlayRemovedNode[];
	moved: CanvasOverlayMovedNode[];
}

export interface CanvasDiffOverlayCallbacks {
	/** Triggered when the user clicks "Revert to old text" inside a changed card's popover. */
	onRevertChangedNode?: (
		item: CanvasOverlayChangedNode,
	) => void | Promise<void>;
	/** Triggered when the user clicks "Restore card" on a removed ghost node. */
	onRestoreRemovedNode?: (
		item: CanvasOverlayRemovedNode,
	) => void | Promise<void>;
	/** Triggered once when the overlay is closed or destroyed. */
	onClose?: () => void;
}

export interface CanvasDiffOverlayOptions {
	/** Initial toggle state for showing position/size-only changes (default: false). */
	showMoved?: boolean;
	/** Debounce delay in ms for MutationObserver virtualization sync (default: 80). */
	observerDebounceMs?: number;
}

type NodeDiffKind = 'added' | 'changed' | 'moved';

export interface CanvasFocusTarget {
	id: string;
	kind: NodeDiffKind | 'removed';
	bounds: CanvasOverlayNodeBounds;
}

interface BoxRect {
	left: number;
	top: number;
	width: number;
	height: number;
}

interface CanvasBbox {
	minX: number;
	minY: number;
	maxX: number;
	maxY: number;
}

interface InternalCanvasRuntimeNode {
	id?: unknown;
	x?: unknown;
	y?: unknown;
	width?: unknown;
	height?: unknown;
	nodeEl?: unknown;
}

interface InternalCanvasRuntime {
	wrapperEl?: unknown;
	canvasEl?: unknown;
	nodes?: unknown;
	selection?: unknown;
	tx?: unknown;
	ty?: unknown;
	zoomToBbox?: (bbox: CanvasBbox) => unknown;
	panTo?: (x: number, y: number) => unknown;
	markViewportChanged?: () => unknown;
	requestFrame?: () => unknown;
}

interface ResolvedCanvasTarget {
	wrapperEl: HTMLElement;
	canvasLayerEl: HTMLElement;
	canvas: InternalCanvasRuntime | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isHtmlElement(value: unknown): value is HTMLElement {
	return (
		isRecord(value) &&
		typeof value.nodeType === 'number' &&
		value.nodeType === 1 &&
		typeof value.classList === 'object'
	);
}

/**
 * Extracts readable text content from a Canvas node snapshot across all JSON Canvas 1.0 types.
 */
export function extractCanvasNodeText(node: CanvasOverlayNodeSnapshot): string {
	if (typeof node.text === 'string') {
		return node.text;
	}
	if (typeof node.file === 'string' && node.file.length > 0) {
		return node.file;
	}
	if (typeof node.url === 'string' && node.url.length > 0) {
		return node.url;
	}
	if (typeof node.label === 'string' && node.label.length > 0) {
		return node.label;
	}
	return '';
}

/**
 * Derives a short display title for a Canvas node snapshot.
 */
export function extractCanvasNodeTitle(
	node: CanvasOverlayNodeSnapshot,
): string {
	if (typeof node.title === 'string' && node.title.trim().length > 0) {
		return node.title.trim();
	}
	if (typeof node.label === 'string' && node.label.trim().length > 0) {
		return node.label.trim();
	}
	if (typeof node.file === 'string' && node.file.trim().length > 0) {
		const parts = node.file.split('/');
		return parts[parts.length - 1] ?? node.file;
	}
	if (typeof node.url === 'string' && node.url.trim().length > 0) {
		return node.url.trim();
	}
	if (typeof node.text === 'string') {
		const firstLine = node.text
			.split(/\r?\n/)
			.map((line) => line.replace(/^#+\s*/, '').trim())
			.find((line) => line.length > 0);
		if (firstLine) {
			return firstLine.length > 60
				? `${firstLine.slice(0, 59)}…`
				: firstLine;
		}
	}
	return t('canvasOverlayUntitledCard');
}

/**
 * Builds a deterministic, spatially sorted list of navigable diff targets
 * (top-to-bottom in row bands, then left-to-right).
 */
export function buildCanvasFocusTargets(
	diff: CanvasOverlayDiffInput,
	showMoved: boolean,
): CanvasFocusTarget[] {
	const targets: CanvasFocusTarget[] = [];
	const seenIds = new Set<string>();

	for (const item of diff.changed) {
		if (seenIds.has(item.id)) {
			continue;
		}
		seenIds.add(item.id);
		targets.push({
			id: item.id,
			kind: 'changed',
			bounds: {
				x: item.newNode.x,
				y: item.newNode.y,
				width: item.newNode.width,
				height: item.newNode.height,
			},
		});
	}

	for (const item of diff.removed) {
		if (seenIds.has(item.id)) {
			continue;
		}
		seenIds.add(item.id);
		targets.push({
			id: item.id,
			kind: 'removed',
			bounds: {
				x: item.oldNode.x,
				y: item.oldNode.y,
				width: item.oldNode.width,
				height: item.oldNode.height,
			},
		});
	}

	for (const item of diff.added) {
		if (seenIds.has(item.id)) {
			continue;
		}
		seenIds.add(item.id);
		targets.push({
			id: item.id,
			kind: 'added',
			bounds: {
				x: item.node.x,
				y: item.node.y,
				width: item.node.width,
				height: item.node.height,
			},
		});
	}

	if (showMoved) {
		for (const item of diff.moved) {
			if (seenIds.has(item.id)) {
				continue;
			}
			seenIds.add(item.id);
			targets.push({
				id: item.id,
				kind: 'moved',
				bounds: {
					x: item.newBounds.x,
					y: item.newBounds.y,
					width: item.newBounds.width,
					height: item.newBounds.height,
				},
			});
		}
	}

	targets.sort((a, b) => {
		const rowA = Math.round(a.bounds.y / FOCUS_SORT_ROW_BAND_PX);
		const rowB = Math.round(b.bounds.y / FOCUS_SORT_ROW_BAND_PX);
		if (rowA !== rowB) {
			return rowA - rowB;
		}
		if (a.bounds.x !== b.bounds.x) {
			return a.bounds.x - b.bounds.x;
		}
		return a.id.localeCompare(b.id);
	});

	return targets;
}

/**
 * Computes screen-space coordinates for the changed-card popover relative to the
 * Canvas wrapper container, keeping the popover visible inside the viewport.
 */
export function computeCanvasPopoverPosition(
	anchor: BoxRect,
	container: BoxRect,
	popoverSize: { width: number; height: number },
	topClearancePx = POPOVER_TOP_CLEARANCE_PX,
): { left: number; top: number } {
	const relLeft = anchor.left - container.left;
	const relTop = anchor.top - container.top;
	const relRight = relLeft + anchor.width;
	const relBottom = relTop + anchor.height;

	const maxLeft = Math.max(
		POPOVER_EDGE_MARGIN_PX,
		container.width - popoverSize.width - POPOVER_EDGE_MARGIN_PX,
	);
	const minTop = Math.min(
		Math.max(POPOVER_TOP_CLEARANCE_PX, topClearancePx),
		Math.max(
			POPOVER_EDGE_MARGIN_PX,
			container.height - popoverSize.height - POPOVER_EDGE_MARGIN_PX,
		),
	);
	const maxTop = Math.max(
		minTop,
		container.height - popoverSize.height - POPOVER_EDGE_MARGIN_PX,
	);

	let left: number;
	let top: number;

	// Prefer placing to the right of the card, then left, then below/above.
	if (relRight + POPOVER_GAP_PX + popoverSize.width <= container.width - POPOVER_EDGE_MARGIN_PX) {
		left = relRight + POPOVER_GAP_PX;
		top = relTop;
	} else if (relLeft - POPOVER_GAP_PX - popoverSize.width >= POPOVER_EDGE_MARGIN_PX) {
		left = relLeft - POPOVER_GAP_PX - popoverSize.width;
		top = relTop;
	} else {
		left = relLeft + (anchor.width - popoverSize.width) / 2;
		const fitsBelow =
			relBottom + POPOVER_GAP_PX + popoverSize.height <=
			container.height - POPOVER_EDGE_MARGIN_PX;
		top = fitsBelow
			? relBottom + POPOVER_GAP_PX
			: relTop - POPOVER_GAP_PX - popoverSize.height;
	}

	return {
		left: Math.round(Math.min(maxLeft, Math.max(POPOVER_EDGE_MARGIN_PX, left))),
		top: Math.round(Math.min(maxTop, Math.max(minTop, top))),
	};
}

function stopCanvasPointerPropagation(
	el: HTMLElement,
	includeWheel = false,
): void {
	const stop = (evt: Event) => {
		evt.stopPropagation();
	};
	el.addEventListener('pointerdown', stop);
	el.addEventListener('mousedown', stop);
	el.addEventListener('dblclick', stop);
	if (includeWheel) {
		el.addEventListener('wheel', stop, { passive: true });
	}
}

function isOverlayOwnedElement(node: Node): boolean {
	if (!isHtmlElement(node)) {
		return false;
	}
	if (
		node.classList.contains(CANVAS_GHOST_NODE_CLASS) ||
		node.classList.contains(CANVAS_DIFF_BADGE_CLASS) ||
		node.classList.contains(CANVAS_DIFF_POPOVER_CLASS) ||
		node.classList.contains(CANVAS_OVERLAY_BAR_CLASS)
	) {
		return true;
	}
	return Boolean(
		node.closest?.(
			`.${CANVAS_GHOST_NODE_CLASS}, .${CANVAS_DIFF_BADGE_CLASS}, .${CANVAS_DIFF_POPOVER_CLASS}, .${CANVAS_OVERLAY_BAR_CLASS}`,
		),
	);
}

function hasRelevantCanvasMutation(mutations: MutationRecord[]): boolean {
	for (const mutation of mutations) {
		if (mutation.type !== 'childList') {
			continue;
		}
		if (isOverlayOwnedElement(mutation.target)) {
			continue;
		}
		const changedNodes = [
			...Array.from(mutation.addedNodes),
			...Array.from(mutation.removedNodes),
		];
		for (const node of changedNodes) {
			if (!isHtmlElement(node) || isOverlayOwnedElement(node)) {
				continue;
			}
			if (
				node.classList.contains('canvas-node') ||
				node.querySelector('.canvas-node') !== null
			) {
				return true;
			}
		}
	}
	return false;
}

function resolveCanvasTarget(leaf: WorkspaceLeaf): ResolvedCanvasTarget | null {
	try {
		if (!leaf || !isRecord(leaf)) {
			return null;
		}
		const view: unknown = (leaf as { view?: unknown }).view;
		if (!isRecord(view)) {
			return null;
		}
		const getViewType = view.getViewType;
		if (typeof getViewType !== 'function' || getViewType.call(view) !== 'canvas') {
			return null;
		}

		const rawCanvas = view.canvas;
		const canvas: InternalCanvasRuntime | null = isRecord(rawCanvas)
			? rawCanvas
			: null;

		const containerCandidate = isHtmlElement(view.containerEl)
			? view.containerEl
			: isHtmlElement(view.contentEl)
				? view.contentEl
				: null;

		let wrapperEl: HTMLElement | null = null;
		if (canvas && isHtmlElement(canvas.wrapperEl)) {
			wrapperEl = canvas.wrapperEl;
		} else if (containerCandidate) {
			wrapperEl =
				containerCandidate.querySelector<HTMLElement>('.canvas-wrapper');
		}

		if (!wrapperEl || !wrapperEl.isConnected) {
			return null;
		}

		let canvasLayerEl: HTMLElement | null = null;
		if (canvas && isHtmlElement(canvas.canvasEl)) {
			canvasLayerEl = canvas.canvasEl;
		} else {
			canvasLayerEl = wrapperEl.querySelector<HTMLElement>('.canvas');
		}

		if (!canvasLayerEl || !canvasLayerEl.isConnected) {
			return null;
		}

		return {
			wrapperEl,
			canvasLayerEl,
			canvas,
		};
	} catch {
		return null;
	}
}

function collectLiveNodeElements(
	target: ResolvedCanvasTarget,
): Map<string, HTMLElement> {
	const nodeElements = new Map<string, HTMLElement>();

	try {
		const nodesMap = target.canvas?.nodes;
		if (nodesMap instanceof Map) {
			for (const [key, rawNode] of nodesMap.entries()) {
				if (typeof key !== 'string' || !isRecord(rawNode)) {
					continue;
				}
				const node = rawNode as InternalCanvasRuntimeNode;
				if (isHtmlElement(node.nodeEl) && node.nodeEl.isConnected) {
					nodeElements.set(key, node.nodeEl);
				}
			}
		}
	} catch {
		// Fall through to DOM attribute fallback.
	}

	const domNodes = target.canvasLayerEl.querySelectorAll<HTMLElement>(
		'.canvas-node[data-node-id]',
	);
	for (const el of Array.from(domNodes)) {
		const id = el.getAttribute('data-node-id');
		if (id && !nodeElements.has(id)) {
			nodeElements.set(id, el);
		}
	}

	return nodeElements;
}

function resolveRuntimeBounds(
	target: ResolvedCanvasTarget,
	nodeId: string,
	fallback: CanvasOverlayNodeBounds,
): CanvasOverlayNodeBounds {
	try {
		const nodesMap = target.canvas?.nodes;
		if (nodesMap instanceof Map) {
			const rawNode: unknown = nodesMap.get(nodeId);
			if (isRecord(rawNode)) {
				const node = rawNode as InternalCanvasRuntimeNode;
				if (
					typeof node.x === 'number' &&
					typeof node.y === 'number' &&
					typeof node.width === 'number' &&
					typeof node.height === 'number'
				) {
					return {
						x: node.x,
						y: node.y,
						width: node.width,
						height: node.height,
					};
				}
			}
		}
	} catch {
		// Ignore runtime mismatch and use snapshot bounds.
	}
	return fallback;
}

function focusCanvasBounds(
	target: ResolvedCanvasTarget,
	bounds: CanvasOverlayNodeBounds,
	fallbackEl?: HTMLElement | null,
): void {
	const canvas = target.canvas;
	const pad = Math.max(
		180,
		Math.min(320, Math.max(bounds.width, bounds.height) * 0.6),
	);

	try {
		if (canvas && typeof canvas.zoomToBbox === 'function') {
			canvas.zoomToBbox({
				minX: bounds.x - pad,
				minY: bounds.y - pad,
				maxX: bounds.x + bounds.width + pad,
				maxY: bounds.y + bounds.height + pad,
			});
			return;
		}
	} catch {
		// Try fallback navigation methods below.
	}

	const centerX = bounds.x + bounds.width / 2;
	const centerY = bounds.y + bounds.height / 2;

	try {
		if (canvas && typeof canvas.panTo === 'function') {
			canvas.panTo(centerX, centerY);
			return;
		}
	} catch {
		// Try direct viewport mutation fallback below.
	}

	try {
		if (
			canvas &&
			typeof canvas.tx === 'number' &&
			typeof canvas.ty === 'number'
		) {
			canvas.tx = centerX;
			canvas.ty = centerY;
			if (typeof canvas.markViewportChanged === 'function') {
				canvas.markViewportChanged();
			} else if (typeof canvas.requestFrame === 'function') {
				canvas.requestFrame();
			}
			return;
		}
	} catch {
		// Final DOM fallback below.
	}

	if (fallbackEl && typeof fallbackEl.scrollIntoView === 'function') {
		fallbackEl.scrollIntoView({
			behavior: 'smooth',
			block: 'center',
			inline: 'center',
		});
	}
}

function getGhostNodeIcon(type?: string): string {
	switch (type) {
		case 'file':
			return 'file-text';
		case 'link':
			return 'globe';
		case 'group':
			return 'box-select';
		default:
			return 'sticky-note';
	}
}

/**
 * Read-only, inline visual diff overlay that attaches defensively to an open
 * Obsidian Canvas leaf without modifying the underlying `.canvas` file.
 *
 * Removing or destroying the overlay leaves zero residual DOM nodes, classes,
 * observers, or listeners behind.
 */
export class CanvasDiffOverlay {
	private readonly leaf: WorkspaceLeaf;
	private readonly callbacks: CanvasDiffOverlayCallbacks;
	private readonly observerDebounceMs: number;

	private diff: CanvasOverlayDiffInput;
	private showMoved: boolean;

	private target: ResolvedCanvasTarget | null = null;
	private attached = false;
	private destroyed = false;
	private closeNotified = false;

	private addedById: Map<string, CanvasOverlayAddedNode> = new Map();
	private changedById: Map<string, CanvasOverlayChangedNode> = new Map();
	private movedById: Map<string, CanvasOverlayMovedNode> = new Map();
	private removedById: Map<string, CanvasOverlayRemovedNode> = new Map();

	private barEl: HTMLElement | null = null;
	private navCountEl: HTMLElement | null = null;
	private prevBtnEl: HTMLButtonElement | null = null;
	private nextBtnEl: HTMLButtonElement | null = null;
	private movedCheckboxEl: HTMLInputElement | null = null;
	private popoverEl: HTMLElement | null = null;
	private popoverNodeId: string | null = null;

	private ghostElements: Map<string, HTMLElement> = new Map();
	private decoratedNodeEls: Set<HTMLElement> = new Set();

	private focusTargets: CanvasFocusTarget[] = [];
	private focusIndex = -1;
	private focusedNodeId: string | null = null;

	private mutationObserver: MutationObserver | null = null;
	private menuObserver: MutationObserver | null = null;
	private syncDebounceTimer: number | null = null;
	private syncRafId: number | null = null;
	private popoverRafId: number | null = null;
	private postPanTimers: number[] = [];
	private cleanupFns: Array<() => void> = [];

	constructor(
		leaf: WorkspaceLeaf,
		diff: CanvasOverlayDiffInput,
		callbacks: CanvasDiffOverlayCallbacks = {},
		options: CanvasDiffOverlayOptions = {},
	) {
		this.leaf = leaf;
		this.diff = diff;
		this.callbacks = callbacks;
		this.showMoved = options.showMoved ?? false;
		this.observerDebounceMs = Math.max(
			16,
			options.observerDebounceMs ?? DEFAULT_OBSERVER_DEBOUNCE_MS,
		);
		this.indexDiffData();
		this.attach();
	}

	/**
	 * Attempts to attach the overlay to the Canvas leaf. Idempotent and safe:
	 * returns false without throwing if Obsidian's internal DOM is unavailable.
	 */
	attach(): boolean {
		if (this.destroyed) {
			return false;
		}
		if (this.isAttached()) {
			return true;
		}

		const resolved = resolveCanvasTarget(this.leaf);
		if (!resolved) {
			this.attached = false;
			this.target = null;
			return false;
		}

		this.target = resolved;
		this.attached = true;
		resolved.wrapperEl.addClass(CANVAS_OVERLAY_ACTIVE_CLASS);

		this.renderTopBar();
		this.renderGhostNodes();
		this.syncNodeDecorations();
		this.syncCanvasMenuAction();
		this.attachListenersAndObserver();
		return true;
	}

	/**
	 * Returns true only while the overlay is actively attached to a connected Canvas DOM.
	 */
	isAttached(): boolean {
		return Boolean(
			this.attached &&
				!this.destroyed &&
				this.target &&
				this.target.wrapperEl.isConnected &&
				this.target.canvasLayerEl.isConnected,
		);
	}

	/**
	 * Replaces the displayed diff data in place (e.g. after restoring a card or reverting text).
	 */
	update(diff: CanvasOverlayDiffInput): void {
		if (this.destroyed) {
			return;
		}
		this.diff = diff;
		this.indexDiffData();

		if (!this.isAttached()) {
			return;
		}

		if (this.popoverNodeId && !this.changedById.has(this.popoverNodeId)) {
			this.closePopover();
		} else if (this.popoverNodeId) {
			this.openChangedPopover(this.popoverNodeId);
		}

		this.renderTopBar();
		this.renderGhostNodes();
		this.syncNodeDecorations();
	}

	/**
	 * Shows or hides dashed borders on cards whose position/size changed without content changes.
	 */
	setShowMoved(show: boolean): void {
		if (this.showMoved === show) {
			return;
		}
		this.showMoved = show;
		this.rebuildFocusTargets();
		if (this.movedCheckboxEl) {
			this.movedCheckboxEl.checked = show;
		}
		if (this.isAttached()) {
			this.updateNavControls();
			this.syncNodeDecorations();
		}
	}

	/**
	 * Re-synchronizes card highlights with currently mounted `.canvas-node` DOM nodes.
	 */
	refresh(): void {
		if (!this.isAttached()) {
			return;
		}
		this.syncNodeDecorations();
		this.schedulePopoverReposition();
	}

	/**
	 * Pans/centers the Canvas on the next diff card (wrapping around).
	 */
	focusNext(): void {
		this.stepFocus(1);
	}

	/**
	 * Pans/centers the Canvas on the previous diff card (wrapping around).
	 */
	focusPrevious(): void {
		this.stepFocus(-1);
	}

	/**
	 * Pans/centers the Canvas on a specific diff node by ID if present in the active diff.
	 */
	focusNode(nodeId: string): boolean {
		if (!this.isAttached()) {
			return false;
		}
		const idx = this.focusTargets.findIndex((item) => item.id === nodeId);
		if (idx < 0) {
			return false;
		}
		this.focusIndex = idx;
		this.applyFocusAtCurrentIndex();
		return true;
	}

	/**
	 * Opens the old/new text comparison popover next to a changed card.
	 */
	openChangedPopover(nodeId: string): void {
		if (!this.isAttached() || !this.target) {
			return;
		}
		const item = this.changedById.get(nodeId);
		if (!item) {
			return;
		}

		this.closePopover();
		this.popoverNodeId = nodeId;

		const wrapperEl = this.target.wrapperEl;
		const popoverEl = wrapperEl.createDiv({
			cls: CANVAS_DIFF_POPOVER_CLASS,
			attr: {
				role: 'dialog',
				'aria-label': extractCanvasNodeTitle(item.newNode),
			},
		});
		this.popoverEl = popoverEl;
		stopCanvasPointerPropagation(popoverEl, true);

		const headerEl = popoverEl.createDiv({
			cls: 'mg-canvas-diff-popover-header',
		});
		const titleWrapEl = headerEl.createDiv({
			cls: 'mg-canvas-diff-popover-title-wrap',
		});
		const iconEl = titleWrapEl.createSpan({
			cls: 'mg-canvas-diff-popover-icon',
		});
		setIcon(iconEl, 'file-diff');
		titleWrapEl.createSpan({
			cls: 'mg-canvas-diff-popover-title',
			text: extractCanvasNodeTitle(item.newNode),
		});

		const closeBtn = headerEl.createEl('button', {
			cls: 'clickable-icon mg-canvas-diff-popover-close',
			attr: {
				type: 'button',
				'aria-label': t('canvasOverlayClose'),
			},
		});
		setIcon(closeBtn, 'x');
		closeBtn.addEventListener('click', (evt) => {
			evt.stopPropagation();
			this.closePopover();
		});

		const bodyEl = popoverEl.createDiv({
			cls: 'mg-canvas-diff-popover-body',
		});

		const oldText =
			item.oldText !== undefined
				? item.oldText
				: extractCanvasNodeText(item.oldNode);
		const newText =
			item.newText !== undefined
				? item.newText
				: extractCanvasNodeText(item.newNode);
		const currentLabel =
			this.diff.currentLabel ?? t('labelCurrentVersion');

		this.renderPopoverPane(
			bodyEl,
			'old',
			t('canvasOverlayPopoverOldLabel', { label: this.diff.versionLabel }),
			oldText,
			newText,
		);
		this.renderPopoverPane(
			bodyEl,
			'new',
			t('canvasOverlayPopoverNewLabel', { label: currentLabel }),
			oldText,
			newText,
		);

		if (this.callbacks.onRevertChangedNode) {
			const actionsEl = popoverEl.createDiv({
				cls: 'mg-canvas-diff-popover-actions',
			});
			const revertBtn = actionsEl.createEl('button', {
				cls: 'mod-cta mg-canvas-diff-revert-btn',
				attr: { type: 'button' },
			});
			const revertIcon = revertBtn.createSpan({ cls: 'mg-btn-icon' });
			setIcon(revertIcon, 'rotate-ccw');
			revertBtn.createSpan({ text: t('canvasOverlayRevertText') });

			revertBtn.addEventListener('click', (evt) => {
				evt.stopPropagation();
				const handler = this.callbacks.onRevertChangedNode;
				if (!handler || revertBtn.disabled) {
					return;
				}
				revertBtn.disabled = true;
				void Promise.resolve(handler(item))
					.then(() => {
						if (!this.destroyed && this.popoverNodeId === nodeId) {
							this.closePopover();
						}
					})
					.catch(() => {
						if (revertBtn.isConnected) {
							revertBtn.disabled = false;
						}
					});
			});
		}

		this.repositionPopover();
	}

	/**
	 * Closes the changed-card popover if open.
	 */
	closePopover(): void {
		const win = this.getWindow();
		if (this.popoverRafId !== null && win) {
			win.cancelAnimationFrame(this.popoverRafId);
			this.popoverRafId = null;
		}
		this.popoverEl?.remove();
		this.popoverEl = null;
		this.popoverNodeId = null;
	}

	/**
	 * Completely removes all overlay DOM nodes, CSS classes, observers, timers, and listeners.
	 */
	destroy(): void {
		if (this.destroyed) {
			return;
		}
		this.destroyed = true;
		this.attached = false;

		const win = this.getWindow();

		if (this.syncDebounceTimer !== null) {
			win?.clearTimeout(this.syncDebounceTimer);
			this.syncDebounceTimer = null;
		}
		if (this.syncRafId !== null) {
			win?.cancelAnimationFrame(this.syncRafId);
			this.syncRafId = null;
		}
		if (this.popoverRafId !== null) {
			win?.cancelAnimationFrame(this.popoverRafId);
			this.popoverRafId = null;
		}
		for (const timerId of this.postPanTimers) {
			win?.clearTimeout(timerId);
		}
		this.postPanTimers = [];

		this.mutationObserver?.disconnect();
		this.mutationObserver = null;
		this.menuObserver?.disconnect();
		this.menuObserver = null;

		for (const cleanup of this.cleanupFns) {
			cleanup();
		}
		this.cleanupFns = [];

		this.closePopover();
		this.clearCanvasMenuAction();
		this.clearGhostNodes();
		this.clearAllNodeDecorations();

		this.barEl?.remove();
		this.barEl = null;
		this.navCountEl = null;
		this.prevBtnEl = null;
		this.nextBtnEl = null;
		this.movedCheckboxEl = null;

		if (this.target) {
			this.target.wrapperEl.removeClass(CANVAS_OVERLAY_ACTIVE_CLASS);
		}
		this.target = null;
		this.focusedNodeId = null;
		this.focusIndex = -1;

		this.notifyClosed();
	}

	private indexDiffData(): void {
		this.addedById.clear();
		this.changedById.clear();
		this.movedById.clear();
		this.removedById.clear();

		for (const item of this.diff.added) {
			this.addedById.set(item.id, item);
		}
		for (const item of this.diff.changed) {
			this.changedById.set(item.id, item);
		}
		for (const item of this.diff.moved) {
			// Content changes take visual precedence if a node appears in both lists.
			if (!this.changedById.has(item.id) && !this.addedById.has(item.id)) {
				this.movedById.set(item.id, item);
			}
		}
		for (const item of this.diff.removed) {
			this.removedById.set(item.id, item);
		}

		this.rebuildFocusTargets();
	}

	private rebuildFocusTargets(): void {
		const previousId = this.focusedNodeId;
		this.focusTargets = buildCanvasFocusTargets(this.diff, this.showMoved);
		if (previousId) {
			const nextIdx = this.focusTargets.findIndex(
				(item) => item.id === previousId,
			);
			this.focusIndex = nextIdx;
			if (nextIdx < 0) {
				this.focusedNodeId = null;
			}
		} else {
			this.focusIndex = -1;
		}
	}

	private renderTopBar(): void {
		if (!this.target) {
			return;
		}
		this.barEl?.remove();

		const barEl = this.target.wrapperEl.createDiv({
			cls: CANVAS_OVERLAY_BAR_CLASS,
			attr: {
				role: 'region',
				'aria-label': t('canvasOverlayComparing', {
					label: this.diff.versionLabel,
				}),
			},
		});
		this.barEl = barEl;
		stopCanvasPointerPropagation(barEl, true);

		const infoEl = barEl.createDiv({ cls: 'mg-canvas-diff-bar-info' });
		const iconEl = infoEl.createSpan({ cls: 'mg-canvas-diff-bar-icon' });
		setIcon(iconEl, 'git-compare');

		infoEl.createSpan({
			cls: 'mg-canvas-diff-bar-label',
			text: t('canvasOverlayComparing', {
				label: this.diff.versionLabel,
			}),
		});

		const statsEl = infoEl.createDiv({ cls: 'mg-canvas-diff-bar-stats' });
		const changedCount = this.changedById.size;
		const removedCount = this.removedById.size;
		const addedCount = this.addedById.size;
		const movedCount = this.movedById.size;

		if (
			changedCount === 0 &&
			removedCount === 0 &&
			addedCount === 0 &&
			movedCount === 0
		) {
			statsEl.createSpan({
				cls: 'mg-canvas-diff-stat mg-canvas-diff-stat-empty',
				text: t('canvasOverlayNoDifferences'),
			});
		} else {
			statsEl.createSpan({
				cls: 'mg-canvas-diff-stat mg-canvas-diff-stat-changed',
				text: t('diffStatChanged', { count: changedCount }),
			});
			statsEl.createSpan({
				cls: 'mg-canvas-diff-stat mg-canvas-diff-stat-removed',
				text: t('diffStatRemoved', { count: removedCount }),
			});
			statsEl.createSpan({
				cls: 'mg-canvas-diff-stat mg-canvas-diff-stat-added',
				text: t('diffStatAdded', { count: addedCount }),
			});
			if (movedCount > 0) {
				statsEl.createSpan({
					cls: 'mg-canvas-diff-stat mg-canvas-diff-stat-moved',
					text: t('canvasOverlayStatMoved', { count: movedCount }),
				});
			}
		}

		const controlsEl = barEl.createDiv({
			cls: 'mg-canvas-diff-bar-controls',
		});

		// Navigation cluster (◀ 1 / N ▶)
		const navEl = controlsEl.createDiv({ cls: 'mg-canvas-diff-nav' });
		const prevBtn = navEl.createEl('button', {
			cls: 'clickable-icon mg-canvas-diff-nav-btn',
			attr: {
				type: 'button',
				'aria-label': t('canvasOverlayPrevDiff'),
				title: t('canvasOverlayPrevDiff'),
			},
		});
		setIcon(prevBtn, 'chevron-left');
		prevBtn.addEventListener('click', (evt) => {
			evt.stopPropagation();
			this.focusPrevious();
		});
		this.prevBtnEl = prevBtn;

		this.navCountEl = navEl.createSpan({
			cls: 'mg-canvas-diff-nav-count',
		});

		const nextBtn = navEl.createEl('button', {
			cls: 'clickable-icon mg-canvas-diff-nav-btn',
			attr: {
				type: 'button',
				'aria-label': t('canvasOverlayNextDiff'),
				title: t('canvasOverlayNextDiff'),
			},
		});
		setIcon(nextBtn, 'chevron-right');
		nextBtn.addEventListener('click', (evt) => {
			evt.stopPropagation();
			this.focusNext();
		});
		this.nextBtnEl = nextBtn;

		this.updateNavControls();

		// Toggle for position/size changes
		const movedLabelEl = controlsEl.createEl('label', {
			cls: 'mg-canvas-diff-moved-toggle',
		});
		const movedCheckbox = movedLabelEl.createEl('input', {
			cls: 'mg-canvas-diff-moved-checkbox',
			attr: { type: 'checkbox' },
		});
		movedCheckbox.checked = this.showMoved;
		movedCheckbox.addEventListener('change', () => {
			this.setShowMoved(movedCheckbox.checked);
		});
		this.movedCheckboxEl = movedCheckbox;
		movedLabelEl.createSpan({
			cls: 'mg-canvas-diff-moved-text',
			text: t('canvasOverlayShowMoved'),
		});

		// Close button
		const closeBtn = controlsEl.createEl('button', {
			cls: 'mg-canvas-diff-close-btn',
			attr: {
				type: 'button',
				title: t('canvasOverlayCloseTooltip'),
				'aria-label': t('canvasOverlayCloseTooltip'),
			},
		});
		const closeIconEl = closeBtn.createSpan({ cls: 'mg-btn-icon' });
		setIcon(closeIconEl, 'x');
		closeBtn.createSpan({ text: t('canvasOverlayClose') });
		closeBtn.addEventListener('click', (evt) => {
			evt.stopPropagation();
			this.destroy();
		});
	}

	private updateNavControls(): void {
		const total = this.focusTargets.length;
		const current = this.focusIndex >= 0 ? this.focusIndex + 1 : 0;
		if (this.navCountEl) {
			this.navCountEl.setText(
				t('canvasOverlayNavCounter', { current, total }),
			);
		}
		const disabled = total === 0;
		if (this.prevBtnEl) {
			this.prevBtnEl.disabled = disabled;
		}
		if (this.nextBtnEl) {
			this.nextBtnEl.disabled = disabled;
		}
	}

	private renderGhostNodes(): void {
		this.clearGhostNodes();
		if (!this.target) {
			return;
		}

		for (const item of this.removedById.values()) {
			const oldNode = item.oldNode;
			const isGroup = oldNode.type === 'group';
			const ghostEl = this.target.canvasLayerEl.createDiv({
				cls: isGroup
					? `${CANVAS_GHOST_NODE_CLASS} mg-canvas-ghost-node-group`
					: CANVAS_GHOST_NODE_CLASS,
				attr: {
					'data-mg-ghost-id': item.id,
				},
			});

			ghostEl.setCssProps({
				'--mg-ghost-x': `${oldNode.x}px`,
				'--mg-ghost-y': `${oldNode.y}px`,
				'--mg-ghost-w': `${Math.max(120, oldNode.width)}px`,
				'--mg-ghost-h': `${Math.max(60, oldNode.height)}px`,
			});

			if (this.focusedNodeId === item.id) {
				ghostEl.addClass(CANVAS_DIFF_FOCUSED_CLASS);
			}

			const headerEl = ghostEl.createDiv({
				cls: 'mg-canvas-ghost-node-header',
			});
			stopCanvasPointerPropagation(headerEl);

			const badgeWrapEl = headerEl.createDiv({
				cls: 'mg-canvas-ghost-node-title-wrap',
			});
			const typeIconEl = badgeWrapEl.createSpan({
				cls: 'mg-canvas-ghost-node-icon',
			});
			setIcon(typeIconEl, getGhostNodeIcon(oldNode.type));
			badgeWrapEl.createSpan({
				cls: 'mg-canvas-ghost-node-badge',
				text: t('canvasOverlayBadgeRemoved'),
			});

			if (this.callbacks.onRestoreRemovedNode) {
				const restoreBtn = headerEl.createEl('button', {
					cls: 'mg-canvas-ghost-restore-btn',
					attr: { type: 'button' },
				});
				const restoreIcon = restoreBtn.createSpan({
					cls: 'mg-btn-icon',
				});
				setIcon(restoreIcon, 'rotate-ccw');
				restoreBtn.createSpan({ text: t('canvasOverlayRestoreCard') });
				stopCanvasPointerPropagation(restoreBtn);

				restoreBtn.addEventListener('click', (evt) => {
					evt.stopPropagation();
					const handler = this.callbacks.onRestoreRemovedNode;
					if (!handler || restoreBtn.disabled) {
						return;
					}
					restoreBtn.disabled = true;
					void Promise.resolve(handler(item)).catch(() => {
						if (restoreBtn.isConnected) {
							restoreBtn.disabled = false;
						}
					});
				});
			}

			const bodyEl = ghostEl.createDiv({
				cls: 'mg-canvas-ghost-node-body',
			});
			const title = extractCanvasNodeTitle(oldNode);
			const text = extractCanvasNodeText(oldNode);
			if (isGroup) {
				bodyEl.createDiv({
					cls: 'mg-canvas-ghost-node-title',
					text: title,
				});
			} else if (text.trim().length > 0) {
				bodyEl.createDiv({
					cls: 'mg-canvas-ghost-node-preview',
					text,
				});
			} else {
				bodyEl.createDiv({
					cls: 'mg-canvas-ghost-node-title',
					text: title,
				});
			}

			this.ghostElements.set(item.id, ghostEl);
		}
	}

	private clearGhostNodes(): void {
		for (const el of this.ghostElements.values()) {
			el.remove();
		}
		this.ghostElements.clear();
		if (this.target) {
			const strayGhosts = this.target.canvasLayerEl.querySelectorAll(
				`.${CANVAS_GHOST_NODE_CLASS}`,
			);
			for (const el of Array.from(strayGhosts)) {
				el.remove();
			}
		}
	}

	private syncNodeDecorations(): void {
		if (!this.target) {
			return;
		}
		const liveNodes = collectLiveNodeElements(this.target);
		const seenElements = new Set<HTMLElement>();

		for (const [nodeId, nodeEl] of liveNodes.entries()) {
			const kind = this.resolveNodeDiffKind(nodeId);
			const isFocused = this.focusedNodeId === nodeId;

			if (!kind && !isFocused) {
				if (this.decoratedNodeEls.has(nodeEl)) {
					this.stripNodeDecoration(nodeEl);
					this.decoratedNodeEls.delete(nodeEl);
				}
				continue;
			}

			seenElements.add(nodeEl);
			this.decoratedNodeEls.add(nodeEl);
			this.applyNodeDecoration(nodeEl, nodeId, kind, isFocused);
		}

		// Clean up previously decorated elements that are no longer matched or were unmounted.
		for (const nodeEl of Array.from(this.decoratedNodeEls)) {
			if (!nodeEl.isConnected) {
				this.decoratedNodeEls.delete(nodeEl);
				continue;
			}
			if (!seenElements.has(nodeEl)) {
				this.stripNodeDecoration(nodeEl);
				this.decoratedNodeEls.delete(nodeEl);
			}
		}

		// Sync focus highlight on ghost nodes.
		for (const [ghostId, ghostEl] of this.ghostElements.entries()) {
			ghostEl.toggleClass(
				CANVAS_DIFF_FOCUSED_CLASS,
				this.focusedNodeId === ghostId,
			);
		}
	}

	private resolveNodeDiffKind(nodeId: string): NodeDiffKind | null {
		if (this.changedById.has(nodeId)) {
			return 'changed';
		}
		if (this.addedById.has(nodeId)) {
			return 'added';
		}
		if (this.showMoved && this.movedById.has(nodeId)) {
			return 'moved';
		}
		return null;
	}

	private applyNodeDecoration(
		nodeEl: HTMLElement,
		_nodeId: string,
		kind: NodeDiffKind | null,
		isFocused: boolean,
	): void {
		nodeEl.toggleClass(CANVAS_DIFF_ADDED_CLASS, kind === 'added');
		nodeEl.toggleClass(CANVAS_DIFF_CHANGED_CLASS, kind === 'changed');
		nodeEl.toggleClass(CANVAS_DIFF_MOVED_CLASS, kind === 'moved');
		nodeEl.toggleClass(CANVAS_DIFF_FOCUSED_CLASS, isFocused);

		// Keep cards visually clean (no floating corner badges on live cards).
		const existingBadges = nodeEl.querySelectorAll(
			`:scope > .${CANVAS_DIFF_BADGE_CLASS}`,
		);
		for (const badge of Array.from(existingBadges)) {
			badge.remove();
		}
	}

	/**
	 * Injects a native-looking diff button into Obsidian's floating `.canvas-menu`
	 * toolbar whenever a single changed card is selected on the Canvas.
	 */
	syncCanvasMenuAction(): void {
		if (!this.target || this.destroyed) {
			return;
		}
		const menuEl =
			this.target.wrapperEl.querySelector<HTMLElement>('.canvas-menu');
		if (!menuEl) {
			return;
		}

		const selectedChangedId = this.resolveSelectedChangedNodeId();
		const existingBtn = menuEl.querySelector<HTMLButtonElement>(
			`.${CANVAS_MENU_DIFF_BTN_CLASS}`,
		);

		if (!selectedChangedId) {
			existingBtn?.remove();
			return;
		}

		if (
			existingBtn &&
			existingBtn.getAttribute('data-mg-node-id') === selectedChangedId
		) {
			return;
		}

		existingBtn?.remove();

		const diffBtn = menuEl.createEl('button', {
			cls: `clickable-icon ${CANVAS_MENU_DIFF_BTN_CLASS}`,
			attr: {
				type: 'button',
				'data-mg-node-id': selectedChangedId,
				'aria-label': t('canvasOverlayBadgeChangedTooltip'),
				title: t('canvasOverlayBadgeChangedTooltip'),
			},
		});
		setIcon(diffBtn, 'file-diff');
		stopCanvasPointerPropagation(diffBtn);
		diffBtn.addEventListener('click', (evt) => {
			evt.stopPropagation();
			if (this.popoverNodeId === selectedChangedId) {
				this.closePopover();
			} else {
				this.openChangedPopover(selectedChangedId);
			}
		});
	}

	private clearCanvasMenuAction(): void {
		if (!this.target) {
			return;
		}
		const btns = this.target.wrapperEl.querySelectorAll(
			`.${CANVAS_MENU_DIFF_BTN_CLASS}`,
		);
		for (const btn of Array.from(btns)) {
			btn.remove();
		}
	}

	private resolveSelectedChangedNodeId(): string | null {
		if (!this.target) {
			return null;
		}

		// 1. Prefer Obsidian's internal canvas.selection Set when available.
		try {
			const selection = this.target.canvas?.selection;
			if (selection instanceof Set && selection.size === 1) {
				const first: unknown = selection.values().next().value;
				if (isRecord(first) && typeof first.id === 'string') {
					return this.changedById.has(first.id) ? first.id : null;
				}
			}
		} catch {
			// Fall back to DOM inspection below.
		}

		// 2. Fallback: find `.canvas-node.is-focused` in the live DOM.
		const focusedEl = this.target.canvasLayerEl.querySelector<HTMLElement>(
			'.canvas-node.is-focused',
		);
		if (!focusedEl) {
			return null;
		}

		const attrId = focusedEl.getAttribute('data-node-id');
		if (attrId && this.changedById.has(attrId)) {
			return attrId;
		}

		const liveNodes = collectLiveNodeElements(this.target);
		for (const [nodeId, el] of liveNodes.entries()) {
			if (el === focusedEl && this.changedById.has(nodeId)) {
				return nodeId;
			}
		}
		return null;
	}

	private stripNodeDecoration(nodeEl: HTMLElement): void {
		nodeEl.removeClass(CANVAS_DIFF_ADDED_CLASS);
		nodeEl.removeClass(CANVAS_DIFF_CHANGED_CLASS);
		nodeEl.removeClass(CANVAS_DIFF_MOVED_CLASS);
		nodeEl.removeClass(CANVAS_DIFF_FOCUSED_CLASS);

		const badges = nodeEl.querySelectorAll(`:scope > .${CANVAS_DIFF_BADGE_CLASS}`);
		for (const badge of Array.from(badges)) {
			badge.remove();
		}
	}

	private clearAllNodeDecorations(): void {
		for (const nodeEl of this.decoratedNodeEls) {
			this.stripNodeDecoration(nodeEl);
		}
		this.decoratedNodeEls.clear();

		if (this.target) {
			// Also strip off-screen/virtualized node elements cached in Obsidian's canvas.nodes Map.
			try {
				const nodesMap = this.target.canvas?.nodes;
				if (nodesMap instanceof Map) {
					for (const rawNode of nodesMap.values()) {
						if (!isRecord(rawNode)) {
							continue;
						}
						const node = rawNode as InternalCanvasRuntimeNode;
						if (isHtmlElement(node.nodeEl)) {
							this.stripNodeDecoration(node.nodeEl);
						}
					}
				}
			} catch {
				// Fall through to DOM sweep below.
			}

			const leftoverNodes = this.target.canvasLayerEl.querySelectorAll<HTMLElement>(
				`.${CANVAS_DIFF_ADDED_CLASS}, .${CANVAS_DIFF_CHANGED_CLASS}, .${CANVAS_DIFF_MOVED_CLASS}, .${CANVAS_DIFF_FOCUSED_CLASS}`,
			);
			for (const nodeEl of Array.from(leftoverNodes)) {
				this.stripNodeDecoration(nodeEl);
			}
			const leftoverBadges = this.target.canvasLayerEl.querySelectorAll(
				`.${CANVAS_DIFF_BADGE_CLASS}`,
			);
			for (const badge of Array.from(leftoverBadges)) {
				badge.remove();
			}
		}
	}

	private stepFocus(delta: 1 | -1): void {
		if (!this.isAttached() || this.focusTargets.length === 0) {
			return;
		}
		const count = this.focusTargets.length;
		if (this.focusIndex < 0) {
			this.focusIndex = delta > 0 ? 0 : count - 1;
		} else {
			this.focusIndex = (this.focusIndex + delta + count) % count;
		}
		this.applyFocusAtCurrentIndex();
	}

	private applyFocusAtCurrentIndex(): void {
		if (!this.target) {
			return;
		}
		const targetItem = this.focusTargets[this.focusIndex];
		if (!targetItem) {
			return;
		}

		this.focusedNodeId = targetItem.id;
		this.updateNavControls();

		const liveNodes = collectLiveNodeElements(this.target);
		const fallbackEl =
			targetItem.kind === 'removed'
				? (this.ghostElements.get(targetItem.id) ?? null)
				: (liveNodes.get(targetItem.id) ?? null);
		const bounds =
			targetItem.kind === 'removed'
				? targetItem.bounds
				: resolveRuntimeBounds(this.target, targetItem.id, targetItem.bounds);

		focusCanvasBounds(this.target, bounds, fallbackEl);
		this.syncNodeDecorations();
		this.schedulePostPanSync();
	}

	private schedulePostPanSync(): void {
		if (!this.target) {
			return;
		}
		const win = this.target.wrapperEl.ownerDocument.defaultView ?? window;
		for (const delay of [120, 320]) {
			const timerId = win.setTimeout(() => {
				this.postPanTimers = this.postPanTimers.filter(
					(id) => id !== timerId,
				);
				if (this.isAttached()) {
					this.syncNodeDecorations();
					this.schedulePopoverReposition();
				}
			}, delay);
			this.postPanTimers.push(timerId);
		}
	}

	private attachListenersAndObserver(): void {
		if (!this.target) {
			return;
		}
		const { wrapperEl, canvasLayerEl } = this.target;
		const doc = wrapperEl.ownerDocument;
		const win = doc.defaultView ?? window;

		if (typeof MutationObserver !== 'undefined') {
			const observer = new MutationObserver((mutations) => {
				if (this.destroyed || !hasRelevantCanvasMutation(mutations)) {
					return;
				}
				this.scheduleDebouncedSync();
			});
			observer.observe(canvasLayerEl, {
				childList: true,
				subtree: true,
			});
			this.mutationObserver = observer;

			const menuObs = new MutationObserver(() => {
				if (this.destroyed) {
					return;
				}
				this.syncCanvasMenuAction();
			});
			menuObs.observe(wrapperEl, {
				childList: true,
				subtree: false,
			});
			this.menuObserver = menuObs;
		}

		const onWrapperPointerUp = () => {
			if (this.destroyed) {
				return;
			}
			win.setTimeout(() => {
				if (this.isAttached()) {
					this.syncCanvasMenuAction();
				}
			}, 20);
		};
		wrapperEl.addEventListener('pointerup', onWrapperPointerUp);
		this.cleanupFns.push(() => {
			wrapperEl.removeEventListener('pointerup', onWrapperPointerUp);
		});

		const onKeyDown = (evt: KeyboardEvent) => {
			if (this.destroyed || evt.key !== 'Escape') {
				return;
			}
			// Never hijack Escape while a modal, command palette, or quick switcher is open.
			if (doc.body?.querySelector('.modal-container, .prompt')) {
				return;
			}
			if (this.popoverEl) {
				evt.preventDefault();
				evt.stopPropagation();
				this.closePopover();
				return;
			}
			evt.preventDefault();
			evt.stopPropagation();
			this.destroy();
		};
		doc.addEventListener('keydown', onKeyDown, true);
		this.cleanupFns.push(() =>
			doc.removeEventListener('keydown', onKeyDown, true),
		);

		const onPointerDownOutside = (evt: Event) => {
			if (!this.popoverEl) {
				return;
			}
			const eventTarget = evt.target;
			if (
				eventTarget instanceof Node &&
				(this.popoverEl.contains(eventTarget) ||
					(isHtmlElement(eventTarget) &&
						eventTarget.closest(`.${CANVAS_DIFF_BADGE_CLASS}`) !== null))
			) {
				return;
			}
			this.closePopover();
		};
		wrapperEl.addEventListener('pointerdown', onPointerDownOutside, true);
		this.cleanupFns.push(() =>
			wrapperEl.removeEventListener(
				'pointerdown',
				onPointerDownOutside,
				true,
			),
		);

		const onViewportMove = () => {
			if (this.popoverEl) {
				this.schedulePopoverReposition();
			}
		};
		wrapperEl.addEventListener('wheel', onViewportMove, { passive: true });
		wrapperEl.addEventListener('pointerup', onViewportMove, {
			passive: true,
		});
		win.addEventListener('resize', onViewportMove);
		this.cleanupFns.push(() => {
			wrapperEl.removeEventListener('wheel', onViewportMove);
			wrapperEl.removeEventListener('pointerup', onViewportMove);
			win.removeEventListener('resize', onViewportMove);
		});
	}

	private scheduleDebouncedSync(): void {
		if (!this.target || this.destroyed) {
			return;
		}
		const win = this.target.wrapperEl.ownerDocument.defaultView ?? window;
		if (this.syncDebounceTimer !== null) {
			win.clearTimeout(this.syncDebounceTimer);
		}
		this.syncDebounceTimer = win.setTimeout(() => {
			this.syncDebounceTimer = null;
			if (this.destroyed || !this.isAttached()) {
				return;
			}
			if (this.syncRafId !== null) {
				return;
			}
			this.syncRafId = win.requestAnimationFrame(() => {
				this.syncRafId = null;
				if (this.isAttached()) {
					this.syncNodeDecorations();
					this.schedulePopoverReposition();
				}
			});
		}, this.observerDebounceMs);
	}

	private schedulePopoverReposition(): void {
		if (!this.popoverEl || !this.target || this.popoverRafId !== null) {
			return;
		}
		const win = this.target.wrapperEl.ownerDocument.defaultView ?? window;
		this.popoverRafId = win.requestAnimationFrame(() => {
			this.popoverRafId = null;
			this.repositionPopover();
		});
	}

	private repositionPopover(): void {
		if (!this.popoverEl || !this.popoverNodeId || !this.target) {
			return;
		}
		const liveNodes = collectLiveNodeElements(this.target);
		const anchorEl = liveNodes.get(this.popoverNodeId);
		if (!anchorEl) {
			this.closePopover();
			return;
		}

		const containerRect = this.target.wrapperEl.getBoundingClientRect();
		const anchorRect = anchorEl.getBoundingClientRect();
		const width = this.popoverEl.offsetWidth || POPOVER_DEFAULT_WIDTH;
		const height = this.popoverEl.offsetHeight || POPOVER_DEFAULT_HEIGHT;

		const barHeight = this.barEl?.offsetHeight ?? 48;
		const pos = computeCanvasPopoverPosition(
			{
				left: anchorRect.left,
				top: anchorRect.top,
				width: anchorRect.width,
				height: anchorRect.height,
			},
			{
				left: containerRect.left,
				top: containerRect.top,
				width: containerRect.width,
				height: containerRect.height,
			},
			{ width, height },
			barHeight + POPOVER_EDGE_MARGIN_PX,
		);

		this.popoverEl.setCssProps({
			'--mg-popover-left': `${pos.left}px`,
			'--mg-popover-top': `${pos.top}px`,
		});
	}

	private renderPopoverPane(
		containerEl: HTMLElement,
		side: 'old' | 'new',
		label: string,
		oldText: string,
		newText: string,
	): void {
		const paneEl = containerEl.createDiv({
			cls: `mg-canvas-diff-popover-pane mg-canvas-diff-popover-${side}`,
		});
		paneEl.createDiv({
			cls: 'mg-canvas-diff-popover-pane-label',
			text: label,
		});
		const contentEl = paneEl.createDiv({
			cls: 'mg-canvas-diff-popover-text',
		});

		const sideText = side === 'old' ? oldText : newText;
		if (sideText.length === 0) {
			contentEl.createSpan({
				cls: 'mg-canvas-diff-popover-empty',
				text: t('canvasOverlayPopoverEmptyText'),
			});
			return;
		}

		if (
			oldText.length <= WORD_DIFF_CHAR_LIMIT &&
			newText.length <= WORD_DIFF_CHAR_LIMIT
		) {
			const parts = diffWords(oldText, newText);
			for (const part of parts) {
				if (side === 'old') {
					if (part.added) {
						continue;
					}
					contentEl.createSpan({
						text: part.value,
						cls: part.removed
							? 'mg-canvas-diff-word-removed'
							: undefined,
					});
				} else {
					if (part.removed) {
						continue;
					}
					contentEl.createSpan({
						text: part.value,
						cls: part.added
							? 'mg-canvas-diff-word-added'
							: undefined,
					});
				}
			}
			return;
		}

		contentEl.setText(sideText);
	}

	private getWindow(): Window | null {
		const viewWin = this.target?.wrapperEl.ownerDocument.defaultView;
		if (viewWin) {
			return viewWin;
		}
		return typeof window !== 'undefined' ? window : null;
	}

	private notifyClosed(): void {
		if (this.closeNotified) {
			return;
		}
		this.closeNotified = true;
		this.callbacks.onClose?.();
	}
}
