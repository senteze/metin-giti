import { setIcon } from 'obsidian';
import { t } from '../i18n';
import {
	LayoutRect,
	SpotlightLayout,
	computeSpotlightLayout,
	unionRects,
} from '../utils/spotlight-layout';
import {
	ACTIVE_ONLY_BADGE_CLASS,
	BADGE_CLASS,
	FOLDER_FOCUS_BADGE_CLASS,
	QUIET_BADGE_CLASS,
} from './file-explorer-badges';

/** Minimum number of visible file badges that triggers the hint. */
export const BADGE_SPOTLIGHT_THRESHOLD = 8;
/** Delay before showing, so the hint never pops up mid-interaction or during startup. */
const SHOW_DELAY_MS = 900;
const ESTIMATED_BUBBLE_HEIGHT = 150;

export interface BadgeSpotlightCallbacks {
	/** Whether the hint may be shown at all (badges enabled, not yet dismissed). */
	isEligible: () => boolean;
	/** Called once the user has closed the hint (any way); persist the dismissal. */
	onDismiss: () => void;
	/** Called when the user picks "Open settings". */
	onOpenSettings: () => void;
}

function toLayoutRect(rect: DOMRect): LayoutRect {
	return {
		top: rect.top,
		left: rect.left,
		width: rect.width,
		height: rect.height,
	};
}

/**
 * One-time coachmark that dims the screen and spotlights the badge column in
 * the file explorer when too many badges are visible at once.
 */
export class BadgeSpotlightHint {
	private readonly callbacks: BadgeSpotlightCallbacks;

	private rootEl: HTMLElement | null = null;
	private holeEl: HTMLElement | null = null;
	private bubbleEl: HTMLElement | null = null;
	private targetContainer: HTMLElement | null = null;
	private previousFocus: HTMLElement | null = null;
	private showTimer: number | null = null;
	private frameRequest: number | null = null;
	private shownThisSession = false;
	private cleanupFns: Array<() => void> = [];

	constructor(callbacks: BadgeSpotlightCallbacks) {
		this.callbacks = callbacks;
	}

	/**
	 * Inspects the rendered explorer containers and schedules the hint when one
	 * of them shows at least {@link BADGE_SPOTLIGHT_THRESHOLD} badges.
	 * When the hint is already open, it only re-aligns the spotlight.
	 */
	evaluate(containers: HTMLElement[]): void {
		if (this.rootEl) {
			this.scheduleReposition();
			return;
		}
		if (
			this.shownThisSession ||
			this.showTimer !== null ||
			!this.callbacks.isEligible()
		) {
			return;
		}
		if (!containers.some((el) => this.collectBadgeRects(el).length >= BADGE_SPOTLIGHT_THRESHOLD)) {
			return;
		}

		this.showTimer = window.setTimeout(() => {
			this.showTimer = null;
			this.tryShow(containers);
		}, SHOW_DELAY_MS);
	}

	/** Removes the hint and every listener without persisting a dismissal. */
	destroy(): void {
		this.clearShowTimer();
		this.teardown();
	}

	private tryShow(containers: HTMLElement[]): void {
		if (this.rootEl || this.shownThisSession || !this.callbacks.isEligible()) {
			return;
		}
		const container = containers.find(
			(el) =>
				el.isConnected &&
				this.collectBadgeRects(el).length >= BADGE_SPOTLIGHT_THRESHOLD,
		);
		if (!container) {
			return;
		}
		// Never stack on top of an open modal; try again on a later render.
		if (container.ownerDocument.body.querySelector('.modal-container')) {
			return;
		}
		this.show(container);
	}

	private collectBadgeRects(container: HTMLElement): LayoutRect[] {
		if (!container.isConnected || !container.isShown()) {
			return [];
		}
		const clip = this.getClipRect(container);
		if (!clip) {
			return [];
		}
		const rects: LayoutRect[] = [];
		const badges = container.querySelectorAll<HTMLElement>(
			`.${BADGE_CLASS}:not(.${QUIET_BADGE_CLASS}):not(.${ACTIVE_ONLY_BADGE_CLASS}):not(.${FOLDER_FOCUS_BADGE_CLASS})`,
		);
		for (const badge of Array.from(badges)) {
			const rect = badge.getBoundingClientRect();
			if (
				rect.width > 0 &&
				rect.height > 0 &&
				rect.bottom > clip.top &&
				rect.top < clip.top + clip.height
			) {
				rects.push(toLayoutRect(rect));
			}
		}
		return rects;
	}

	private getClipRect(container: HTMLElement): LayoutRect | null {
		const scrollEl =
			container.querySelector<HTMLElement>('.nav-files-container') ??
			container;
		const rect = scrollEl.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) {
			return null;
		}
		return toLayoutRect(rect);
	}

	private show(container: HTMLElement): void {
		const doc = container.ownerDocument;
		const win = doc.defaultView ?? window;
		this.shownThisSession = true;
		this.targetContainer = container;
		this.previousFocus =
			doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

		const rootEl = doc.body.createDiv({ cls: 'mg-spotlight' });
		this.rootEl = rootEl;

		const backdropEl = rootEl.createDiv({ cls: 'mg-spotlight-backdrop' });
		backdropEl.addEventListener('click', () => this.dismiss());

		this.holeEl = rootEl.createDiv({ cls: 'mg-spotlight-hole' });

		const bubbleEl = rootEl.createDiv({
			cls: 'mg-spotlight-bubble',
			attr: {
				role: 'dialog',
				'aria-modal': 'true',
				'aria-labelledby': 'mg-spotlight-title',
				'aria-describedby': 'mg-spotlight-message',
			},
		});
		this.bubbleEl = bubbleEl;
		bubbleEl.createDiv({ cls: 'mg-spotlight-arrow' });

		const headerEl = bubbleEl.createDiv({ cls: 'mg-spotlight-header' });
		const iconEl = headerEl.createSpan({ cls: 'mg-spotlight-icon' });
		setIcon(iconEl, 'lightbulb');
		headerEl.createDiv({
			cls: 'mg-spotlight-title',
			text: t('spotlightTitle'),
			attr: { id: 'mg-spotlight-title' },
		});
		const closeBtn = headerEl.createEl('button', {
			cls: 'clickable-icon mg-spotlight-close',
			attr: { type: 'button', 'aria-label': t('spotlightClose') },
		});
		setIcon(closeBtn, 'x');
		closeBtn.addEventListener('click', () => this.dismiss());

		bubbleEl.createEl('p', {
			cls: 'mg-spotlight-message',
			text: t('spotlightMessage'),
			attr: { id: 'mg-spotlight-message' },
		});

		const actionsEl = bubbleEl.createDiv({ cls: 'mg-spotlight-actions' });
		const settingsBtn = actionsEl.createEl('button', {
			cls: 'mg-spotlight-btn',
			text: t('spotlightOpenSettings'),
			attr: { type: 'button' },
		});
		settingsBtn.addEventListener('click', () => {
			this.dismiss();
			this.callbacks.onOpenSettings();
		});
		const gotItBtn = actionsEl.createEl('button', {
			cls: 'mod-cta mg-spotlight-btn',
			text: t('spotlightGotIt'),
			attr: { type: 'button' },
		});
		gotItBtn.addEventListener('click', () => this.dismiss());

		const onKeyDown = (evt: KeyboardEvent) => this.handleKeyDown(evt);
		doc.addEventListener('keydown', onKeyDown, true);
		this.cleanupFns.push(() =>
			doc.removeEventListener('keydown', onKeyDown, true),
		);

		const onResize = () => this.scheduleReposition();
		win.addEventListener('resize', onResize);
		this.cleanupFns.push(() => win.removeEventListener('resize', onResize));

		const scrollEl =
			container.querySelector<HTMLElement>('.nav-files-container') ??
			container;
		scrollEl.addEventListener('scroll', onResize, { passive: true });
		this.cleanupFns.push(() =>
			scrollEl.removeEventListener('scroll', onResize),
		);

		if (!this.reposition()) {
			// Nothing to highlight after all: drop the overlay quietly.
			this.shownThisSession = false;
			this.teardown();
			return;
		}
		rootEl.addClass('is-visible');
		gotItBtn.focus();
	}

	private handleKeyDown(evt: KeyboardEvent): void {
		if (!this.bubbleEl) {
			return;
		}
		if (evt.key === 'Escape') {
			evt.preventDefault();
			evt.stopPropagation();
			this.dismiss();
			return;
		}
		if (evt.key !== 'Tab') {
			return;
		}
		// Keep keyboard focus inside the hint while it is open.
		const focusables = Array.from(
			this.bubbleEl.querySelectorAll<HTMLElement>('button'),
		);
		const first = focusables[0];
		const last = focusables[focusables.length - 1];
		if (!first || !last) {
			return;
		}
		const active = this.bubbleEl.ownerDocument.activeElement;
		if (evt.shiftKey && (active === first || !this.bubbleEl.contains(active))) {
			evt.preventDefault();
			last.focus();
		} else if (!evt.shiftKey && (active === last || !this.bubbleEl.contains(active))) {
			evt.preventDefault();
			first.focus();
		}
	}

	private scheduleReposition(): void {
		if (!this.rootEl || this.frameRequest !== null) {
			return;
		}
		const win = this.rootEl.ownerDocument.defaultView ?? window;
		this.frameRequest = win.requestAnimationFrame(() => {
			this.frameRequest = null;
			if (!this.reposition()) {
				// The explorer was closed, collapsed or re-rendered without badges.
				this.teardown();
			}
		});
	}

	/**
	 * Aligns the spotlight and bubble with the current badge column.
	 * Returns false when there is nothing left to highlight.
	 */
	private reposition(): boolean {
		const container = this.targetContainer;
		if (!container || !this.rootEl || !this.holeEl || !this.bubbleEl) {
			return false;
		}
		const clip = this.getClipRect(container);
		const target = unionRects(this.collectBadgeRects(container), clip ?? undefined);
		if (!target) {
			return false;
		}

		const doc = this.rootEl.ownerDocument;
		const viewport = {
			width: doc.documentElement.clientWidth,
			height: doc.documentElement.clientHeight,
		};

		// First pass decides the width, second pass uses the measured height.
		const draft = computeSpotlightLayout(target, ESTIMATED_BUBBLE_HEIGHT, viewport);
		this.bubbleEl.setCssProps({ '--mg-spot-bubble-width': `${draft.bubble.width}px` });
		const measured = this.bubbleEl.offsetHeight || ESTIMATED_BUBBLE_HEIGHT;
		this.applyLayout(computeSpotlightLayout(target, measured, viewport));
		return true;
	}

	private applyLayout(layout: SpotlightLayout): void {
		if (!this.holeEl || !this.bubbleEl) {
			return;
		}
		this.holeEl.setCssProps({
			'--mg-spot-top': `${layout.hole.top}px`,
			'--mg-spot-left': `${layout.hole.left}px`,
			'--mg-spot-width': `${layout.hole.width}px`,
			'--mg-spot-height': `${layout.hole.height}px`,
		});
		this.bubbleEl.setCssProps({
			'--mg-spot-bubble-top': `${layout.bubble.top}px`,
			'--mg-spot-bubble-left': `${layout.bubble.left}px`,
			'--mg-spot-bubble-width': `${layout.bubble.width}px`,
			'--mg-spot-arrow-offset': `${layout.arrowOffset}px`,
		});
		this.bubbleEl.toggleClass('mg-spotlight-bubble-right', layout.placement === 'right');
		this.bubbleEl.toggleClass('mg-spotlight-bubble-bottom', layout.placement === 'bottom');
		this.bubbleEl.toggleClass('mg-spotlight-bubble-top', layout.placement === 'top');
	}

	private dismiss(): void {
		if (!this.rootEl) {
			return;
		}
		this.teardown();
		this.callbacks.onDismiss();
	}

	private clearShowTimer(): void {
		if (this.showTimer !== null) {
			window.clearTimeout(this.showTimer);
			this.showTimer = null;
		}
	}

	private teardown(): void {
		for (const cleanup of this.cleanupFns) {
			cleanup();
		}
		this.cleanupFns = [];

		if (this.frameRequest !== null && this.rootEl) {
			const win = this.rootEl.ownerDocument.defaultView ?? window;
			win.cancelAnimationFrame(this.frameRequest);
		}
		this.frameRequest = null;

		this.rootEl?.remove();
		this.rootEl = null;
		this.holeEl = null;
		this.bubbleEl = null;
		this.targetContainer = null;

		if (this.previousFocus?.isConnected) {
			this.previousFocus.focus();
		}
		this.previousFocus = null;
	}
}
