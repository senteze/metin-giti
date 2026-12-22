import { AbstractInputSuggest, App, TFolder, setIcon } from 'obsidian';
import { isCanvasPath, isSupportedFile } from '../utils/file-type';

const MAX_SUGGESTIONS = 30;

export class VaultPathSuggest extends AbstractInputSuggest<string> {
	private readonly onPick?: (value: string) => void;
	private readonly includeCanvas: boolean | (() => boolean);

	constructor(
		app: App,
		inputEl: HTMLInputElement,
		onPick?: (value: string) => void,
		includeCanvas: boolean | (() => boolean) = true,
	) {
		super(app, inputEl);
		this.onPick = onPick;
		this.includeCanvas = includeCanvas;
	}

	getSuggestions(query: string): string[] {
		const lowerQuery = query.trim().toLowerCase();
		const allowCanvas =
			typeof this.includeCanvas === 'function'
				? this.includeCanvas()
				: this.includeCanvas;
		const candidates: string[] = [];

		for (const item of this.app.vault.getAllLoadedFiles()) {
			if (item instanceof TFolder) {
				if (item.isRoot() || item.path.startsWith('.metin-giti')) {
					continue;
				}
				candidates.push(`${item.path}/`);
			} else if (isSupportedFile(item, allowCanvas)) {
				candidates.push(item.path);
			}
		}

		const filtered = lowerQuery
			? candidates.filter((path) =>
					path.toLowerCase().includes(lowerQuery),
				)
			: candidates;

		return filtered.slice(0, MAX_SUGGESTIONS);
	}

	renderSuggestion(value: string, el: HTMLElement): void {
		el.addClass('mg-suggest-item');
		const iconEl = el.createSpan({ cls: 'mg-suggest-icon' });
		const iconName = value.endsWith('/')
			? 'folder'
			: isCanvasPath(value)
				? 'layout-dashboard'
				: 'file-text';
		setIcon(iconEl, iconName);
		el.createSpan({ text: value, cls: 'mg-suggest-text' });
	}

	selectSuggestion(value: string): void {
		this.setValue(value);
		this.onPick?.(value);
		this.close();
	}
}
