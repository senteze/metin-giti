import { App, WorkspaceLeaf } from 'obsidian';
import { TIMELINE_VIEW_TYPE } from './timeline-view';

interface CollapsibleSplit {
	collapsed: boolean;
	collapse?: () => void;
	expand?: () => void;
}

function asCollapsible(split: unknown): CollapsibleSplit | null {
	if (split && typeof split === 'object' && 'collapsed' in split) {
		return split as CollapsibleSplit;
	}
	return null;
}

/**
 * Returns the first Metin Giti timeline leaf, if one exists in the workspace.
 */
export function getTimelineLeaf(app: App): WorkspaceLeaf | null {
	return app.workspace.getLeavesOfType(TIMELINE_VIEW_TYPE)[0] ?? null;
}

/**
 * Returns the collapsible sidebar (left or right) hosting the leaf, or null
 * when the leaf lives in the main editor area or a popout window.
 */
function getHostSidebar(app: App, leaf: WorkspaceLeaf): CollapsibleSplit | null {
	const root = leaf.getRoot();
	if (root === app.workspace.rightSplit) {
		return asCollapsible(app.workspace.rightSplit);
	}
	if (root === app.workspace.leftSplit) {
		return asCollapsible(app.workspace.leftSplit);
	}
	return null;
}

/**
 * True when the timeline leaf is actually visible to the user: its sidebar is
 * expanded and it is the selected tab inside its tab group.
 */
export function isTimelineVisible(app: App): boolean {
	const leaf = getTimelineLeaf(app);
	if (!leaf) {
		return false;
	}
	const sidebar = getHostSidebar(app, leaf);
	if (sidebar?.collapsed) {
		return false;
	}
	const containerEl = leaf.view?.containerEl;
	return Boolean(containerEl && containerEl.isShown());
}

/**
 * Expands the sidebar hosting the given leaf (if it is collapsed).
 */
export function expandLeafSidebar(app: App, leaf: WorkspaceLeaf): void {
	const sidebar = getHostSidebar(app, leaf);
	if (sidebar?.collapsed && typeof sidebar.expand === 'function') {
		sidebar.expand();
	}
}

/**
 * Hides the timeline: collapses its sidebar when it lives in one; otherwise
 * (main area / popout) closes only the timeline tab.
 */
export function hideTimeline(app: App): void {
	const leaf = getTimelineLeaf(app);
	if (!leaf) {
		return;
	}
	const sidebar = getHostSidebar(app, leaf);
	if (sidebar) {
		if (!sidebar.collapsed && typeof sidebar.collapse === 'function') {
			sidebar.collapse();
		}
		return;
	}
	leaf.detach();
}
