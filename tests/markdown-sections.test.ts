import { beforeEach, describe, expect, it } from 'vitest';
import { parseMarkdownSections } from '../src/diff/markdown-sections';
import { setLanguagePreference } from '../src/i18n';

describe('parseMarkdownSections', () => {
	beforeEach(() => {
		setLanguagePreference('en');
	});

	it('returns an empty array for empty or whitespace-only markdown', () => {
		expect(parseMarkdownSections('')).toEqual([]);
		expect(parseMarkdownSections('   \n\n\t  ')).toEqual([]);
	});

	it('parses headingless content as an intro section', () => {
		setLanguagePreference('tr');
		const sections = parseMarkdownSections('Merhaba dünya\nİkinci satır');

		expect(sections).toHaveLength(1);
		expect(sections[0]).toEqual({
			key: '__intro__',
			title: 'Giriş / Başlıksız Bölüm',
			headingLine: '',
			level: 0,
			rawContent: 'Merhaba dünya\nİkinci satır',
			startLine: 0,
			endLine: 2,
		});
	});

	it('parses preamble followed by headings from # through ####', () => {
		const md = [
			'Intro text',
			'',
			'# Level 1',
			'Body 1',
			'## Level 2',
			'Body 2',
			'### Level 3',
			'Body 3',
			'#### Level 4',
			'Body 4',
			'##### Level 5 stays inside Level 4',
		].join('\n');

		const sections = parseMarkdownSections(md);
		expect(sections).toHaveLength(5);

		expect(sections[0]).toMatchObject({
			key: '__intro__',
			level: 0,
			rawContent: 'Intro text',
			startLine: 0,
			endLine: 2,
		});
		expect(sections[1]).toMatchObject({
			key: '# Level 1',
			title: 'Level 1',
			headingLine: '# Level 1',
			level: 1,
			rawContent: '# Level 1\nBody 1',
			startLine: 2,
			endLine: 4,
		});
		expect(sections[2]).toMatchObject({
			key: '## Level 2',
			level: 2,
			rawContent: '## Level 2\nBody 2',
		});
		expect(sections[3]).toMatchObject({
			key: '### Level 3',
			level: 3,
			rawContent: '### Level 3\nBody 3',
		});
		expect(sections[4]).toMatchObject({
			key: '#### Level 4',
			level: 4,
			rawContent:
				'#### Level 4\nBody 4\n##### Level 5 stays inside Level 4',
		});
	});

	it('does not create an intro section for leading blank lines before the first heading', () => {
		const md = '\n\n# First Heading\nContent';
		const sections = parseMarkdownSections(md);

		expect(sections).toHaveLength(1);
		expect(sections[0]).toMatchObject({
			key: '# First Heading',
			level: 1,
			startLine: 2,
			endLine: 4,
		});
	});

	it('ignores # heading-like lines inside backtick and tilde fenced code blocks', () => {
		const md = [
			'# Code Examples',
			'```bash',
			'# This is a shell comment',
			'## Not a heading either',
			'```',
			'~~~python',
			'# Python comment',
			'~~~',
			'## Real Next Heading',
			'After code',
		].join('\n');

		const sections = parseMarkdownSections(md);
		expect(sections).toHaveLength(2);
		expect(sections[0]).toMatchObject({
			key: '# Code Examples',
			level: 1,
		});
		expect(sections[0]?.rawContent).toContain('# This is a shell comment');
		expect(sections[0]?.rawContent).toContain('# Python comment');
		expect(sections[1]).toMatchObject({
			key: '## Real Next Heading',
			level: 2,
			rawContent: '## Real Next Heading\nAfter code',
		});
	});

	it('disambiguates duplicate headings with incremental ::N suffixes', () => {
		const md = [
			'## Notes',
			'First notes',
			'## Notes',
			'Second notes',
			'## Notes',
			'Third notes',
		].join('\n');

		const sections = parseMarkdownSections(md);
		expect(sections.map((s) => s.key)).toEqual([
			'## Notes',
			'## Notes::2',
			'## Notes::3',
		]);
		expect(sections.map((s) => s.title)).toEqual(['Notes', 'Notes', 'Notes']);
		expect(sections[1]?.rawContent).toBe('## Notes\nSecond notes');
	});

	it('normalizes CRLF line endings to LF', () => {
		const md = '# Title\r\nLine 1\r\nLine 2\r\n## Sub\r\nSub line\r\n';
		const sections = parseMarkdownSections(md);

		expect(sections).toHaveLength(2);
		expect(sections[0]?.rawContent).toBe('# Title\nLine 1\nLine 2');
		expect(sections[1]?.rawContent).toBe('## Sub\nSub line');
		expect(sections[0]?.rawContent).not.toContain('\r');
		expect(sections[1]?.rawContent).not.toContain('\r');
	});
});
