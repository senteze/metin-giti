import { moment } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import {
	getResolvedLanguage,
	setLanguagePreference,
	t,
	TranslationKey,
} from '../src/i18n';
import { en } from '../src/i18n/en';
import { tr } from '../src/i18n/tr';
import { DEFAULT_SETTINGS } from '../src/settings';

const FORBIDDEN_GIT_JARGON = /\b(commit|branch|repo|checkout|merge)\b/i;

function extractPlaceholders(value: string): string[] {
	const matches = value.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
	return Array.from(new Set(matches)).sort();
}

describe('i18n dictionaries and runtime', () => {
	afterEach(() => {
		setLanguagePreference('auto');
		moment.locale('en');
	});

	it('has exact key parity and non-empty values between tr and en', () => {
		const trKeys = Object.keys(tr).sort();
		const enKeys = Object.keys(en).sort();

		expect(enKeys).toEqual(trKeys);

		for (const key of trKeys as TranslationKey[]) {
			expect(tr[key].trim().length, `tr.${key} is empty`).toBeGreaterThan(
				0,
			);
			expect(en[key].trim().length, `en.${key} is empty`).toBeGreaterThan(
				0,
			);
		}
	});

	it('keeps identical {param} placeholders across tr and en', () => {
		for (const key of Object.keys(tr) as TranslationKey[]) {
			const trParams = extractPlaceholders(tr[key]);
			const enParams = extractPlaceholders(en[key]);
			expect(enParams, `placeholder mismatch on key "${key}"`).toEqual(
				trParams,
			);
		}
	});

	it('never uses technical Git jargon in user-facing UI strings', () => {
		for (const key of Object.keys(tr) as TranslationKey[]) {
			expect(
				FORBIDDEN_GIT_JARGON.test(tr[key]),
				`tr.${key} contains Git jargon: "${tr[key]}"`,
			).toBe(false);
			expect(
				FORBIDDEN_GIT_JARGON.test(en[key]),
				`en.${key} contains Git jargon: "${en[key]}"`,
			).toBe(false);
		}
	});

	it('resolves language preference and interpolates parameters', () => {
		moment.locale('tr-TR');
		setLanguagePreference('auto');
		expect(getResolvedLanguage()).toBe('tr');

		moment.locale('en-US');
		expect(getResolvedLanguage()).toBe('en');

		setLanguagePreference('tr');
		expect(getResolvedLanguage()).toBe('tr');

		setLanguagePreference('en');
		expect(getResolvedLanguage()).toBe('en');
		expect(t('timelineVersionCount', { count: 7 })).toContain('7');
		expect(t('canvasOverlayStatMoved', { count: 3 })).toContain('3');
	});
});

describe('DEFAULT_SETTINGS invariants', () => {
	it('keeps opt-in auto-backup off by default and canvas support enabled', () => {
		expect(DEFAULT_SETTINGS.autoBackupEnabled).toBe(false);
		expect(DEFAULT_SETTINGS.enableCanvasSupport).toBe(true);
		expect(DEFAULT_SETTINGS.manualKeepSeparateCount).toBeGreaterThanOrEqual(
			1,
		);
		expect(
			DEFAULT_SETTINGS.autoBackupNotifyThreshold,
		).toBeGreaterThanOrEqual(1);
		expect(
			DEFAULT_SETTINGS.autoBackupIntervalMinutes,
		).toBeGreaterThanOrEqual(1);
	});
});
