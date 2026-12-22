import { describe, expect, it } from 'vitest';
import {
	CanvasDocument,
	CanvasEdge,
	CanvasNode,
	CanvasSide,
	computeCanvasDiff,
	parseCanvasDocument,
	restoreCanvasNode,
} from '../../src/diff/canvas-diff';

const SIDES: readonly CanvasSide[] = ['top', 'right', 'bottom', 'left'];

function buildSyntheticNode(index: number, variant: 'v1' | 'v2'): CanvasNode {
	const id = `node_${index}`;
	const col = index % 25;
	const row = Math.floor(index / 25);
	const baseX = col * 340;
	const baseY = row * 220;
	const kindMod = index % 20;

	if (kindMod === 0) {
		return {
			id,
			type: 'group',
			x: baseX - 40,
			y: baseY - 40,
			width: 980,
			height: 620,
			color: String((index % 6) + 1),
			label: `Küme #${index} (${variant})`,
		};
	}

	if (kindMod === 5 || kindMod === 15) {
		return {
			id,
			type: 'file',
			x: baseX,
			y: baseY,
			width: 280,
			height: 160,
			file: `arastirma/bolum-${index % 30}/not-${index}.md`,
			subpath: `#baslik-${index}-${variant}`,
		};
	}

	if (kindMod === 10) {
		return {
			id,
			type: 'link',
			x: baseX,
			y: baseY,
			width: 280,
			height: 140,
			url: `https://kaynak.ornek.org/makale/${index}?rev=${variant}`,
		};
	}

	return {
		id,
		type: 'text',
		x: baseX,
		y: baseY,
		width: 280,
		height: 160,
		color: index % 4 === 0 ? String((index % 6) + 1) : undefined,
		text:
			`### Kart ${index}\n` +
			`Metin Giti zihin haritası düğümü #${index} (${variant}). ` +
			`Doğrusal sürüm geçmişi, yapısal fark analizi ve tek kart kurtarma akışı için örnek içerik.`,
	};
}

function generateLargeMindMapFixture(): {
	oldJson: string;
	newJson: string;
	oldDoc: CanvasDocument;
	deletedNodeSample: CanvasNode;
	editedTextNodeOldSample: CanvasNode;
} {
	const oldNodes: CanvasNode[] = [];
	for (let i = 0; i < 500; i++) {
		oldNodes.push(buildSyntheticNode(i, 'v1'));
	}

	const oldEdges: CanvasEdge[] = [];
	// 499 tree backbone edges + 201 cross-cluster links = 700 edges
	for (let i = 1; i < 500; i++) {
		const parentIdx = Math.floor((i - 1) / 3);
		oldEdges.push({
			id: `edge_tree_${i}`,
			fromNode: `node_${parentIdx}`,
			fromSide: SIDES[i % 4],
			toNode: `node_${i}`,
			toSide: SIDES[(i + 2) % 4],
			toEnd: 'arrow',
			label: i % 10 === 0 ? `dal-${i}` : undefined,
		});
	}
	for (let k = 0; k < 201; k++) {
		const fromIdx = (k * 7) % 500;
		const toIdx = (fromIdx + 37 + (k % 13)) % 500;
		oldEdges.push({
			id: `edge_cross_${k}`,
			fromNode: `node_${fromIdx}`,
			fromSide: 'right',
			toNode: `node_${toIdx}`,
			toSide: 'left',
			color: k % 5 === 0 ? '4' : undefined,
		});
	}

	// Build v2 with realistic mind-map edits:
	// - Indices 0..19 (20 nodes): deleted
	// - Indices 20..49 (30 nodes): content changed ('text-changed')
	// - Indices 50..89 (40 nodes): moved or restyled ('moved-or-styled')
	// - Indices 90..499 (410 nodes): unchanged
	// - Indices 500..519 (20 nodes): newly added (total remains 500 nodes)
	const deletedIds = new Set<string>();
	for (let i = 0; i < 20; i++) {
		deletedIds.add(`node_${i}`);
	}

	const newNodes: CanvasNode[] = [];
	for (let i = 20; i < 500; i++) {
		const base = oldNodes[i]!;
		if (i < 50) {
			newNodes.push(buildSyntheticNode(i, 'v2'));
		} else if (i < 90) {
			newNodes.push({
				...base,
				x: base.x + 45,
				y: base.y - 30,
				color: '6',
			});
		} else {
			newNodes.push(base);
		}
	}

	for (let i = 500; i < 520; i++) {
		newNodes.push(buildSyntheticNode(i, 'v2'));
	}

	// Keep edges whose endpoints weren't deleted, remove 15 extra cross edges, and add new edges to reach 700
	const survivingEdges = oldEdges.filter(
		(e, idx) =>
			!deletedIds.has(e.fromNode) &&
			!deletedIds.has(e.toNode) &&
			idx < oldEdges.length - 15,
	);
	const newEdges: CanvasEdge[] = [...survivingEdges];
	let addedEdgeIdx = 0;
	while (newEdges.length < 700) {
		const fromIdx = 500 + (addedEdgeIdx % 20);
		const toIdx = 20 + ((addedEdgeIdx * 11) % 480);
		newEdges.push({
			id: `edge_added_${addedEdgeIdx}`,
			fromNode: `node_${fromIdx}`,
			fromSide: 'bottom',
			toNode: `node_${toIdx}`,
			toSide: 'top',
			toEnd: 'arrow',
		});
		addedEdgeIdx += 1;
	}

	const oldDoc: CanvasDocument = { nodes: oldNodes, edges: oldEdges };
	const newDoc: CanvasDocument = { nodes: newNodes, edges: newEdges };

	const deletedNodeSample = oldNodes[4]!; // text node with tree/cross edges
	const editedTextNodeOldSample = oldNodes[21]!; // text node modified in v2

	return {
		oldJson: JSON.stringify(oldDoc, null, '\t'),
		newJson: JSON.stringify(newDoc, null, '\t'),
		oldDoc,
		deletedNodeSample,
		editedTextNodeOldSample,
	};
}

function formatMs(ms: number): string {
	return `${ms.toFixed(2)} ms`;
}

function formatKb(text: string): string {
	const bytes = new TextEncoder().encode(text).byteLength;
	return `${(bytes / 1024).toFixed(1)} KB`;
}

describe('JSON Canvas Diff & Single-Card Recovery Stress Benchmark', () => {
	it('diffs and restores a 500-node + 700-edge mind map well under 50 ms', () => {
		const fixture = generateLargeMindMapFixture();
		expect(fixture.oldDoc.nodes).toHaveLength(500);
		expect(fixture.oldDoc.edges).toHaveLength(700);

		// 1. Cold + averaged computeCanvasDiff benchmark
		const tColdDiff = performance.now();
		const diff = computeCanvasDiff(fixture.oldJson, fixture.newJson);
		const coldDiffMs = performance.now() - tColdDiff;

		expect(diff).not.toBeNull();
		expect(diff!.stats.addedCount).toBe(20);
		expect(diff!.stats.removedCount).toBe(20);
		expect(diff!.stats.changedCount).toBe(30);
		expect(diff!.stats.movedCount).toBe(40);
		expect(diff!.stats.edgeAddedCount).toBeGreaterThan(0);
		expect(diff!.stats.edgeRemovedCount).toBeGreaterThan(0);

		const iterations = 10;
		const tBatchDiff = performance.now();
		for (let i = 0; i < iterations; i++) {
			computeCanvasDiff(fixture.oldJson, fixture.newJson);
		}
		const avgDiffMs = (performance.now() - tBatchDiff) / iterations;

		// 2. Restore a deleted card + surviving historical edges from the 700-edge list
		const tRestoreDeleted = performance.now();
		const restoredDeletedJson = restoreCanvasNode(
			fixture.newJson,
			fixture.deletedNodeSample,
			fixture.oldDoc.edges,
		);
		const restoreDeletedMs = performance.now() - tRestoreDeleted;

		expect(restoredDeletedJson).not.toBeNull();
		const afterDeletedDoc = parseCanvasDocument(restoredDeletedJson!)!;
		expect(afterDeletedDoc.nodes).toHaveLength(501);
		expect(
			afterDeletedDoc.nodes.some(
				(n) => n.id === fixture.deletedNodeSample.id,
			),
		).toBe(true);

		// 3. Revert an existing modified text card without moving it
		const tRevertText = performance.now();
		const revertedTextJson = restoreCanvasNode(
			fixture.newJson,
			fixture.editedTextNodeOldSample,
		);
		const revertTextMs = performance.now() - tRevertText;

		expect(revertedTextJson).not.toBeNull();
		const afterRevertDoc = parseCanvasDocument(revertedTextJson!)!;
		expect(afterRevertDoc.nodes).toHaveLength(500);
		const revertedCard = afterRevertDoc.nodes.find(
			(n) => n.id === fixture.editedTextNodeOldSample.id,
		);
		expect(revertedCard?.type).toBe('text');
		if (
			revertedCard?.type === 'text' &&
			fixture.editedTextNodeOldSample.type === 'text'
		) {
			expect(revertedCard.text).toBe(
				fixture.editedTextNodeOldSample.text,
			);
		}

		console.info(
			`\n[Canvas Stress Benchmark — 500 Nodes + 700 Edges]\n` +
				`  payload: old=${formatKb(fixture.oldJson)} | new=${formatKb(fixture.newJson)}\n` +
				`  computeCanvasDiff: cold=${formatMs(coldDiffMs)} | avg(${iterations}x)=${formatMs(avgDiffMs)} (target < 50 ms)\n` +
				`  restoreCanvasNode (deleted card + edge filter over 700 edges): ${formatMs(restoreDeletedMs)} (target < 50 ms)\n` +
				`  restoreCanvasNode (revert existing text card in-place): ${formatMs(revertTextMs)} (target < 50 ms)\n` +
				`  stats: +${diff!.stats.addedCount} / -${diff!.stats.removedCount} / ~${diff!.stats.changedCount} changed / ->${diff!.stats.movedCount} moved | edges +${diff!.stats.edgeAddedCount} / -${diff!.stats.edgeRemovedCount}`,
		);

		expect(avgDiffMs).toBeLessThan(50);
		expect(coldDiffMs).toBeLessThan(50);
		expect(restoreDeletedMs).toBeLessThan(50);
		expect(revertTextMs).toBeLessThan(50);
	});
});
