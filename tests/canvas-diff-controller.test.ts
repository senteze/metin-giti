import type { App, TFile, WorkspaceLeaf } from 'obsidian';
import { Notice } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VersionStore } from '../src/storage/version-store';
import { CanvasDiffController } from '../src/ui/canvas-diff-controller';
import {
	CANVAS_DIFF_CHANGED_CLASS,
	CANVAS_GHOST_NODE_CLASS,
	CANVAS_OVERLAY_ACTIVE_CLASS,
	CANVAS_OVERLAY_BAR_CLASS,
} from '../src/ui/canvas-diff-overlay';
import { CURRENT_SIDE_ID } from '../src/ui/diff-view';
import { createMemoryVault } from './helpers/memory-vault';

class MiniClassList {
	private readonly set = new Set<string>();
	add(...tokens: string[]): void {
		for (const token of tokens) {
			for (const part of token.split(/\s+/)) {
				if (part) this.set.add(part);
			}
		}
	}
	remove(...tokens: string[]): void {
		for (const token of tokens) this.set.delete(token);
	}
	contains(token: string): boolean {
		return this.set.has(token);
	}
	toggle(token: string, force?: boolean): boolean {
		const next = force ?? !this.set.has(token);
		if (next) this.set.add(token);
		else this.set.delete(token);
		return next;
	}
}

class MiniElement {
	readonly nodeType = 1;
	readonly tagName: string;
	readonly classList = new MiniClassList();
	readonly children: MiniElement[] = [];
	readonly attrs = new Map<string, string>();
	readonly cssProps = new Map<string, string>();
	readonly listeners = new Map<string, Set<(evt: unknown) => void>>();
	parentElement: MiniElement | null = null;
	ownerDocument: MiniDocument;
	textContent = '';
	checked = false;
	disabled = false;
	offsetWidth = 320;
	offsetHeight = 200;

	constructor(tagName: string, ownerDocument: MiniDocument) {
		this.tagName = tagName.toUpperCase();
		this.ownerDocument = ownerDocument;
	}

	get isConnected(): boolean {
		return isConnectedToBody(this);
	}

	appendChild(child: MiniElement): MiniElement {
		if (child.parentElement) child.remove();
		child.parentElement = this;
		this.children.push(child);
		return child;
	}

	remove(): void {
		if (!this.parentElement) return;
		const idx = this.parentElement.children.indexOf(this);
		if (idx >= 0) this.parentElement.children.splice(idx, 1);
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
		for (const [k, v] of Object.entries(props)) this.cssProps.set(k, v);
	}
	getBoundingClientRect() {
		return {
			left: 100,
			top: 120,
			width: 240,
			height: 140,
			right: 340,
			bottom: 260,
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
	dispatch(type: string): void {
		const evt = {
			type,
			target: this,
			stopPropagation: vi.fn(),
			preventDefault: vi.fn(),
		};
		for (const fn of Array.from(this.listeners.get(type) ?? [])) {
			fn(evt);
		}
	}
	contains(other: unknown): boolean {
		let cur = other instanceof MiniElement ? other : null;
		while (cur) {
			if (cur === this) return true;
			cur = cur.parentElement;
		}
		return false;
	}
	closest(selector: string): MiniElement | null {
		return findClosestByClass(this, selector);
	}
	createEl(
		tag: string,
		opts?: {
			cls?: string;
			text?: string;
			attr?: Record<string, string>;
		},
	): MiniElement {
		const el = new MiniElement(tag, this.ownerDocument);
		if (opts?.cls) el.classList.add(opts.cls);
		if (opts?.text !== undefined) el.textContent = opts.text;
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
	}): MiniElement {
		return this.createEl('div', opts);
	}
	createSpan(opts?: {
		cls?: string;
		text?: string;
		attr?: Record<string, string>;
	}): MiniElement {
		return this.createEl('span', opts);
	}
	querySelector(selector: string): MiniElement | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}
	querySelectorAll(selector: string): MiniElement[] {
		const out: MiniElement[] = [];
		const parts = selector.split(',').map((s) => s.trim());
		const match = (el: MiniElement): boolean =>
			parts.some((p) => {
				const cleaned = p.startsWith(':scope > ')
					? p.slice(':scope > '.length)
					: p;
				if (cleaned.startsWith('.')) {
					return cleaned
						.split('.')
						.filter(Boolean)
						.every((c) => el.classList.contains(c));
				}
				return el.tagName.toLowerCase() === cleaned.toLowerCase();
			});
		const visit = (parent: MiniElement) => {
			for (const child of parent.children) {
				if (match(child)) out.push(child);
				visit(child);
			}
		};
		visit(this);
		return out;
	}
}

function isConnectedToBody(start: MiniElement): boolean {
	let cur: MiniElement | null = start;
	while (cur) {
		if (cur === start.ownerDocument.body) return true;
		cur = cur.parentElement;
	}
	return false;
}

function findClosestByClass(
	start: MiniElement,
	selector: string,
): MiniElement | null {
	const cls = selector.startsWith('.') ? selector.slice(1) : '';
	let cur: MiniElement | null = start;
	while (cur) {
		if (cls && cur.classList.contains(cls)) return cur;
		cur = cur.parentElement;
	}
	return null;
}

class MiniDocument {
	readonly body: MiniElement;
	readonly defaultView = {
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		setTimeout: vi.fn(() => 1),
		clearTimeout: vi.fn(),
		requestAnimationFrame: (fn: () => void) => {
			fn();
			return 1;
		},
		cancelAnimationFrame: vi.fn(),
	};
	readonly listeners = new Map<string, Set<(evt: unknown) => void>>();

	constructor() {
		this.body = new MiniElement('body', this);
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
}

function createCanvasLeafForFile(file: TFile, liveIds: string[]) {
	const doc = new MiniDocument();
	const containerEl = doc.body.createDiv({ cls: 'view-content' });
	const wrapperEl = containerEl.createDiv({ cls: 'canvas-wrapper' });
	const canvasLayerEl = wrapperEl.createDiv({ cls: 'canvas' });

	const nodes = new Map<
		string,
		{
			id: string;
			x: number;
			y: number;
			width: number;
			height: number;
			nodeEl: MiniElement;
		}
	>();

	for (const id of liveIds) {
		const nodeEl = canvasLayerEl.createDiv({
			cls: 'canvas-node',
			attr: { 'data-node-id': id },
		});
		nodes.set(id, { id, x: 0, y: 0, width: 240, height: 140, nodeEl });
	}

	const leaf = {
		view: {
			file,
			getViewType: () => 'canvas',
			containerEl,
			canvas: {
				wrapperEl,
				canvasEl: canvasLayerEl,
				nodes,
				zoomToBbox: vi.fn(),
			},
		},
		openFile: vi.fn(),
	} as unknown as WorkspaceLeaf;

	return { leaf, wrapperEl, canvasLayerEl, nodes };
}

describe('CanvasDiffController integration', () => {
	beforeEach(() => {
		(Notice as unknown as { messages: string[] }).messages.length = 0;
	});

	it('opens inline overlay, restores a removed ghost card with safety backup, and refreshes cleanly', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const v1Json = JSON.stringify(
			{
				nodes: [
					{
						id: 'n-keep',
						type: 'text',
						x: 0,
						y: 0,
						width: 240,
						height: 120,
						text: 'Original heading',
					},
					{
						id: 'n-removed',
						type: 'text',
						x: 320,
						y: 0,
						width: 240,
						height: 120,
						text: 'Deleted card content',
					},
				],
				edges: [
					{
						id: 'e-1',
						fromNode: 'n-keep',
						toNode: 'n-removed',
					},
				],
			},
			null,
			2,
		);

		const v2UnsavedJson = JSON.stringify(
			{
				nodes: [
					{
						id: 'n-keep',
						type: 'text',
						x: 0,
						y: 0,
						width: 240,
						height: 120,
						text: 'Edited heading',
					},
				],
				edges: [],
			},
			null,
			2,
		);

		const file = harness.setNote('maps/arch.canvas', v1Json);
		const v1 = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v1',
		});
		expect(v1.saved).toBe(true);

		// Simulate unsaved edits on disk (n-keep edited, n-removed deleted)
		harness.setNote('maps/arch.canvas', v2UnsavedJson);

		const { leaf, wrapperEl, canvasLayerEl, nodes } =
			createCanvasLeafForFile(file, ['n-keep']);

		const appWithWorkspace = {
			vault: harness.app.vault,
			workspace: {
				getLeavesOfType: vi.fn(() => [leaf]),
				revealLeaf: vi.fn().mockResolvedValue(undefined),
				getLeaf: vi.fn(() => leaf),
			},
		} as unknown as App;

		const onBeforeRestore = vi.fn();
		const onContentUpdated = vi.fn();

		const controller = new CanvasDiffController(appWithWorkspace, store, {
			onBeforeRestore,
			onContentUpdated,
		});

		await controller.openComparison(
			file,
			v1.version!.id,
			CURRENT_SIDE_ID,
		);

		expect(wrapperEl.classList.contains(CANVAS_OVERLAY_ACTIVE_CLASS)).toBe(
			true,
		);
		expect(wrapperEl.querySelector(`.${CANVAS_OVERLAY_BAR_CLASS}`)).not.toBeNull();
		expect(
			nodes.get('n-keep')?.nodeEl.classList.contains(CANVAS_DIFF_CHANGED_CLASS),
		).toBe(true);

		const ghostEl = canvasLayerEl.querySelector(`.${CANVAS_GHOST_NODE_CLASS}`);
		expect(ghostEl).not.toBeNull();

		// Trigger one-click Restore card on the ghost node
		const restoreBtn = ghostEl?.querySelector(
			'.mg-canvas-ghost-restore-btn',
		);
		expect(restoreBtn).not.toBeNull();
		restoreBtn?.dispatch('click');

		// Flush async restore pipeline
		await new Promise((resolve) => setTimeout(resolve, 20));

		// Safety auto-backup should have been created for the unsaved state
		const history = await store.getFileHistory(file);
		expect(history?.versions.some((v) => v.kind === 'auto')).toBe(true);
		expect(onBeforeRestore).toHaveBeenCalledTimes(1);
		expect(onContentUpdated).toHaveBeenCalledTimes(1);

		// Restored file must contain both n-keep (still edited!) and n-removed + e-1
		const afterRestore = JSON.parse(
			await harness.app.vault.read(file),
		) as {
			nodes: Array<{ id: string; text?: string }>;
			edges: Array<{ id: string }>;
		};
		expect(afterRestore.nodes.map((n) => n.id)).toContain('n-removed');
		expect(
			afterRestore.nodes.find((n) => n.id === 'n-keep')?.text,
		).toBe('Edited heading');
		expect(afterRestore.edges.map((e) => e.id)).toContain('e-1');

		// Ghost card should disappear after live refresh
		expect(
			canvasLayerEl.querySelector(`.${CANVAS_GHOST_NODE_CLASS}`),
		).toBeNull();

		// Navigating to another file closes the overlay cleanly
		controller.handleActiveFileChange('notes/other.md');
		expect(wrapperEl.classList.contains(CANVAS_OVERLAY_ACTIVE_CLASS)).toBe(
			false,
		);
		expect(wrapperEl.querySelector(`.${CANVAS_OVERLAY_BAR_CLASS}`)).toBeNull();
	});

	it('reverts a single modified card back to its old text without touching other cards', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const v1Json = JSON.stringify(
			{
				nodes: [
					{
						id: 'n-1',
						type: 'text',
						x: 0,
						y: 0,
						width: 240,
						height: 120,
						text: 'Old card text',
					},
					{
						id: 'n-2',
						type: 'text',
						x: 300,
						y: 0,
						width: 240,
						height: 120,
						text: 'Card 2 original',
					},
				],
				edges: [],
			},
			null,
			2,
		);

		const v2Json = JSON.stringify(
			{
				nodes: [
					{
						id: 'n-1',
						type: 'text',
						x: 0,
						y: 0,
						width: 240,
						height: 120,
						text: 'New card text',
					},
					{
						id: 'n-2',
						type: 'text',
						x: 300,
						y: 0,
						width: 240,
						height: 120,
						text: 'Card 2 kept modified',
					},
				],
				edges: [],
			},
			null,
			2,
		);

		const file = harness.setNote('maps/revert.canvas', v1Json);
		const v1 = await store.saveVersion(file, { kind: 'manual', label: 'v1' });
		harness.setNote('maps/revert.canvas', v2Json);
		await store.saveVersion(file, { kind: 'manual', label: 'v2' });

		const { leaf, wrapperEl, nodes } = createCanvasLeafForFile(file, [
			'n-1',
			'n-2',
		]);
		const appWithWorkspace = {
			vault: harness.app.vault,
			workspace: {
				getLeavesOfType: vi.fn(() => [leaf]),
				revealLeaf: vi.fn().mockResolvedValue(undefined),
				getLeaf: vi.fn(() => leaf),
			},
		} as unknown as App;

		const controller = new CanvasDiffController(appWithWorkspace, store, {
			onBeforeRestore: vi.fn(),
			onContentUpdated: vi.fn(),
		});

		await controller.openComparison(file, v1.version!.id, CURRENT_SIDE_ID);

		// Simulate selecting n-1 and clicking the injected `.canvas-menu` diff button
		const canvasMenu = wrapperEl.createDiv({ cls: 'canvas-menu' });
		nodes.get('n-1')?.nodeEl.classList.add('is-focused');
		// Open popover via the injected menu button
		const activeOverlay = Reflect.get(controller, 'activeOverlay') as {
			syncCanvasMenuAction: () => void;
		};
		activeOverlay.syncCanvasMenuAction();
		const diffBtn = canvasMenu.querySelector('.mg-canvas-menu-diff-btn');
		expect(diffBtn).not.toBeNull();
		diffBtn?.dispatch('click');

		const revertBtn = wrapperEl.querySelector('.mg-canvas-diff-revert-btn');
		expect(revertBtn).not.toBeNull();
		revertBtn?.dispatch('click');

		await new Promise((resolve) => setTimeout(resolve, 20));

		const afterRevert = JSON.parse(
			await harness.app.vault.read(file),
		) as { nodes: Array<{ id: string; text?: string }> };
		expect(afterRevert.nodes.find((n) => n.id === 'n-1')?.text).toBe(
			'Old card text',
		);
		expect(afterRevert.nodes.find((n) => n.id === 'n-2')?.text).toBe(
			'Card 2 kept modified',
		);

		controller.destroy();
	});
});
