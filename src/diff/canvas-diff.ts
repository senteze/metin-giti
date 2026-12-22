import { Change, diffWords } from 'diff';

/**
 * Maximum character length on either side of a modified text node for running
 * word-level `diffWords`. Beyond this threshold, the node is still marked
 * `'text-changed'`, while `diffWords` is skipped to prevent worst-case O(ND)
 * UI stalls on massive pasted documents.
 */
export const MAX_CANVAS_WORD_DIFF_CHARS = 10_000;

export type CanvasNodeType = 'text' | 'file' | 'link' | 'group';

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left';

export type CanvasEdgeEnd = 'none' | 'arrow';

export type CanvasBackgroundStyle = 'cover' | 'ratio' | 'repeat';

export type CanvasColor = string;

export interface CanvasBaseNode {
	id: string;
	type: CanvasNodeType;
	x: number;
	y: number;
	width: number;
	height: number;
	color?: CanvasColor;
}

export interface CanvasTextNode extends CanvasBaseNode {
	type: 'text';
	text: string;
	file?: undefined;
	subpath?: undefined;
	url?: undefined;
	label?: undefined;
	background?: undefined;
	backgroundStyle?: undefined;
}

export interface CanvasFileNode extends CanvasBaseNode {
	type: 'file';
	file: string;
	subpath?: string;
	text?: undefined;
	url?: undefined;
	label?: undefined;
	background?: undefined;
	backgroundStyle?: undefined;
}

export interface CanvasLinkNode extends CanvasBaseNode {
	type: 'link';
	url: string;
	text?: undefined;
	file?: undefined;
	subpath?: undefined;
	label?: undefined;
	background?: undefined;
	backgroundStyle?: undefined;
}

export interface CanvasGroupNode extends CanvasBaseNode {
	type: 'group';
	label?: string;
	background?: string;
	backgroundStyle?: CanvasBackgroundStyle;
	text?: undefined;
	file?: undefined;
	subpath?: undefined;
	url?: undefined;
}

export type CanvasNode =
	| CanvasTextNode
	| CanvasFileNode
	| CanvasLinkNode
	| CanvasGroupNode;

export interface CanvasEdge {
	id: string;
	fromNode: string;
	fromSide?: CanvasSide;
	fromEnd?: CanvasEdgeEnd;
	toNode: string;
	toSide?: CanvasSide;
	toEnd?: CanvasEdgeEnd;
	color?: CanvasColor;
	label?: string;
}

export interface CanvasDocument {
	nodes: CanvasNode[];
	edges: CanvasEdge[];
}

export type CanvasNodeChangeKind =
	| 'added'
	| 'removed'
	| 'text-changed'
	| 'moved-or-styled'
	| 'unchanged';

export type CanvasEdgeChangeKind = 'added' | 'removed' | 'unchanged';

export interface CanvasNodeDiff {
	id: string;
	kind: CanvasNodeChangeKind;
	oldNode: CanvasNode | null;
	newNode: CanvasNode | null;
	wordChanges?: Change[];
	wordDiffSkipped?: boolean;
}

export interface CanvasEdgeDiff {
	id: string;
	kind: CanvasEdgeChangeKind;
	oldEdge: CanvasEdge | null;
	newEdge: CanvasEdge | null;
}

export interface CanvasDiffStats {
	addedCount: number;
	removedCount: number;
	changedCount: number;
	movedCount: number;
	edgeAddedCount: number;
	edgeRemovedCount: number;
}

export interface CanvasDiffResult {
	nodes: CanvasNodeDiff[];
	edges: CanvasEdgeDiff[];
	stats: CanvasDiffStats;
}

const VALID_SIDES = new Set<string>(['top', 'right', 'bottom', 'left']);
const VALID_EDGE_ENDS = new Set<string>(['none', 'arrow']);
const VALID_BG_STYLES = new Set<string>(['cover', 'ratio', 'repeat']);
const UNSAFE_OBJECT_KEYS = new Set<string>([
	'__proto__',
	'constructor',
	'prototype',
]);
const CONTENT_KEYS = new Set<string>(['text', 'file', 'subpath', 'url', 'label']);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0;
}

function copySafeExtraKeys(
	source: Record<string, unknown>,
	target: Record<string, unknown>,
	excludedKeys?: ReadonlySet<string>,
): void {
	for (const key of Object.keys(source)) {
		if (UNSAFE_OBJECT_KEYS.has(key)) {
			continue;
		}
		if (excludedKeys && excludedKeys.has(key)) {
			continue;
		}
		target[key] = source[key];
	}
}

function parseCanvasNode(raw: unknown): CanvasNode | null {
	if (!isRecord(raw)) {
		return null;
	}

	const { id, type, x, y, width, height, color } = raw;
	if (
		!isNonEmptyString(id) ||
		!isFiniteNumber(x) ||
		!isFiniteNumber(y) ||
		!isFiniteNumber(width) ||
		!isFiniteNumber(height)
	) {
		return null;
	}

	if (color !== undefined && typeof color !== 'string') {
		return null;
	}

	const base: Record<string, unknown> = {};
	copySafeExtraKeys(raw, base);
	base['id'] = id;
	base['x'] = x;
	base['y'] = y;
	base['width'] = width;
	base['height'] = height;
	if (color !== undefined) {
		base['color'] = color;
	}

	switch (type) {
		case 'text': {
			if (typeof raw['text'] !== 'string') {
				return null;
			}
			base['type'] = 'text';
			base['text'] = raw['text'];
			return base as unknown as CanvasTextNode;
		}
		case 'file': {
			if (typeof raw['file'] !== 'string') {
				return null;
			}
			const subpath = raw['subpath'];
			if (subpath !== undefined && typeof subpath !== 'string') {
				return null;
			}
			base['type'] = 'file';
			base['file'] = raw['file'];
			if (subpath !== undefined) {
				base['subpath'] = subpath;
			}
			return base as unknown as CanvasFileNode;
		}
		case 'link': {
			if (typeof raw['url'] !== 'string') {
				return null;
			}
			base['type'] = 'link';
			base['url'] = raw['url'];
			return base as unknown as CanvasLinkNode;
		}
		case 'group': {
			const label = raw['label'];
			const background = raw['background'];
			const backgroundStyle = raw['backgroundStyle'];
			if (label !== undefined && typeof label !== 'string') {
				return null;
			}
			if (background !== undefined && typeof background !== 'string') {
				return null;
			}
			if (
				backgroundStyle !== undefined &&
				(typeof backgroundStyle !== 'string' ||
					!VALID_BG_STYLES.has(backgroundStyle))
			) {
				return null;
			}
			base['type'] = 'group';
			if (label !== undefined) {
				base['label'] = label;
			}
			if (background !== undefined) {
				base['background'] = background;
			}
			if (backgroundStyle !== undefined) {
				base['backgroundStyle'] = backgroundStyle;
			}
			return base as unknown as CanvasGroupNode;
		}
		default:
			return null;
	}
}

function parseCanvasEdge(raw: unknown): CanvasEdge | null {
	if (!isRecord(raw)) {
		return null;
	}

	const {
		id,
		fromNode,
		toNode,
		fromSide,
		toSide,
		fromEnd,
		toEnd,
		color,
		label,
	} = raw;

	if (
		!isNonEmptyString(id) ||
		!isNonEmptyString(fromNode) ||
		!isNonEmptyString(toNode)
	) {
		return null;
	}

	if (
		fromSide !== undefined &&
		(typeof fromSide !== 'string' || !VALID_SIDES.has(fromSide))
	) {
		return null;
	}
	if (
		toSide !== undefined &&
		(typeof toSide !== 'string' || !VALID_SIDES.has(toSide))
	) {
		return null;
	}
	if (
		fromEnd !== undefined &&
		(typeof fromEnd !== 'string' || !VALID_EDGE_ENDS.has(fromEnd))
	) {
		return null;
	}
	if (
		toEnd !== undefined &&
		(typeof toEnd !== 'string' || !VALID_EDGE_ENDS.has(toEnd))
	) {
		return null;
	}
	if (color !== undefined && typeof color !== 'string') {
		return null;
	}
	if (label !== undefined && typeof label !== 'string') {
		return null;
	}

	const edge: Record<string, unknown> = {};
	copySafeExtraKeys(raw, edge);
	edge['id'] = id;
	edge['fromNode'] = fromNode;
	edge['toNode'] = toNode;
	return edge as unknown as CanvasEdge;
}

interface ParsedCanvasInternal {
	doc: CanvasDocument;
	rawRoot: Record<string, unknown>;
}

function parseCanvasInternal(rawJson: string): ParsedCanvasInternal | null {
	if (typeof rawJson !== 'string') {
		return null;
	}

	const stripped =
		rawJson.charCodeAt(0) === 0xfeff ? rawJson.slice(1) : rawJson;
	if (stripped.trim().length === 0) {
		return null;
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(stripped);
	} catch {
		return null;
	}

	if (!isRecord(parsed)) {
		return null;
	}

	const rawNodes = parsed['nodes'];
	const rawEdges = parsed['edges'];

	if (rawNodes !== undefined && !Array.isArray(rawNodes)) {
		return null;
	}
	if (rawEdges !== undefined && !Array.isArray(rawEdges)) {
		return null;
	}

	const nodes: CanvasNode[] = [];
	if (rawNodes) {
		for (let i = 0; i < rawNodes.length; i++) {
			const node = parseCanvasNode(rawNodes[i]);
			if (!node) {
				return null;
			}
			nodes.push(node);
		}
	}

	const edges: CanvasEdge[] = [];
	if (rawEdges) {
		for (let i = 0; i < rawEdges.length; i++) {
			const edge = parseCanvasEdge(rawEdges[i]);
			if (!edge) {
				return null;
			}
			edges.push(edge);
		}
	}

	return {
		doc: { nodes, edges },
		rawRoot: parsed,
	};
}

/**
 * Safely parses and validates a JSON Canvas 1.0 document string.
 * Returns `null` without throwing on malformed, truncated, or schema-invalid JSON.
 */
export function parseCanvasDocument(rawJson: string): CanvasDocument | null {
	const internal = parseCanvasInternal(rawJson);
	return internal ? internal.doc : null;
}

function hasNodeContentChanged(oldNode: CanvasNode, newNode: CanvasNode): boolean {
	if (oldNode.type !== newNode.type) {
		return true;
	}

	switch (oldNode.type) {
		case 'text':
			return newNode.type === 'text' && oldNode.text !== newNode.text;
		case 'file':
			return (
				newNode.type === 'file' &&
				(oldNode.file !== newNode.file ||
					(oldNode.subpath ?? '') !== (newNode.subpath ?? ''))
			);
		case 'link':
			return newNode.type === 'link' && oldNode.url !== newNode.url;
		case 'group':
			return (
				newNode.type === 'group' &&
				(oldNode.label ?? '') !== (newNode.label ?? '')
			);
	}
}

function hasNodeGeometryOrStyleChanged(
	oldNode: CanvasNode,
	newNode: CanvasNode,
): boolean {
	if (
		oldNode.x !== newNode.x ||
		oldNode.y !== newNode.y ||
		oldNode.width !== newNode.width ||
		oldNode.height !== newNode.height ||
		(oldNode.color ?? '') !== (newNode.color ?? '')
	) {
		return true;
	}

	if (oldNode.type === 'group' && newNode.type === 'group') {
		if (
			(oldNode.background ?? '') !== (newNode.background ?? '') ||
			(oldNode.backgroundStyle ?? '') !== (newNode.backgroundStyle ?? '')
		) {
			return true;
		}
	}

	return false;
}

function isSameEdge(a: CanvasEdge, b: CanvasEdge): boolean {
	return (
		a.fromNode === b.fromNode &&
		a.toNode === b.toNode &&
		(a.fromSide ?? '') === (b.fromSide ?? '') &&
		(a.toSide ?? '') === (b.toSide ?? '') &&
		(a.fromEnd ?? '') === (b.fromEnd ?? '') &&
		(a.toEnd ?? '') === (b.toEnd ?? '') &&
		(a.color ?? '') === (b.color ?? '') &&
		(a.label ?? '') === (b.label ?? '')
	);
}

/**
 * Computes structural O(N) node and edge differences between two JSON Canvas 1.0 documents.
 * Returns `null` if either input is malformed JSON.
 */
export function computeCanvasDiff(
	oldJson: string,
	newJson: string,
): CanvasDiffResult | null {
	const oldDoc = parseCanvasDocument(oldJson);
	const newDoc = parseCanvasDocument(newJson);
	if (!oldDoc || !newDoc) {
		return null;
	}

	const oldNodesById = new Map<string, CanvasNode>();
	for (let i = 0; i < oldDoc.nodes.length; i++) {
		const node = oldDoc.nodes[i];
		if (node && !oldNodesById.has(node.id)) {
			oldNodesById.set(node.id, node);
		}
	}

	const newNodesById = new Map<string, CanvasNode>();
	for (let i = 0; i < newDoc.nodes.length; i++) {
		const node = newDoc.nodes[i];
		if (node && !newNodesById.has(node.id)) {
			newNodesById.set(node.id, node);
		}
	}

	const nodeDiffs: CanvasNodeDiff[] = [];
	const stats: CanvasDiffStats = {
		addedCount: 0,
		removedCount: 0,
		changedCount: 0,
		movedCount: 0,
		edgeAddedCount: 0,
		edgeRemovedCount: 0,
	};

	const processedNodeIds = new Set<string>();

	for (const [id, oldNode] of oldNodesById) {
		processedNodeIds.add(id);
		const newNode = newNodesById.get(id);

		if (!newNode) {
			stats.removedCount += 1;
			nodeDiffs.push({
				id,
				kind: 'removed',
				oldNode,
				newNode: null,
			});
			continue;
		}

		if (hasNodeContentChanged(oldNode, newNode)) {
			stats.changedCount += 1;
			const item: CanvasNodeDiff = {
				id,
				kind: 'text-changed',
				oldNode,
				newNode,
			};

			if (oldNode.type === 'text' && newNode.type === 'text') {
				if (
					oldNode.text.length <= MAX_CANVAS_WORD_DIFF_CHARS &&
					newNode.text.length <= MAX_CANVAS_WORD_DIFF_CHARS
				) {
					item.wordChanges = diffWords(oldNode.text, newNode.text);
				} else {
					item.wordDiffSkipped = true;
				}
			}

			nodeDiffs.push(item);
			continue;
		}

		if (hasNodeGeometryOrStyleChanged(oldNode, newNode)) {
			stats.movedCount += 1;
			nodeDiffs.push({
				id,
				kind: 'moved-or-styled',
				oldNode,
				newNode,
			});
			continue;
		}

		nodeDiffs.push({
			id,
			kind: 'unchanged',
			oldNode,
			newNode,
		});
	}

	for (const [id, newNode] of newNodesById) {
		if (processedNodeIds.has(id)) {
			continue;
		}
		stats.addedCount += 1;
		nodeDiffs.push({
			id,
			kind: 'added',
			oldNode: null,
			newNode,
		});
	}

	const oldEdgesById = new Map<string, CanvasEdge>();
	for (let i = 0; i < oldDoc.edges.length; i++) {
		const edge = oldDoc.edges[i];
		if (edge && !oldEdgesById.has(edge.id)) {
			oldEdgesById.set(edge.id, edge);
		}
	}

	const newEdgesById = new Map<string, CanvasEdge>();
	for (let i = 0; i < newDoc.edges.length; i++) {
		const edge = newDoc.edges[i];
		if (edge && !newEdgesById.has(edge.id)) {
			newEdgesById.set(edge.id, edge);
		}
	}

	const edgeDiffs: CanvasEdgeDiff[] = [];
	const processedEdgeIds = new Set<string>();

	for (const [id, oldEdge] of oldEdgesById) {
		processedEdgeIds.add(id);
		const newEdge = newEdgesById.get(id);

		if (!newEdge) {
			stats.edgeRemovedCount += 1;
			edgeDiffs.push({
				id,
				kind: 'removed',
				oldEdge,
				newEdge: null,
			});
			continue;
		}

		if (isSameEdge(oldEdge, newEdge)) {
			edgeDiffs.push({
				id,
				kind: 'unchanged',
				oldEdge,
				newEdge,
			});
		} else {
			stats.edgeRemovedCount += 1;
			stats.edgeAddedCount += 1;
			edgeDiffs.push({
				id,
				kind: 'removed',
				oldEdge,
				newEdge: null,
			});
			edgeDiffs.push({
				id,
				kind: 'added',
				oldEdge: null,
				newEdge,
			});
		}
	}

	for (const [id, newEdge] of newEdgesById) {
		if (processedEdgeIds.has(id)) {
			continue;
		}
		stats.edgeAddedCount += 1;
		edgeDiffs.push({
			id,
			kind: 'added',
			oldEdge: null,
			newEdge,
		});
	}

	return {
		nodes: nodeDiffs,
		edges: edgeDiffs,
		stats,
	};
}

function mergeRestoredContentIntoExistingNode(
	existingNode: CanvasNode,
	targetNode: CanvasNode,
): CanvasNode {
	const merged: Record<string, unknown> = {};
	copySafeExtraKeys(
		existingNode as unknown as Record<string, unknown>,
		merged,
		CONTENT_KEYS,
	);

	merged['id'] = existingNode.id;
	merged['type'] = targetNode.type;
	merged['x'] = existingNode.x;
	merged['y'] = existingNode.y;
	merged['width'] = existingNode.width;
	merged['height'] = existingNode.height;

	if (targetNode.type !== 'group') {
		delete merged['background'];
		delete merged['backgroundStyle'];
	}

	switch (targetNode.type) {
		case 'text':
			merged['text'] = targetNode.text;
			break;
		case 'file':
			merged['file'] = targetNode.file;
			if (targetNode.subpath !== undefined) {
				merged['subpath'] = targetNode.subpath;
			}
			break;
		case 'link':
			merged['url'] = targetNode.url;
			break;
		case 'group':
			if (targetNode.label !== undefined) {
				merged['label'] = targetNode.label;
			}
			break;
	}

	return merged as unknown as CanvasNode;
}

/**
 * Restores a single Canvas node into `currentJson`:
 * - If `targetNode.id` is absent from `currentJson`, appends `targetNode` and any
 *   `relatedEdges` connected to `targetNode.id` whose opposite endpoint also exists.
 * - If `targetNode.id` already exists in `currentJson`, restores its historical content
 *   (`text`, `file`/`subpath`, `url`, `label`) while preserving its current `x`, `y`,
 *   `width`, `height`, and styling.
 *
 * Returns serialized JSON Canvas string, or `null` if `currentJson` or `targetNode` is invalid.
 */
export function restoreCanvasNode(
	currentJson: string,
	targetNode: CanvasNode,
	relatedEdges?: CanvasEdge[],
): string | null {
	const parsedCurrent = parseCanvasInternal(currentJson);
	if (!parsedCurrent) {
		return null;
	}

	const validatedTarget = parseCanvasNode(targetNode);
	if (!validatedTarget) {
		return null;
	}

	const { doc, rawRoot } = parsedCurrent;
	const updatedNodes: CanvasNode[] = [];
	let foundExisting = false;

	for (let i = 0; i < doc.nodes.length; i++) {
		const node = doc.nodes[i];
		if (!node) {
			continue;
		}
		if (!foundExisting && node.id === validatedTarget.id) {
			foundExisting = true;
			updatedNodes.push(
				mergeRestoredContentIntoExistingNode(node, validatedTarget),
			);
		} else {
			updatedNodes.push(node);
		}
	}

	if (!foundExisting) {
		updatedNodes.push(validatedTarget);
	}

	const activeNodeIds = new Set<string>();
	for (let i = 0; i < updatedNodes.length; i++) {
		const node = updatedNodes[i];
		if (node) {
			activeNodeIds.add(node.id);
		}
	}

	const updatedEdges = [...doc.edges];
	if (relatedEdges && relatedEdges.length > 0) {
		const existingEdgeIds = new Set<string>();
		for (let i = 0; i < updatedEdges.length; i++) {
			const edge = updatedEdges[i];
			if (edge) {
				existingEdgeIds.add(edge.id);
			}
		}

		for (let i = 0; i < relatedEdges.length; i++) {
			const candidate = parseCanvasEdge(relatedEdges[i]);
			if (!candidate) {
				continue;
			}
			if (
				candidate.fromNode !== validatedTarget.id &&
				candidate.toNode !== validatedTarget.id
			) {
				continue;
			}
			if (
				!activeNodeIds.has(candidate.fromNode) ||
				!activeNodeIds.has(candidate.toNode)
			) {
				continue;
			}
			if (existingEdgeIds.has(candidate.id)) {
				continue;
			}
			existingEdgeIds.add(candidate.id);
			updatedEdges.push(candidate);
		}
	}

	const outputRoot: Record<string, unknown> = {};
	copySafeExtraKeys(rawRoot, outputRoot);
	outputRoot['nodes'] = updatedNodes;
	outputRoot['edges'] = updatedEdges;

	return JSON.stringify(outputRoot, null, '\t');
}
