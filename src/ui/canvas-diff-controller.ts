import { App, Notice, TFile, WorkspaceLeaf } from 'obsidian';
import {
	CanvasDiffResult,
	CanvasNode,
	computeCanvasDiff,
	parseCanvasDocument,
	restoreCanvasNode,
} from '../diff/canvas-diff';
import { t } from '../i18n';
import { VersionStore } from '../storage/version-store';
import { computeContentHash } from '../utils/hash';
import {
	CanvasDiffOverlay,
	CanvasOverlayAddedNode,
	CanvasOverlayChangedNode,
	CanvasOverlayDiffInput,
	CanvasOverlayMovedNode,
	CanvasOverlayNodeSnapshot,
	CanvasOverlayRemovedNode,
} from './canvas-diff-overlay';
import { CURRENT_SIDE_ID } from './diff-view';

export interface CanvasDiffControllerCallbacks {
	onBeforeRestore: (file: TFile, restoredHash: string) => void;
	onContentUpdated: () => void;
}

function toNodeSnapshot(node: CanvasNode): CanvasOverlayNodeSnapshot {
	return {
		id: node.id,
		type: node.type,
		x: node.x,
		y: node.y,
		width: node.width,
		height: node.height,
		color: node.color,
		text: node.text,
		file: node.file,
		url: node.url,
		label: node.label,
		raw: node as unknown as Record<string, unknown>,
	};
}

function mapDiffToOverlayInput(
	diff: CanvasDiffResult,
	versionLabel: string,
	fileName: string,
): CanvasOverlayDiffInput {
	const added: CanvasOverlayAddedNode[] = [];
	const changed: CanvasOverlayChangedNode[] = [];
	const removed: CanvasOverlayRemovedNode[] = [];
	const moved: CanvasOverlayMovedNode[] = [];

	for (const item of diff.nodes) {
		if (item.kind === 'added' && item.newNode) {
			added.push({
				id: item.id,
				node: toNodeSnapshot(item.newNode),
			});
		} else if (item.kind === 'removed' && item.oldNode) {
			removed.push({
				id: item.id,
				oldNode: toNodeSnapshot(item.oldNode),
			});
		} else if (item.kind === 'text-changed' && item.oldNode && item.newNode) {
			const geometryChanged =
				item.oldNode.x !== item.newNode.x ||
				item.oldNode.y !== item.newNode.y ||
				item.oldNode.width !== item.newNode.width ||
				item.oldNode.height !== item.newNode.height ||
				item.oldNode.color !== item.newNode.color;
			changed.push({
				id: item.id,
				oldNode: toNodeSnapshot(item.oldNode),
				newNode: toNodeSnapshot(item.newNode),
				geometryChanged,
			});
		} else if (
			item.kind === 'moved-or-styled' &&
			item.oldNode &&
			item.newNode
		) {
			moved.push({
				id: item.id,
				oldBounds: {
					x: item.oldNode.x,
					y: item.oldNode.y,
					width: item.oldNode.width,
					height: item.oldNode.height,
				},
				newBounds: {
					x: item.newNode.x,
					y: item.newNode.y,
					width: item.newNode.width,
					height: item.newNode.height,
				},
			});
		}
	}

	return {
		versionLabel,
		fileName,
		added,
		changed,
		removed,
		moved,
	};
}

/**
 * Coordinates inline Canvas comparison overlays with VersionStore and canvas-diff.ts.
 */
export class CanvasDiffController {
	private readonly app: App;
	private readonly store: VersionStore;
	private readonly callbacks: CanvasDiffControllerCallbacks;

	private activeOverlay: CanvasDiffOverlay | null = null;
	private activeFilePath: string | null = null;
	private activeVersionId: string | null = null;
	private activeVersionLabel = '';

	constructor(
		app: App,
		store: VersionStore,
		callbacks: CanvasDiffControllerCallbacks,
	) {
		this.app = app;
		this.store = store;
		this.callbacks = callbacks;
	}

	/**
	 * Opens or updates the inline diff overlay directly on the target Canvas tab.
	 */
	async openComparison(
		file: TFile,
		leftId: string,
		rightId: string,
	): Promise<void> {
		const targetVersionId =
			leftId === CURRENT_SIDE_ID ? rightId : leftId;
		if (!targetVersionId || targetVersionId === CURRENT_SIDE_ID) {
			return;
		}

		const [history, oldJson, currentJson] = await Promise.all([
			this.store.getFileHistory(file),
			this.store.readVersionContent(file, targetVersionId),
			this.app.vault.read(file),
		]);

		if (oldJson === null) {
			new Notice(t('diffEmptyReadError'));
			return;
		}

		const diff = computeCanvasDiff(oldJson, currentJson);
		if (!diff) {
			new Notice(t('diffEmptyReadError'));
			return;
		}

		const versionMeta = history?.versions.find(
			(v) => v.id === targetVersionId,
		);
		const versionLabel = versionMeta?.label ?? t('diffUnknownVersion');

		const leaf = await this.ensureCanvasLeaf(file);
		if (!leaf) {
			new Notice(t('noticeCanvasOverlayAttachError'));
			return;
		}

		this.close();

		const overlayInput = mapDiffToOverlayInput(
			diff,
			versionLabel,
			file.basename,
		);
		this.activeFilePath = file.path;
		this.activeVersionId = targetVersionId;
		this.activeVersionLabel = versionLabel;

		const overlay = new CanvasDiffOverlay(leaf, overlayInput, {
			onRevertChangedNode: async (item) => {
				await this.handleRestoreOrRevertNode(
					file,
					targetVersionId,
					item.id,
					false,
				);
			},
			onRestoreRemovedNode: async (item) => {
				await this.handleRestoreOrRevertNode(
					file,
					targetVersionId,
					item.id,
					true,
				);
			},
			onClose: () => {
				if (this.activeOverlay === overlay) {
					this.activeOverlay = null;
					this.activeFilePath = null;
					this.activeVersionId = null;
					this.activeVersionLabel = '';
				}
			},
		});

		if (!overlay.isAttached()) {
			overlay.destroy();
			this.activeFilePath = null;
			this.activeVersionId = null;
			this.activeVersionLabel = '';
			new Notice(t('noticeCanvasOverlayAttachError'));
			return;
		}

		this.activeOverlay = overlay;
	}

	/**
	 * Closes the active overlay if the user navigated away from the compared Canvas file.
	 */
	handleActiveFileChange(activeFilePath: string | null): void {
		if (
			this.activeOverlay &&
			this.activeFilePath &&
			activeFilePath !== this.activeFilePath
		) {
			this.close();
		}
	}

	/**
	 * Refreshes the active overlay if the underlying Canvas file changed.
	 */
	async refreshActive(): Promise<void> {
		if (
			!this.activeOverlay ||
			!this.activeOverlay.isAttached() ||
			!this.activeFilePath ||
			!this.activeVersionId
		) {
			return;
		}

		const abstractFile = this.app.vault.getAbstractFileByPath(
			this.activeFilePath,
		);
		if (!(abstractFile instanceof TFile)) {
			this.close();
			return;
		}

		const [oldJson, currentJson] = await Promise.all([
			this.store.readVersionContent(abstractFile, this.activeVersionId),
			this.app.vault.read(abstractFile),
		]);
		if (oldJson === null) {
			this.close();
			return;
		}

		const diff = computeCanvasDiff(oldJson, currentJson);
		if (!diff) {
			return;
		}

		this.activeOverlay.update(
			mapDiffToOverlayInput(
				diff,
				this.activeVersionLabel,
				abstractFile.basename,
			),
		);
	}

	close(): void {
		const current = this.activeOverlay;
		this.activeOverlay = null;
		this.activeFilePath = null;
		this.activeVersionId = null;
		this.activeVersionLabel = '';
		current?.destroy();
	}

	destroy(): void {
		this.close();
	}

	private async handleRestoreOrRevertNode(
		file: TFile,
		versionId: string,
		nodeId: string,
		isRemovedCard: boolean,
	): Promise<void> {
		const [oldJson, currentJson] = await Promise.all([
			this.store.readVersionContent(file, versionId),
			this.app.vault.read(file),
		]);
		if (oldJson === null) {
			new Notice(t('noticeVersionReadError'));
			return;
		}

		const oldDoc = parseCanvasDocument(oldJson);
		const targetNode = oldDoc?.nodes.find((n) => n.id === nodeId);
		if (!oldDoc || !targetNode) {
			new Notice(t('noticeApplyError'));
			return;
		}

		const relatedEdges = isRemovedCard
			? oldDoc.edges.filter(
					(e) => e.fromNode === nodeId || e.toNode === nodeId,
				)
			: undefined;

		const updatedJson = restoreCanvasNode(
			currentJson,
			targetNode,
			relatedEdges,
		);
		if (updatedJson === null) {
			new Notice(t('noticeApplyError'));
			return;
		}

		const alreadySaved = await this.store.hasContentHash(file, currentJson);
		if (!alreadySaved) {
			await this.store.saveVersion(file, { kind: 'auto' });
		}

		const restoredHash = await computeContentHash(updatedJson);
		this.callbacks.onBeforeRestore(file, restoredHash);
		await this.app.vault.modify(file, updatedJson);
		this.callbacks.onContentUpdated();
		await this.refreshActive();

		new Notice(
			isRemovedCard
				? t('noticeCanvasCardRestored')
				: t('noticeCanvasCardReverted'),
		);
	}

	private async ensureCanvasLeaf(file: TFile): Promise<WorkspaceLeaf | null> {
		const canvasLeaves = this.app.workspace.getLeavesOfType('canvas');
		for (const leaf of canvasLeaves) {
			const viewFile: unknown = Reflect.get(leaf.view, 'file');
			if (viewFile instanceof TFile && viewFile.path === file.path) {
				await this.app.workspace.revealLeaf(leaf);
				return leaf;
			}
		}

		const leaf = this.app.workspace.getLeaf(false);
		await leaf.openFile(file);
		if (leaf.view.getViewType() === 'canvas') {
			return leaf;
		}
		return null;
	}
}
