import type { WorkspaceLeaf } from 'obsidian';
import { describe, expect, it, vi } from 'vitest';
import {
	CANVAS_DIFF_ADDED_CLASS,
	CANVAS_DIFF_BADGE_CLASS,
	CANVAS_DIFF_CHANGED_CLASS,
	CANVAS_DIFF_FOCUSED_CLASS,
	CANVAS_DIFF_MOVED_CLASS,
	CANVAS_DIFF_POPOVER_CLASS,
	CANVAS_GHOST_NODE_CLASS,
	CANVAS_MENU_DIFF_BTN_CLASS,
	CANVAS_OVERLAY_ACTIVE_CLASS,
	CANVAS_OVERLAY_BAR_CLASS,
	CanvasDiffOverlay,
	CanvasOverlayChangedNode,
	CanvasOverlayDiffInput,
	CanvasOverlayRemovedNode,
	buildCanvasFocusTargets,
	computeCanvasPopoverPosition,
	extractCanvasNodeText,
	extractCanvasNodeTitle,
} from '../src/ui/canvas-diff-overlay';

class FakeClassList {
	private readonly set = new Set<string>();

	add(...tokens: string[]): void {
		for (const token of tokens) {
			for (const part of token.split(/\s+/)) {
				if (part) {
					this.set.add(part);
				}
			}
		}
	}

	remove(...tokens: string[]): void {
		for (const token of tokens) {
			this.set.delete(token);
		}
	}

	contains(token: string): boolean {
		return this.set.has(token);
	}

	toggle(token: string, force?: boolean): boolean {
		if (force === undefined) {
			if (this.set.has(token)) {
				this.set.delete(token);
				return false;
			}
			this.set.add(token);
			return true;
		}
		if (force) {
			this.set.add(token);
			return true;
		}
		this.set.delete(token);
		return false;
	}

	toArray(): string[] {
		return Array.from(this.set);
	}
}

class FakeElement {
	readonly nodeType = 1;
	readonly tagName: string;
	readonly classList = new FakeClassList();
	readonly children: FakeElement[] = [];
	readonly attrs = new Map<string, string>();
	readonly cssProps = new Map<string, string>();
	readonly listeners = new Map<string, Set<(evt: unknown) => void>>();

	parentElement: FakeElement | null = null;
	ownerDocument: FakeDocument;
	textContent = '';
	checked = false;
	disabled = false;
	offsetWidth = 340;
	offsetHeight = 240;
	rect = { left: 100, top: 120, width: 240, height: 140 };

	constructor(tagName: string, ownerDocument: FakeDocument) {
		this.tagName = tagName.toUpperCase();
		this.ownerDocument = ownerDocument;
	}

	get isConnected(): boolean {
		return isConnectedToBody(this);
	}

	appendChild(child: FakeElement): FakeElement {
		if (child.parentElement) {
			child.remove();
		}
		child.parentElement = this;
		this.children.push(child);
		return child;
	}

	remove(): void {
		if (!this.parentElement) {
			return;
		}
		const idx = this.parentElement.children.indexOf(this);
		if (idx >= 0) {
			this.parentElement.children.splice(idx, 1);
		}
		this.parentElement = null;
	}

	addClass(cls: string): void {
		this.classList.add(cls);
	}

	removeClass(cls: string): void {
		this.classList.remove(cls);
	}

	toggleClass(cls: string, force: boolean): void {
		this.classList.toggle(cls, force);
	}

	setText(text: string): void {
		this.textContent = text;
		this.children.length = 0;
	}

	setAttribute(name: string, value: string): void {
		this.attrs.set(name, value);
	}

	getAttribute(name: string): string | null {
		return this.attrs.get(name) ?? null;
	}

	setCssProps(props: Record<string, string>): void {
		for (const [k, v] of Object.entries(props)) {
			this.cssProps.set(k, v);
		}
	}

	getBoundingClientRect(): {
		left: number;
		top: number;
		width: number;
		height: number;
		right: number;
		bottom: number;
	} {
		return {
			...this.rect,
			right: this.rect.left + this.rect.width,
			bottom: this.rect.top + this.rect.height,
		};
	}

	addEventListener(type: string, fn: (evt: unknown) => void): void {
		let set = this.listeners.get(type);
		if (!set) {
			set = new Set();
			this.listeners.set(type, set);
		}
		set.add(fn);
	}

	removeEventListener(type: string, fn: (evt: unknown) => void): void {
		this.listeners.get(type)?.delete(fn);
	}

	dispatch(type: string, extra: Record<string, unknown> = {}): void {
		const evt = {
			type,
			target: this,
			stopPropagation: vi.fn(),
			preventDefault: vi.fn(),
			...extra,
		};
		for (const fn of Array.from(this.listeners.get(type) ?? [])) {
			fn(evt);
		}
	}

	contains(other: unknown): boolean {
		let cur = other instanceof FakeElement ? other : null;
		while (cur) {
			if (cur === this) {
				return true;
			}
			cur = cur.parentElement;
		}
		return false;
	}

	closest(selector: string): FakeElement | null {
		return findClosest(this, selector);
	}

	createEl(
		tag: string,
		opts?: {
			cls?: string;
			text?: string;
			attr?: Record<string, string>;
		},
	): FakeElement {
		const el = new FakeElement(tag, this.ownerDocument);
		if (opts?.cls) {
			el.classList.add(opts.cls);
		}
		if (opts?.text !== undefined) {
			el.textContent = opts.text;
		}
		if (opts?.attr) {
			for (const [k, v] of Object.entries(opts.attr)) {
				el.setAttribute(k, v);
			}
		}
		this.appendChild(el);
		return el;
	}

	createDiv(opts?: {
		cls?: string;
		text?: string;
		attr?: Record<string, string>;
	}): FakeElement {
		return this.createEl('div', opts);
	}

	createSpan(opts?: {
		cls?: string;
		text?: string;
		attr?: Record<string, string>;
	}): FakeElement {
		return this.createEl('span', opts);
	}

	querySelector(selector: string): FakeElement | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}

	querySelectorAll(selector: string): FakeElement[] {
		const results: FakeElement[] = [];
		const directOnly = selector.trim().startsWith(':scope > ');
		const cleanedSelector = directOnly
			? selector.trim().slice(':scope > '.length)
			: selector;

		const visit = (parent: FakeElement, recursive: boolean) => {
			for (const child of parent.children) {
				if (matchesSelector(child, cleanedSelector)) {
					results.push(child);
				}
				if (recursive) {
					visit(child, true);
				}
			}
		};

		visit(this, !directOnly);
		return results;
	}
}

function isConnectedToBody(start: FakeElement): boolean {
	let cur: FakeElement | null = start;
	while (cur) {
		if (cur === start.ownerDocument.body) {
			return true;
		}
		cur = cur.parentElement;
	}
	return false;
}

function findClosest(
	start: FakeElement,
	selector: string,
): FakeElement | null {
	let cur: FakeElement | null = start;
	while (cur) {
		if (matchesSelector(cur, selector)) {
			return cur;
		}
		cur = cur.parentElement;
	}
	return null;
}

function matchesSingleSelector(el: FakeElement, selector: string): boolean {
	const trimmed = selector.trim();
	const attrMatch = /^\.([a-zA-Z0-9_-]+)\[([a-zA-Z0-9_-]+)\]$/.exec(trimmed);
	if (attrMatch) {
		const cls = attrMatch[1];
		const attr = attrMatch[2];
		return Boolean(
			cls && attr && el.classList.contains(cls) && el.attrs.has(attr),
		);
	}
	if (trimmed.startsWith('.')) {
		return trimmed
			.split('.')
			.filter(Boolean)
			.every((cls) => el.classList.contains(cls));
	}
	return el.tagName.toLowerCase() === trimmed.toLowerCase();
}

function matchesSelector(el: FakeElement, selector: string): boolean {
	return selector
		.split(',')
		.some((part) => matchesSingleSelector(el, part.trim()));
}

class FakeWindow {
	readonly listeners = new Map<string, Set<(evt: unknown) => void>>();
	private nextId = 1;

	addEventListener(type: string, fn: (evt: unknown) => void): void {
		let set = this.listeners.get(type);
		if (!set) {
			set = new Set();
			this.listeners.set(type, set);
		}
		set.add(fn);
	}

	removeEventListener(type: string, fn: (evt: unknown) => void): void {
		this.listeners.get(type)?.delete(fn);
	}

	setTimeout(fn: () => void, _ms: number): number {
		const id = this.nextId++;
		// Keep handleable without leaking open timers in Vitest.
		void fn;
		return id;
	}

	clearTimeout(_id: number): void {
		// No-op in fake window.
	}

	requestAnimationFrame(fn: () => void): number {
		const id = this.nextId++;
		fn();
		return id;
	}

	cancelAnimationFrame(_id: number): void {
		// No-op in fake window.
	}
}

class FakeDocument {
	readonly body: FakeElement;
	readonly defaultView: FakeWindow;
	readonly listeners = new Map<string, Set<(evt: unknown) => void>>();

	constructor() {
		this.defaultView = new FakeWindow();
		this.body = new FakeElement('body', this);
	}

	addEventListener(type: string, fn: (evt: unknown) => void): void {
		let set = this.listeners.get(type);
		if (!set) {
			set = new Set();
			this.listeners.set(type, set);
		}
		set.add(fn);
	}

	removeEventListener(type: string, fn: (evt: unknown) => void): void {
		this.listeners.get(type)?.delete(fn);
	}

	dispatchKeyDown(key: string): {
		preventDefault: ReturnType<typeof vi.fn>;
		stopPropagation: ReturnType<typeof vi.fn>;
	} {
		const evt = {
			key,
			preventDefault: vi.fn(),
			stopPropagation: vi.fn(),
		};
		for (const fn of Array.from(this.listeners.get('keydown') ?? [])) {
			fn(evt);
		}
		return evt;
	}
}

function createMockCanvasHarness() {
	const doc = new FakeDocument();
	const containerEl = doc.body.createDiv({ cls: 'view-content' });
	const wrapperEl = containerEl.createDiv({ cls: 'canvas-wrapper' });
	wrapperEl.rect = { left: 0, top: 0, width: 1200, height: 800 };
	const canvasLayerEl = wrapperEl.createDiv({ cls: 'canvas' });

	const nodes = new Map<
		string,
		{
			id: string;
			x: number;
			y: number;
			width: number;
			height: number;
			nodeEl: FakeElement;
		}
	>();

	const addLiveNode = (
		id: string,
		x: number,
		y: number,
		width: number,
		height: number,
	) => {
		const nodeEl = canvasLayerEl.createDiv({
			cls: 'canvas-node',
			attr: { 'data-node-id': id },
		});
		nodeEl.rect = { left: 200, top: 200, width, height };
		nodes.set(id, { id, x, y, width, height, nodeEl });
		return nodeEl;
	};

	const zoomToBbox = vi.fn();

	const leaf = {
		view: {
			getViewType: () => 'canvas',
			containerEl,
			canvas: {
				wrapperEl,
				canvasEl: canvasLayerEl,
				nodes,
				zoomToBbox,
			},
		},
	} as unknown as WorkspaceLeaf;

	return {
		doc,
		wrapperEl,
		canvasLayerEl,
		nodes,
		addLiveNode,
		zoomToBbox,
		leaf,
	};
}

function sampleDiff(): CanvasOverlayDiffInput {
	return {
		versionLabel: 'v2',
		added: [
			{
				id: 'n-added',
				node: {
					id: 'n-added',
					type: 'text',
					x: 400,
					y: 0,
					width: 240,
					height: 120,
					text: '## New card\nAdded content',
				},
			},
		],
		changed: [
			{
				id: 'n-changed',
				oldNode: {
					id: 'n-changed',
					type: 'text',
					x: 0,
					y: 0,
					width: 240,
					height: 120,
					text: '## Architecture\nOld text here',
				},
				newNode: {
					id: 'n-changed',
					type: 'text',
					x: 0,
					y: 0,
					width: 240,
					height: 120,
					text: '## Architecture\nUpdated text here',
				},
			},
		],
		moved: [
			{
				id: 'n-moved',
				oldBounds: { x: 0, y: 260, width: 220, height: 100 },
				newBounds: { x: 120, y: 300, width: 220, height: 100 },
			},
		],
		removed: [
			{
				id: 'n-removed',
				oldNode: {
					id: 'n-removed',
					type: 'text',
					x: -320,
					y: 120,
					width: 250,
					height: 130,
					text: '## Deleted module\nRemoved in latest version',
				},
			},
		],
	};
}

describe('canvas-diff-overlay pure helpers', () => {
	it('extracts text and titles across JSON Canvas node types', () => {
		expect(
			extractCanvasNodeText({
				id: '1',
				type: 'text',
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				text: '# Heading\nBody line',
			}),
		).toBe('# Heading\nBody line');

		expect(
			extractCanvasNodeTitle({
				id: '1',
				type: 'text',
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				text: '## VersionStore\nDetails',
			}),
		).toBe('VersionStore');

		expect(
			extractCanvasNodeTitle({
				id: '2',
				type: 'file',
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				file: 'Projects/Design System Notes.md',
			}),
		).toBe('Design System Notes.md');

		expect(
			extractCanvasNodeText({
				id: '3',
				type: 'group',
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				label: 'Storage Layer',
			}),
		).toBe('Storage Layer');
	});

	it('builds spatially ordered focus targets and respects showMoved toggle', () => {
		const diff = sampleDiff();

		const withoutMoved = buildCanvasFocusTargets(diff, false);
		expect(withoutMoved.map((item) => item.id)).toEqual([
			'n-changed',
			'n-added',
			'n-removed',
		]);

		const withMoved = buildCanvasFocusTargets(diff, true);
		expect(withMoved.map((item) => item.id)).toEqual([
			'n-changed',
			'n-added',
			'n-removed',
			'n-moved',
		]);
	});

	it('positions the popover to the right when room exists and flips/clamps near edges', () => {
		const container = { left: 0, top: 0, width: 1000, height: 700 };
		const size = { width: 340, height: 240 };

		const rightPlacement = computeCanvasPopoverPosition(
			{ left: 100, top: 150, width: 220, height: 120 },
			container,
			size,
		);
		expect(rightPlacement.left).toBe(332);
		expect(rightPlacement.top).toBe(150);

		const leftPlacement = computeCanvasPopoverPosition(
			{ left: 720, top: 150, width: 240, height: 120 },
			container,
			size,
		);
		expect(leftPlacement.left).toBe(368);

		const clampedTop = computeCanvasPopoverPosition(
			{ left: 100, top: 10, width: 200, height: 100 },
			container,
			size,
		);
		expect(clampedTop.top).toBeGreaterThanOrEqual(64);
	});
});

describe('CanvasDiffOverlay defensive attachment and lifecycle', () => {
	it('fails gracefully and never throws for non-canvas or broken leaves', () => {
		const markdownLeaf = {
			view: {
				getViewType: () => 'markdown',
			},
		} as unknown as WorkspaceLeaf;

		const overlay1 = new CanvasDiffOverlay(markdownLeaf, sampleDiff());
		expect(overlay1.isAttached()).toBe(false);
		expect(() => overlay1.destroy()).not.toThrow();

		const brokenCanvasLeaf = {
			view: {
				getViewType: () => 'canvas',
				containerEl: null,
			},
		} as unknown as WorkspaceLeaf;

		const overlay2 = new CanvasDiffOverlay(brokenCanvasLeaf, sampleDiff());
		expect(overlay2.isAttached()).toBe(false);
		expect(() => overlay2.focusNext()).not.toThrow();
		expect(() => overlay2.destroy()).not.toThrow();
	});

	it('attaches cleanly, renders highlights/ghosts/popover, navigates, and leaves zero trace on destroy', async () => {
		const harness = createMockCanvasHarness();
		const addedEl = harness.addLiveNode('n-added', 400, 0, 240, 120);
		const changedEl = harness.addLiveNode('n-changed', 0, 0, 240, 120);
		const movedEl = harness.addLiveNode('n-moved', 120, 300, 220, 100);

		const onRevert = vi.fn<(item: CanvasOverlayChangedNode) => void>();
		const onRestore = vi.fn<(item: CanvasOverlayRemovedNode) => void>();
		const onClose = vi.fn<() => void>();

		const overlay = new CanvasDiffOverlay(
			harness.leaf,
			sampleDiff(),
			{
				onRevertChangedNode: onRevert,
				onRestoreRemovedNode: onRestore,
				onClose,
			},
		);

		expect(overlay.isAttached()).toBe(true);
		expect(
			harness.wrapperEl.classList.contains(CANVAS_OVERLAY_ACTIVE_CLASS),
		).toBe(true);
		expect(
			harness.wrapperEl.querySelector(`.${CANVAS_OVERLAY_BAR_CLASS}`),
		).not.toBeNull();

		// Added & changed classes applied; moved class hidden by default.
		expect(addedEl.classList.contains(CANVAS_DIFF_ADDED_CLASS)).toBe(true);
		expect(changedEl.classList.contains(CANVAS_DIFF_CHANGED_CLASS)).toBe(
			true,
		);
		expect(movedEl.classList.contains(CANVAS_DIFF_MOVED_CLASS)).toBe(false);

		// Toggle moved cards on.
		overlay.setShowMoved(true);
		expect(movedEl.classList.contains(CANVAS_DIFF_MOVED_CLASS)).toBe(true);
		overlay.setShowMoved(false);
		expect(movedEl.classList.contains(CANVAS_DIFF_MOVED_CLASS)).toBe(false);

		// Ghost node placed in transformed canvas layer with exact coordinates.
		const ghostEl = harness.canvasLayerEl.querySelector(
			`.${CANVAS_GHOST_NODE_CLASS}`,
		);
		expect(ghostEl).not.toBeNull();
		expect(ghostEl?.cssProps.get('--mg-ghost-x')).toBe('-320px');
		expect(ghostEl?.cssProps.get('--mg-ghost-y')).toBe('120px');
		expect(ghostEl?.cssProps.get('--mg-ghost-w')).toBe('250px');
		expect(ghostEl?.cssProps.get('--mg-ghost-h')).toBe('130px');

		// Clicking restore on ghost node triggers callback.
		const restoreBtn = ghostEl?.querySelector(
			'.mg-canvas-ghost-restore-btn',
		);
		expect(restoreBtn).not.toBeNull();
		restoreBtn?.dispatch('click');
		expect(onRestore).toHaveBeenCalledTimes(1);
		expect(onRestore.mock.calls[0]?.[0]?.id).toBe('n-removed');

		// Cards stay clutter-free (no corner badges on live cards).
		expect(
			changedEl.querySelector(`.${CANVAS_DIFF_BADGE_CLASS}`),
		).toBeNull();

		// Selecting a changed card injects the diff button into Obsidian's `.canvas-menu` toolbar.
		const canvasMenu = harness.wrapperEl.createDiv({ cls: 'canvas-menu' });
		changedEl.classList.add('is-focused');
		overlay.syncCanvasMenuAction();

		const menuDiffBtn = canvasMenu.querySelector(
			`.${CANVAS_MENU_DIFF_BTN_CLASS}`,
		);
		expect(menuDiffBtn).not.toBeNull();
		menuDiffBtn?.dispatch('click');

		const popover = harness.wrapperEl.querySelector(
			`.${CANVAS_DIFF_POPOVER_CLASS}`,
		);
		expect(popover).not.toBeNull();

		const revertBtn = popover?.querySelector('.mg-canvas-diff-revert-btn');
		expect(revertBtn).not.toBeNull();
		revertBtn?.dispatch('click');
		await Promise.resolve();
		expect(onRevert).toHaveBeenCalledTimes(1);
		expect(onRevert.mock.calls[0]?.[0]?.id).toBe('n-changed');

		// Navigation focuses nodes via zoomToBbox.
		overlay.focusNext();
		expect(harness.zoomToBbox).toHaveBeenCalledTimes(1);
		expect(
			changedEl.classList.contains(CANVAS_DIFF_FOCUSED_CLASS),
		).toBe(true);

		// Escape closes popover first if open, then closes overlay on next Escape.
		overlay.openChangedPopover('n-changed');
		expect(
			harness.wrapperEl.querySelector(`.${CANVAS_DIFF_POPOVER_CLASS}`),
		).not.toBeNull();
		harness.doc.dispatchKeyDown('Escape');
		expect(
			harness.wrapperEl.querySelector(`.${CANVAS_DIFF_POPOVER_CLASS}`),
		).toBeNull();
		expect(overlay.isAttached()).toBe(true);

		// Destroy removes every trace from DOM and listeners.
		overlay.destroy();
		expect(overlay.isAttached()).toBe(false);
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(
			harness.wrapperEl.classList.contains(CANVAS_OVERLAY_ACTIVE_CLASS),
		).toBe(false);
		expect(
			harness.wrapperEl.querySelector(`.${CANVAS_OVERLAY_BAR_CLASS}`),
		).toBeNull();
		expect(
			harness.canvasLayerEl.querySelector(`.${CANVAS_GHOST_NODE_CLASS}`),
		).toBeNull();
		expect(
			harness.canvasLayerEl.querySelector(`.${CANVAS_DIFF_BADGE_CLASS}`),
		).toBeNull();
		expect(
			harness.wrapperEl.querySelector(`.${CANVAS_MENU_DIFF_BTN_CLASS}`),
		).toBeNull();
		expect(addedEl.classList.contains(CANVAS_DIFF_ADDED_CLASS)).toBe(false);
		expect(changedEl.classList.contains(CANVAS_DIFF_CHANGED_CLASS)).toBe(
			false,
		);
		expect(
			changedEl.classList.contains(CANVAS_DIFF_FOCUSED_CLASS),
		).toBe(false);
		expect(harness.doc.listeners.get('keydown')?.size ?? 0).toBe(0);
	});

	it('applies classes to cards mounted lazily after initial attach and updates live diff state', () => {
		const harness = createMockCanvasHarness();
		const diff = sampleDiff();
		const overlay = new CanvasDiffOverlay(harness.leaf, diff);
		expect(overlay.isAttached()).toBe(true);

		// Simulate Obsidian Canvas virtualization mounting a card after panning.
		const lateAddedEl = harness.addLiveNode('n-added', 400, 0, 240, 120);
		expect(lateAddedEl.classList.contains(CANVAS_DIFF_ADDED_CLASS)).toBe(
			false,
		);

		overlay.refresh();
		expect(lateAddedEl.classList.contains(CANVAS_DIFF_ADDED_CLASS)).toBe(
			true,
		);
		expect(
			lateAddedEl.querySelector(`.${CANVAS_DIFF_BADGE_CLASS}`),
		).toBeNull();

		// Updating diff to empty clears decorations and ghost cards cleanly.
		overlay.update({
			versionLabel: 'v2',
			added: [],
			changed: [],
			removed: [],
			moved: [],
		});
		expect(lateAddedEl.classList.contains(CANVAS_DIFF_ADDED_CLASS)).toBe(
			false,
		);
		expect(
			harness.canvasLayerEl.querySelector(`.${CANVAS_GHOST_NODE_CLASS}`),
		).toBeNull();

		overlay.destroy();
	});
});
