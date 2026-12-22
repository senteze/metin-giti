import { App, Modal, Notice, Setting, TFile } from 'obsidian';
import { t } from '../i18n';
import { VersionStore } from '../storage/version-store';
import { VersionMeta } from '../types';
import { isCanvasFile } from '../utils/file-type';

export class EditVersionModal extends Modal {
	private readonly file: TFile;
	private readonly version: VersionMeta;
	private readonly store: VersionStore;
	private readonly promoteToManual: boolean;
	private readonly onUpdated?: () => void;

	private labelValue: string;
	private descriptionValue: string;
	private isSaving = false;

	constructor(
		app: App,
		file: TFile,
		version: VersionMeta,
		store: VersionStore,
		promoteToManual: boolean,
		onUpdated?: () => void,
	) {
		super(app);
		this.file = file;
		this.version = version;
		this.store = store;
		this.promoteToManual = promoteToManual;
		this.onUpdated = onUpdated;
		this.labelValue = version.label;
		this.descriptionValue = version.description ?? '';
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('mg-modal');

		const headerEl = contentEl.createDiv({ cls: 'mg-modal-header' });
		headerEl.createEl('h2', {
			text: this.promoteToManual
				? t('modalPromoteVersionTitle')
				: t('modalEditVersionTitle'),
		});

		const fileBadge = headerEl.createDiv({ cls: 'mg-modal-file' });
		fileBadge.createSpan({
			text: isCanvasFile(this.file)
				? t('modalCanvasPrefix')
				: t('modalNotePrefix'),
			cls: 'mg-modal-file-label',
		});
		fileBadge.createSpan({
			text: this.file.basename,
			cls: 'mg-modal-file-name',
		});

		if (this.promoteToManual) {
			contentEl.createEl('p', {
				text: t('modalPromoteVersionHint'),
				cls: 'mg-confirm-note mg-promote-hint',
			});
		}

		let saveBtn: HTMLButtonElement | null = null;

		new Setting(contentEl)
			.setName(t('modalVersionName'))
			.addText((text) => {
				text.setValue(this.labelValue)
					.setPlaceholder(this.version.label)
					.onChange((value) => {
						this.labelValue = value;
					});
				text.inputEl.addClass('mg-input-full');
				text.inputEl.addEventListener('keydown', (evt) => {
					if (evt.key === 'Enter' && !evt.isComposing && saveBtn) {
						evt.preventDefault();
						void this.handleSave(saveBtn);
					}
				});
				window.setTimeout(() => {
					text.inputEl.focus();
					text.inputEl.select();
				}, 10);
			});

		new Setting(contentEl)
			.setName(t('modalDescName'))
			.setDesc(t('modalDescDesc'))
			.addTextArea((area) => {
				area.setValue(this.descriptionValue)
					.setPlaceholder(t('modalDescPlaceholder'))
					.onChange((value) => {
						this.descriptionValue = value;
					});
				area.inputEl.rows = 3;
				area.inputEl.addClass('mg-textarea-full');
				area.inputEl.addEventListener('keydown', (evt) => {
					if (
						evt.key === 'Enter' &&
						(evt.ctrlKey || evt.metaKey) &&
						saveBtn
					) {
						evt.preventDefault();
						void this.handleSave(saveBtn);
					}
				});
			});

		const actionsEl = contentEl.createDiv({ cls: 'mg-modal-actions' });

		const cancelBtn = actionsEl.createEl('button', {
			text: t('btnCancel'),
			cls: 'mg-btn-secondary',
		});
		cancelBtn.type = 'button';
		cancelBtn.addEventListener('click', () => {
			this.close();
		});

		saveBtn = actionsEl.createEl('button', {
			text: this.promoteToManual ? t('btnPromoteSave') : t('btnSave'),
			cls: 'mod-cta mg-btn-primary',
		});
		saveBtn.type = 'button';
		const submitBtn = saveBtn;
		submitBtn.addEventListener('click', () => {
			void this.handleSave(submitBtn);
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async handleSave(saveBtn: HTMLButtonElement): Promise<void> {
		if (this.isSaving) {
			return;
		}
		this.isSaving = true;
		saveBtn.disabled = true;

		try {
			const nextLabel = this.labelValue.trim() || this.version.label;
			const updated = await this.store.updateVersionMetadata(
				this.file.path,
				this.version.id,
				{
					label: nextLabel,
					description: this.descriptionValue,
					promoteToManual: this.promoteToManual,
				},
			);

			if (!updated) {
				new Notice(t('noticeVersionUpdateError'));
				return;
			}

			new Notice(
				this.promoteToManual
					? t('noticeVersionPromoted', { label: updated.label })
					: t('noticeVersionUpdated'),
			);
			this.onUpdated?.();
			this.close();
		} catch (error) {
			console.error('Metin Giti update version error:', error);
			new Notice(t('noticeVersionUpdateError'));
		} finally {
			this.isSaving = false;
			saveBtn.disabled = false;
		}
	}
}
