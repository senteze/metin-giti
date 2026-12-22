import { describe, expect, it } from 'vitest';
import {
	CanvasDocument,
	CanvasEdge,
	CanvasNode,
	MAX_CANVAS_WORD_DIFF_CHARS,
	computeCanvasDiff,
	parseCanvasDocument,
	restoreCanvasNode,
} from '../src/diff/canvas-diff';

function serializeCanvas(doc: Partial<CanvasDocument>): string {
	return JSON.stringify(doc, null, '\t');
}

describe('canvas-diff', () => {
	describe('parseCanvasDocument', () => {
		it('parses all JSON Canvas 1.0 node types and edge attributes accurately', () => {
			const raw = serializeCanvas({
				nodes: [
					{
						id: 't1',
						type: 'text',
						x: -120,
						y: 40,
						width: 260,
						height: 140,
						color: '1',
						text: '# Fikir\nİlk taslak metni',
					},
					{
						id: 'f1',
						type: 'file',
						x: 200,
						y: 40,
						width: 300,
						height: 200,
						file: 'notlar/arastirma.md',
						subpath: '#kaynakca',
					},
					{
						id: 'l1',
						type: 'link',
						x: 200,
						y: 300,
						width: 300,
						height: 160,
						color: '#4a90e2',
						url: 'https://jsoncanvas.org/spec/1.0/',
					},
					{
						id: 'g1',
						type: 'group',
						x: -160,
						y: 0,
						width: 720,
						height: 520,
						label: 'Araştırma Kümesi',
						background: 'gorseller/arkaplan.png',
						backgroundStyle: 'cover',
					},
				],
				edges: [
					{
						id: 'e1',
						fromNode: 't1',
						fromSide: 'right',
						fromEnd: 'none',
						toNode: 'f1',
						toSide: 'left',
						toEnd: 'arrow',
						color: '2',
						label: 'referans',
					},
				],
			});

			const parsed = parseCanvasDocument(raw);
			expect(parsed).not.toBeNull();
			expect(parsed?.nodes).toHaveLength(4);
			expect(parsed?.edges).toHaveLength(1);

			const textNode = parsed?.nodes[0];
			expect(textNode?.type).toBe('text');
			if (textNode?.type === 'text') {
				expect(textNode.text).toBe('# Fikir\nİlk taslak metni');
			}

			const fileNode = parsed?.nodes[1];
			expect(fileNode?.type).toBe('file');
			if (fileNode?.type === 'file') {
				expect(fileNode.file).toBe('notlar/arastirma.md');
				expect(fileNode.subpath).toBe('#kaynakca');
			}

			const linkNode = parsed?.nodes[2];
			expect(linkNode?.type).toBe('link');
			if (linkNode?.type === 'link') {
				expect(linkNode.url).toBe('https://jsoncanvas.org/spec/1.0/');
			}

			const groupNode = parsed?.nodes[3];
			expect(groupNode?.type).toBe('group');
			if (groupNode?.type === 'group') {
				expect(groupNode.label).toBe('Araştırma Kümesi');
				expect(groupNode.backgroundStyle).toBe('cover');
			}
		});

		it('normalizes omitted nodes/edges arrays and strips leading UTF-8 BOM', () => {
			expect(parseCanvasDocument('{}')).toEqual({ nodes: [], edges: [] });
			expect(parseCanvasDocument('{"nodes":[]}')).toEqual({
				nodes: [],
				edges: [],
			});
			expect(parseCanvasDocument('{"edges":[]}')).toEqual({
				nodes: [],
				edges: [],
			});
			expect(
				parseCanvasDocument('\uFEFF{"nodes":[],"edges":[]}'),
			).toEqual({
				nodes: [],
				edges: [],
			});
		});

		it('returns null without throwing on malformed, truncated, or schema-invalid JSON', () => {
			const invalidPayloads = [
				'',
				'   ',
				'{ broken json',
				'{"nodes":[{"id":"n1","type":"text"',
				'null',
				'[]',
				'42',
				'"canvas"',
				'{"nodes":"not-an-array"}',
				'{"edges":123}',
				'{"nodes":[null]}',
				'{"nodes":[{"id":"","type":"text","x":0,"y":0,"width":100,"height":100,"text":"a"}]}',
				'{"nodes":[{"id":"n1","type":"unknown","x":0,"y":0,"width":100,"height":100}]}',
				'{"nodes":[{"id":"n1","type":"text","x":"0","y":0,"width":100,"height":100,"text":"a"}]}',
				'{"nodes":[{"id":"n1","type":"text","x":0,"y":0,"width":100,"height":100}]}',
				'{"nodes":[{"id":"n1","type":"file","x":0,"y":0,"width":100,"height":100}]}',
				'{"nodes":[{"id":"n1","type":"link","x":0,"y":0,"width":100,"height":100}]}',
				'{"nodes":[{"id":"n1","type":"group","x":0,"y":0,"width":100,"height":100,"backgroundStyle":"stretch"}]}',
				'{"edges":[{"id":"e1","fromNode":"a"}]}',
				'{"edges":[{"id":"e1","fromNode":"a","toNode":"b","fromSide":"center"}]}',
				'{"edges":[{"id":"e1","fromNode":"a","toNode":"b","toEnd":"circle"}]}',
			];

			for (const payload of invalidPayloads) {
				expect(parseCanvasDocument(payload)).toBeNull();
			}
		});
	});

	describe('computeCanvasDiff', () => {
		it('detects added, removed, text-changed, moved-or-styled, and unchanged cards across all 4 node types', () => {
			const oldJson = serializeCanvas({
				nodes: [
					{
						id: 'keep-text',
						type: 'text',
						x: 0,
						y: 0,
						width: 200,
						height: 100,
						text: 'Sabit kart',
					},
					{
						id: 'edit-text',
						type: 'text',
						x: 250,
						y: 0,
						width: 200,
						height: 100,
						text: 'Hızlı kahverengi tilki',
					},
					{
						id: 'edit-file',
						type: 'file',
						x: 500,
						y: 0,
						width: 240,
						height: 120,
						file: 'notlar/eski.md',
						subpath: '#giris',
					},
					{
						id: 'edit-link',
						type: 'link',
						x: 0,
						y: 200,
						width: 240,
						height: 120,
						url: 'https://eski.ornek.org',
					},
					{
						id: 'edit-group',
						type: 'group',
						x: -50,
						y: -50,
						width: 900,
						height: 500,
						label: 'Eski Grup',
					},
					{
						id: 'move-card',
						type: 'file',
						x: 100,
						y: 400,
						width: 200,
						height: 120,
						color: '1',
						file: 'notlar/sabit.md',
					},
					{
						id: 'style-group',
						type: 'group',
						x: 400,
						y: 400,
						width: 300,
						height: 300,
						label: 'Aynı Etiket',
						background: 'bg-v1.png',
						backgroundStyle: 'cover',
					},
					{
						id: 'remove-me',
						type: 'text',
						x: 800,
						y: 100,
						width: 200,
						height: 100,
						text: 'Silinecek kart',
					},
				],
				edges: [
					{ id: 'e-keep', fromNode: 'keep-text', toNode: 'edit-text' },
					{ id: 'e-del', fromNode: 'edit-text', toNode: 'remove-me' },
				],
			});

			const newJson = serializeCanvas({
				nodes: [
					{
						id: 'keep-text',
						type: 'text',
						x: 0,
						y: 0,
						width: 200,
						height: 100,
						text: 'Sabit kart',
					},
					{
						id: 'edit-text',
						type: 'text',
						x: 260, // moved AND text edited -> must prioritize text-changed
						y: 10,
						width: 220,
						height: 110,
						text: 'Yavaş kahverengi köpek',
					},
					{
						id: 'edit-file',
						type: 'file',
						x: 500,
						y: 0,
						width: 240,
						height: 120,
						file: 'notlar/eski.md',
						subpath: '#sonuc',
					},
					{
						id: 'edit-link',
						type: 'link',
						x: 0,
						y: 200,
						width: 240,
						height: 120,
						url: 'https://yeni.ornek.org',
					},
					{
						id: 'edit-group',
						type: 'group',
						x: -50,
						y: -50,
						width: 900,
						height: 500,
						label: 'Yeni Grup',
					},
					{
						id: 'move-card',
						type: 'file',
						x: 180,
						y: 420,
						width: 200,
						height: 120,
						color: '4',
						file: 'notlar/sabit.md',
					},
					{
						id: 'style-group',
						type: 'group',
						x: 400,
						y: 400,
						width: 300,
						height: 300,
						label: 'Aynı Etiket',
						background: 'bg-v2.png',
						backgroundStyle: 'ratio',
					},
					{
						id: 'added-link',
						type: 'link',
						x: 900,
						y: 250,
						width: 260,
						height: 120,
						url: 'https://obsidian.md',
					},
				],
				edges: [
					{ id: 'e-keep', fromNode: 'keep-text', toNode: 'edit-text' },
					{ id: 'e-add', fromNode: 'edit-text', toNode: 'added-link' },
				],
			});

			const diff = computeCanvasDiff(oldJson, newJson);
			expect(diff).not.toBeNull();

			const byId = new Map(diff!.nodes.map((n) => [n.id, n]));
			expect(byId.get('keep-text')?.kind).toBe('unchanged');
			expect(byId.get('edit-text')?.kind).toBe('text-changed');
			expect(byId.get('edit-file')?.kind).toBe('text-changed');
			expect(byId.get('edit-link')?.kind).toBe('text-changed');
			expect(byId.get('edit-group')?.kind).toBe('text-changed');
			expect(byId.get('move-card')?.kind).toBe('moved-or-styled');
			expect(byId.get('style-group')?.kind).toBe('moved-or-styled');
			expect(byId.get('remove-me')?.kind).toBe('removed');
			expect(byId.get('added-link')?.kind).toBe('added');

			// Word-level diff computed only for text nodes
			const textChanges = byId.get('edit-text')?.wordChanges;
			expect(textChanges).toBeDefined();
			expect(
				textChanges?.some((c) => c.removed && c.value.includes('Hızlı')),
			).toBe(true);
			expect(
				textChanges?.some((c) => c.added && c.value.includes('Yavaş')),
			).toBe(true);
			expect(byId.get('edit-file')?.wordChanges).toBeUndefined();
			expect(byId.get('edit-link')?.wordChanges).toBeUndefined();
			expect(byId.get('edit-group')?.wordChanges).toBeUndefined();

			// Stats summary
			expect(diff!.stats).toEqual({
				addedCount: 1,
				removedCount: 1,
				changedCount: 4,
				movedCount: 2,
				edgeAddedCount: 1,
				edgeRemovedCount: 1,
			});

			// Edges
			expect(
				diff!.edges.map((e) => ({ id: e.id, kind: e.kind })),
			).toEqual([
				{ id: 'e-keep', kind: 'unchanged' },
				{ id: 'e-del', kind: 'removed' },
				{ id: 'e-add', kind: 'added' },
			]);
		});

		it('records modified in-place edges (same id, new endpoint or label) as removed + added', () => {
			const oldJson = serializeCanvas({
				nodes: [
					{
						id: 'a',
						type: 'text',
						x: 0,
						y: 0,
						width: 100,
						height: 80,
						text: 'A',
					},
					{
						id: 'b',
						type: 'text',
						x: 200,
						y: 0,
						width: 100,
						height: 80,
						text: 'B',
					},
					{
						id: 'c',
						type: 'text',
						x: 200,
						y: 200,
						width: 100,
						height: 80,
						text: 'C',
					},
				],
				edges: [
					{
						id: 'e1',
						fromNode: 'a',
						toNode: 'b',
						label: 'eski',
					},
				],
			});

			const newJson = serializeCanvas({
				nodes: [
					{
						id: 'a',
						type: 'text',
						x: 0,
						y: 0,
						width: 100,
						height: 80,
						text: 'A',
					},
					{
						id: 'b',
						type: 'text',
						x: 200,
						y: 0,
						width: 100,
						height: 80,
						text: 'B',
					},
					{
						id: 'c',
						type: 'text',
						x: 200,
						y: 200,
						width: 100,
						height: 80,
						text: 'C',
					},
				],
				edges: [
					{
						id: 'e1',
						fromNode: 'a',
						toNode: 'c',
						label: 'yeni',
					},
				],
			});

			const diff = computeCanvasDiff(oldJson, newJson);
			expect(diff).not.toBeNull();
			expect(diff!.stats.edgeRemovedCount).toBe(1);
			expect(diff!.stats.edgeAddedCount).toBe(1);
			expect(diff!.edges).toHaveLength(2);
			expect(diff!.edges[0]?.kind).toBe('removed');
			expect(diff!.edges[0]?.oldEdge?.toNode).toBe('b');
			expect(diff!.edges[1]?.kind).toBe('added');
			expect(diff!.edges[1]?.newEdge?.toNode).toBe('c');
		});

		it('skips expensive diffWords when text card exceeds MAX_CANVAS_WORD_DIFF_CHARS', () => {
			const hugeOld = 'kelime '.repeat(
				Math.ceil((MAX_CANVAS_WORD_DIFF_CHARS + 2000) / 7),
			);
			const hugeNew = 'degisik '.repeat(
				Math.ceil((MAX_CANVAS_WORD_DIFF_CHARS + 2000) / 8),
			);

			expect(hugeOld.length).toBeGreaterThan(MAX_CANVAS_WORD_DIFF_CHARS);
			expect(hugeNew.length).toBeGreaterThan(MAX_CANVAS_WORD_DIFF_CHARS);

			const oldJson = serializeCanvas({
				nodes: [
					{
						id: 'big',
						type: 'text',
						x: 0,
						y: 0,
						width: 600,
						height: 800,
						text: hugeOld,
					},
				],
				edges: [],
			});

			const newJson = serializeCanvas({
				nodes: [
					{
						id: 'big',
						type: 'text',
						x: 0,
						y: 0,
						width: 600,
						height: 800,
						text: hugeNew,
					},
				],
				edges: [],
			});

			const t0 = performance.now();
			const diff = computeCanvasDiff(oldJson, newJson);
			const elapsed = performance.now() - t0;

			expect(diff).not.toBeNull();
			expect(diff!.stats.changedCount).toBe(1);
			expect(diff!.nodes[0]?.kind).toBe('text-changed');
			expect(diff!.nodes[0]?.wordDiffSkipped).toBe(true);
			expect(diff!.nodes[0]?.wordChanges).toBeUndefined();
			expect(elapsed).toBeLessThan(50);
		});

		it('returns null when either oldJson or newJson is malformed', () => {
			const valid = serializeCanvas({ nodes: [], edges: [] });
			expect(computeCanvasDiff('{broken', valid)).toBeNull();
			expect(computeCanvasDiff(valid, '{broken')).toBeNull();
		});
	});

	describe('restoreCanvasNode', () => {
		it('re-inserts a deleted card and restores only related edges whose both endpoints exist', () => {
			const currentJson = serializeCanvas({
				nodes: [
					{
						id: 'hub',
						type: 'text',
						x: 0,
						y: 0,
						width: 220,
						height: 120,
						text: 'Merkez Kart',
					},
					{
						id: 'peer',
						type: 'file',
						x: 400,
						y: 0,
						width: 220,
						height: 120,
						file: 'notlar/kaynak.md',
					},
				],
				edges: [
					{
						id: 'e-existing',
						fromNode: 'hub',
						toNode: 'peer',
					},
				],
			});

			const deletedCard: CanvasNode = {
				id: 'restored-card',
				type: 'text',
				x: 200,
				y: 260,
				width: 260,
				height: 140,
				color: '3',
				text: 'Kurtarılan önemli fikir',
			};

			const historicalEdges: CanvasEdge[] = [
				// Valid: hub exists and restored-card is being restored
				{
					id: 'e-from-hub',
					fromNode: 'hub',
					fromSide: 'bottom',
					toNode: 'restored-card',
					toSide: 'top',
					label: 'alt dal',
				},
				// Valid: restored-card -> peer (both exist)
				{
					id: 'e-to-peer',
					fromNode: 'restored-card',
					toNode: 'peer',
				},
				// Invalid: ghost-node does NOT exist in currentJson
				{
					id: 'e-dangling',
					fromNode: 'restored-card',
					toNode: 'ghost-node',
				},
				// Unrelated edge between two other nodes (should not resurrect unrelated deletions)
				{
					id: 'e-unrelated',
					fromNode: 'hub',
					toNode: 'peer',
				},
				// Duplicate ID collision with existing edge
				{
					id: 'e-existing',
					fromNode: 'restored-card',
					toNode: 'hub',
				},
			];

			const restoredRaw = restoreCanvasNode(
				currentJson,
				deletedCard,
				historicalEdges,
			);
			expect(restoredRaw).not.toBeNull();

			const restoredDoc = parseCanvasDocument(restoredRaw!);
			expect(restoredDoc).not.toBeNull();
			expect(restoredDoc!.nodes.map((n) => n.id)).toEqual([
				'hub',
				'peer',
				'restored-card',
			]);

			const restoredNode = restoredDoc!.nodes.find(
				(n) => n.id === 'restored-card',
			);
			expect(restoredNode).toEqual(deletedCard);

			expect(restoredDoc!.edges.map((e) => e.id)).toEqual([
				'e-existing',
				'e-from-hub',
				'e-to-peer',
			]);
		});

		it('reverts an existing text card to its historical text without changing its current position, size, or color', () => {
			const currentJson = JSON.stringify({
				nodes: [
					{
						id: 'card-1',
						type: 'text',
						x: 640,
						y: -180,
						width: 380,
						height: 240,
						color: '5',
						text: 'Sonradan bozulmuş yeni metin',
						styleAttributes: { textAlign: 'center' },
					},
				],
				edges: [],
			});

			const historicalNode: CanvasNode = {
				id: 'card-1',
				type: 'text',
				x: 10,
				y: 20,
				width: 200,
				height: 100,
				color: '1',
				text: 'Korunması gereken eski metin',
			};

			const updatedRaw = restoreCanvasNode(currentJson, historicalNode);
			expect(updatedRaw).not.toBeNull();

			const parsed = parseCanvasDocument(updatedRaw!);
			expect(parsed?.nodes).toHaveLength(1);
			const card = parsed!.nodes[0]!;
			expect(card.type).toBe('text');
			if (card.type === 'text') {
				expect(card.text).toBe('Korunması gereken eski metin');
			}
			// Position, size, color, and custom fields from currentJson must remain intact
			expect(card.x).toBe(640);
			expect(card.y).toBe(-180);
			expect(card.width).toBe(380);
			expect(card.height).toBe(240);
			expect(card.color).toBe('5');
			expect(
				(card as unknown as Record<string, unknown>)['styleAttributes'],
			).toEqual({ textAlign: 'center' });
		});

		it('reverts file, link, and group card contents while preserving current geometry and styling', () => {
			const currentJson = serializeCanvas({
				nodes: [
					{
						id: 'f1',
						type: 'file',
						x: 100,
						y: 200,
						width: 320,
						height: 220,
						file: 'notlar/yeni.md',
						subpath: '#ek-bolum',
					},
					{
						id: 'l1',
						type: 'link',
						x: 500,
						y: 200,
						width: 320,
						height: 180,
						url: 'https://yeni.site.com',
					},
					{
						id: 'g1',
						type: 'group',
						x: -100,
						y: -100,
						width: 1000,
						height: 700,
						color: '6',
						label: 'Yeni Başlık',
						background: 'guncel-bg.png',
						backgroundStyle: 'cover',
					},
				],
				edges: [],
			});

			// 1. Revert file card (old version had no subpath)
			const afterFile = restoreCanvasNode(currentJson, {
				id: 'f1',
				type: 'file',
				x: 0,
				y: 0,
				width: 200,
				height: 100,
				file: 'notlar/eski.md',
			})!;
			// 2. Revert link card
			const afterLink = restoreCanvasNode(afterFile, {
				id: 'l1',
				type: 'link',
				x: 0,
				y: 0,
				width: 200,
				height: 100,
				url: 'https://eski.site.com',
			})!;
			// 3. Revert group card label
			const afterGroup = restoreCanvasNode(afterLink, {
				id: 'g1',
				type: 'group',
				x: 0,
				y: 0,
				width: 400,
				height: 400,
				label: 'Eski Başlık',
			})!;

			const doc = parseCanvasDocument(afterGroup)!;
			const f1 = doc.nodes.find((n) => n.id === 'f1')!;
			const l1 = doc.nodes.find((n) => n.id === 'l1')!;
			const g1 = doc.nodes.find((n) => n.id === 'g1')!;

			expect(f1).toEqual({
				id: 'f1',
				type: 'file',
				x: 100,
				y: 200,
				width: 320,
				height: 220,
				file: 'notlar/eski.md',
			});
			expect(l1).toEqual({
				id: 'l1',
				type: 'link',
				x: 500,
				y: 200,
				width: 320,
				height: 180,
				url: 'https://eski.site.com',
			});
			expect(g1).toEqual({
				id: 'g1',
				type: 'group',
				x: -100,
				y: -100,
				width: 1000,
				height: 700,
				color: '6',
				label: 'Eski Başlık',
				background: 'guncel-bg.png',
				backgroundStyle: 'cover',
			});
		});

		it('returns null safely when currentJson is malformed', () => {
			const node: CanvasNode = {
				id: 'n1',
				type: 'text',
				x: 0,
				y: 0,
				width: 200,
				height: 100,
				text: 'Deneme',
			};
			expect(restoreCanvasNode('{invalid', node)).toBeNull();
		});
	});
});
