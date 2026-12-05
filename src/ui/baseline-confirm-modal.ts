import { App, Modal } from 'obsidian';
import { t } from '../i18n';

export class BaselineConfirmModal extends Modal {
	private readonly fileName: string;
	private readonly onConfirm: () => Promise<void>;
	private readonly onDismiss?: () => void;
	private isSubmitting = false;

	private readonly handleOutsideInteraction = (event: Event): void => {
		const target = event.target;
		if (target instanceof Node && !this.modalEl.contains(target)) {
			event.stopPropagation();
		}
	};

	constructor(
		app: App,
		fileName: string,
		onConfirm: () => Promise<void>,
		onDismiss?: () => void,
	) {
		super(app);
		this.fileName = fileName;
		this.onConfirm = onConfirm;
		this.onDismiss = onDismiss;
	}

	onOpen(): void {
		this.containerEl.addEventListener(
			'pointerdown',
			this.handleOutsideInteraction,
			true,
		);
		this.containerEl.addEventListener(
			'mousedown',
			this.handleOutsideInteraction,
			true,
		);
		this.containerEl.addEventListener(
			'click',
			this.handleOutsideInteraction,
			true,
		);

		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('mg-modal');

		const headerEl = contentEl.createDiv({ cls: 'mg-modal-header' });
		headerEl.createEl('h2', { text: t('modalBaselineTitle') });

		const bodyEl = contentEl.createDiv({ cls: 'mg-confirm-body' });
		bodyEl.createEl('p', {
			text: t('modalBaselineMessage', { name: this.fileName }),
			cls: 'mg-confirm-message',
		});

		const actionsEl = contentEl.createDiv({ cls: 'mg-modal-actions' });

		const cancelBtn = actionsEl.createEl('button', {
			text: t('btnBaselineNotNow'),
			cls: 'mg-btn-secondary',
		});
		cancelBtn.type = 'button';
		cancelBtn.addEventListener('click', () => {
			this.close();
		});

		const confirmBtn = actionsEl.createEl('button', {
			text: t('btnBaselineStart'),
			cls: 'mod-cta mg-btn-primary',
		});
		confirmBtn.type = 'button';
		confirmBtn.addEventListener('click', () => {
			void this.handleConfirm(confirmBtn);
		});
	}

	onClose(): void {
		this.containerEl.removeEventListener(
			'pointerdown',
			this.handleOutsideInteraction,
			true,
		);
		this.containerEl.removeEventListener(
			'mousedown',
			this.handleOutsideInteraction,
			true,
		);
		this.containerEl.removeEventListener(
			'click',
			this.handleOutsideInteraction,
			true,
		);
		this.contentEl.empty();
		this.onDismiss?.();
	}

	private async handleConfirm(confirmBtn: HTMLButtonElement): Promise<void> {
		if (this.isSubmitting) {
			return;
		}
		this.isSubmitting = true;
		confirmBtn.disabled = true;

		try {
			this.close();
			await this.onConfirm();
		} finally {
			this.isSubmitting = false;
			confirmBtn.disabled = false;
		}
	}
}
