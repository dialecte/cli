/** The release fold: the fragments and the Unreleased entries become the new version's section. */
import { foldChangelog } from './release-changelog.ts'

import { describe, expect, it } from 'vitest'

import type { Fragment, NoEntryNote } from './changelog.types.ts'

const HEAD = '# Changelog\n\nAll notable changes.\n'

const OLD_RELEASE = '## [0.7.0] - 2026-11-14\n\n### Added\n\n- the old entry.\n'

const FRAGMENTS = [
	{
		file: 'changes/a.md',
		sections: [{ section: 'Fixed' as const, text: '- fragment a.' }],
	},
	{
		file: 'changes/b.md',
		sections: [
			{ section: 'Added' as const, text: '- fragment b.' },
			{ section: 'Fixed' as const, text: '- fragment b, fixed.' },
		],
	},
]

/** A fragment holding only a Changed section. */
function changed(file: string, text: string): Fragment {
	return { file, sections: [{ section: 'Changed', text }] }
}

describe('foldChangelog', () => {
	it.each([
		{
			label:
				'Unreleased entries and two fragments → one version section, sections in changelog order, entries one per line, Unreleased left empty',
			text: `${HEAD}\n## [Unreleased]\n\n### Fixed\n\n- an entry written before fragments.\n\n${OLD_RELEASE}`,
			fragments: FRAGMENTS,
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- fragment b.\n\n### Fixed\n\n- an entry written before fragments.\n- fragment a.\n- fragment b, fixed.\n\n${OLD_RELEASE}`,
		},
		{
			label:
				'the Unreleased part holding the same section twice (hand-written) → merged in its first place',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n- one.\n\n### Added\n\n- two.\n\n### Changed\n\n- three.\n\n${OLD_RELEASE}`,
			fragments: [],
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- two.\n\n### Changed\n\n- one.\n- three.\n\n${OLD_RELEASE}`,
		},
		{
			label:
				'a summary before the first section, an `## UNRELEASED` heading → the summary opens the version, the heading written `## [Unreleased]`',
			text: `${HEAD}\n## UNRELEASED\n\nBreaking: one thing.\n\n### Added\n\n- x.\n\n${OLD_RELEASE}`,
			fragments: [],
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nBreaking: one thing.\n\n### Added\n\n- x.\n\n${OLD_RELEASE}`,
		},
		{
			label: 'no Unreleased heading → one written above the first version',
			text: `${HEAD}\n${OLD_RELEASE}`,
			fragments: FRAGMENTS.slice(0, 1),
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Fixed\n\n- fragment a.\n\n${OLD_RELEASE}`,
		},
		{
			label:
				'Unreleased the last part, a link block at the end → the block stays at the end, out of the version',
			text: `${HEAD}\n## [Unreleased]\n\n### Added\n\n- x.\n\n[Unreleased]: https://example.test/compare\n`,
			fragments: [],
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- x.\n\n[Unreleased]: https://example.test/compare\n`,
		},
		{
			label:
				'a code fence holding "### Example" and "## [9.9.9]" lines → kept as text of its section',
			text: `${HEAD}\n## [Unreleased]\n\n### Added\n\n- x:\n\n\`\`\`md\n### Example\n## [9.9.9]\n\`\`\`\n\n${OLD_RELEASE}`,
			fragments: [],
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- x:\n\n\`\`\`md\n### Example\n## [9.9.9]\n\`\`\`\n\n${OLD_RELEASE}`,
		},
		{
			label: 'a CRLF changelog → read alike, written with LF',
			text: `${HEAD}\n## [Unreleased]\n\n### Added\n\n- x.\n\n${OLD_RELEASE}`.replace(
				/\n/g,
				'\r\n',
			),
			fragments: [],
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- x.\n\n${OLD_RELEASE}`,
		},
	])('$label', ({ text, fragments, folded }) => {
		expect(
			foldChangelog({
				text,
				version: '0.8.0',
				date: '2026-11-16',
				fragments,
				notes: [],
			}),
		).toEqual({
			text: folded,
		})
	})

	it.each([
		{
			label:
				"a later fragment holding a breaking item → that item first in its section, the earlier fragment's items after it in order",
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a one.\n- a two.'),
				changed('changes/b.md', '- **Breaking:** b.'),
			],
			section: '- **Breaking:** b.\n- a one.\n- a two.',
		},
		{
			label:
				"breaking items in the Unreleased part and in a fragment → the Unreleased one first, then the fragment's, then the rest in order",
			unreleased: '### Changed\n\n- u plain.\n- **Breaking:** u.\n\n',
			added: '',
			fragments: [changed('changes/a.md', '- **Breaking:** a.\n- a plain.')],
			section: '- **Breaking:** u.\n- **Breaking:** a.\n- u plain.\n- a plain.',
		},
		{
			label: 'a plain item then a breaking one in one fragment → the breaking one lifted above it',
			unreleased: '',
			added: '',
			fragments: [changed('changes/a.md', '- plain.\n- **Breaking:** lifted.')],
			section: '- **Breaking:** lifted.\n- plain.',
		},
		{
			label: 'the marker forms of other changelogs → lifted alike',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- plain.'),
				changed('changes/b.md', '- **Breaking: a whole sentence.**\n- **BREAKING**: shouted.'),
				changed(
					'changes/c.md',
					'- **Breaking** - dashed.\n- Breaking a long line no longer wraps.',
				),
			],
			section:
				'- **Breaking: a whole sentence.**\n- **BREAKING**: shouted.\n- **Breaking** - dashed.\n- plain.\n- Breaking a long line no longer wraps.',
		},
		{
			label:
				'an item holding a second paragraph, then one-line items of other fragments → one blank line after it only',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a.\n\n  more of a.'),
				changed('changes/b.md', '- b.'),
				changed('changes/c.md', '- c.'),
			],
			section: '- a.\n\n  more of a.\n\n- b.\n- c.',
		},
		{
			label:
				'an ordered list next to a fragment of bullets → a blank line between, its order and numbers kept, its breaking-looking line not lifted',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '1. first.\n2. **Breaking:** second.'),
				changed('changes/b.md', '- b.'),
			],
			section: '1. first.\n2. **Breaking:** second.\n\n- b.',
		},
		{
			label:
				'a breaking item under an intro paragraph → lifted above the intro, the intro and the plain item after it',
			unreleased: '',
			added: '',
			fragments: [changed('changes/a.md', 'Intro:\n\n- a.\n- **Breaking:** b.')],
			section: '- **Breaking:** b.\n\nIntro:\n\n- a.',
		},
		{
			label:
				'a breaking-looking line inside an HTML comment → never lifted, the comment kept whole after the items',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a.\n<!--\n- **Breaking:** hidden.\n-->'),
				changed('changes/b.md', '- **Breaking:** b.'),
			],
			section: '- **Breaking:** b.\n- a.\n\n<!--\n- **Breaking:** hidden.\n-->',
		},
		{
			label:
				'a section heading inside an HTML comment of the Unreleased part → kept inside the comment, the real section after it',
			unreleased:
				'### Changed\n\n- a.\n<!--\n### Fixed\n- y.\n-->\n\n### Fixed\n\n- **Breaking:** real.\n\n',
			added: '',
			fragments: [],
			section: '- a.\n\n<!--\n### Fixed\n- y.\n-->\n\n### Fixed\n\n- **Breaking:** real.',
		},
		{
			label:
				'a breaking-looking line inside a comment indented by one space → never lifted, the comment kept whole',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a.\n\n <!--\n- **Breaking:** hidden.\n -->'),
				changed('changes/b.md', '- b.'),
			],
			section: '- a.\n\n <!--\n- **Breaking:** hidden.\n -->\n\n- b.',
		},
		{
			label:
				'a breaking item whose note follows an indented comment → lifted with its comment and note, the next item apart',
			unreleased: '',
			added: '',
			fragments: [
				changed(
					'changes/a.md',
					'- c.\n- **Breaking:** a.\n\n  <!-- x -->\n  Migrate with `foo --bar`.\n- d.',
				),
			],
			section: '- **Breaking:** a.\n\n  <!-- x -->\n  Migrate with `foo --bar`.\n\n- c.\n- d.',
		},
		{
			label:
				'a fence ending the list, then an indented comment hiding a breaking bullet → nothing lifted, the comment kept whole',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a.\n```\nf\n```\n  <!--\n- **Breaking:** cm-hidden\n  -->'),
				changed('changes/b.md', '- b.'),
			],
			section: '- a.\n\n```\nf\n```\n\n  <!--\n- **Breaking:** cm-hidden\n  -->\n\n- b.',
		},
		{
			label:
				'a four-backtick fence holding a three-backtick fence and a section heading → kept as text of its section',
			unreleased: '### Changed\n\n- x:\n\n````md\n```\n### Fixed\n```\n````\n\n',
			added: '',
			fragments: [],
			section: '- x:\n\n````md\n```\n### Fixed\n```\n````',
		},
		{
			label:
				'a breaking item under a sub-heading of its fragment → lifted above the plain item, the sub-heading after them',
			unreleased: '',
			added: '',
			fragments: [changed('changes/a.md', '- a.\n\n#### Migration\n\n- **Breaking:** b.')],
			section: '- **Breaking:** b.\n- a.\n\n#### Migration',
		},
		{
			label: 'a loose fragment list of one-line items → written tight',
			unreleased: '',
			added: '',
			fragments: [changed('changes/a.md', '- a.\n\n- b.')],
			section: '- a.\n- b.',
		},
		{
			label:
				'an Unreleased section written twice, each a paragraph → two paragraphs, a blank line between',
			unreleased:
				'### Changed\n\nFirst paragraph.\n\n### Added\n\n- x.\n\n### Changed\n\nSecond paragraph.\n\n',
			added: '### Added\n\n- x.\n\n',
			fragments: [],
			section: 'First paragraph.\n\nSecond paragraph.',
		},
		{
			label:
				'an item whose indented fence holds a blank line, then a one-line item → still tight (the fenced blank is no second block)',
			unreleased: '',
			added: '',
			fragments: [
				changed('changes/a.md', '- a:\n  ```ts\n  const a = 1\n\n  const b = 2\n  ```'),
				changed('changes/b.md', '- b.'),
			],
			section: '- a:\n  ```ts\n  const a = 1\n\n  const b = 2\n  ```\n- b.',
		},
	])('$label', ({ unreleased, added, fragments, section }) => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n${unreleased}${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments,
				notes: [],
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n${added}### Changed\n\n${section}\n\n${OLD_RELEASE}`,
		})
	})

	it.each([
		{
			label: 'nothing to release',
			text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal:
				'nothing to release: no fragment, no no-entry note and no Unreleased entry: write changes/<lot>.md, a no-entry note changes/<lot>.none.md or an Unreleased entry, then run again',
		},
		{
			label: 'the Unreleased part holding a heading that is no section',
			text: `${HEAD}\n## [Unreleased]\n\n### Improved\n\n- x.\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal:
				'the Unreleased part of CHANGELOG.md: heading "### Improved" is no section: Added, Changed, Deprecated, Removed, Fixed, Security',
		},
		{
			label: 'the Unreleased part holding an HTML comment that never closes',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n- a.\n<!--\n- hidden.\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal: 'the Unreleased part of CHANGELOG.md: an HTML comment opens and never closes',
		},
		{
			label: 'the Unreleased part holding a code fence that never closes',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n- a.\n\n\`\`\`\nx\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal: 'the Unreleased part of CHANGELOG.md: a code fence opens and never closes',
		},
		{
			label: 'the Unreleased part holding a pre block that never closes',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n- a.\n\n<pre>\nx\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal: 'the Unreleased part of CHANGELOG.md: an HTML block opens and never closes',
		},
	])('$label → refused, nothing folded', ({ text, version, refusal }) => {
		expect(
			foldChangelog({
				text,
				version,
				date: '2026-11-16',
				fragments: [],
				notes: [],
			}),
		).toEqual({ refusal })
	})

	it.each([
		{
			label: 'the Unreleased part holding a script opened in one item and closed in a later one',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n- a <script>\n- **Breaking:** b\n- c </script>\n\n${OLD_RELEASE}`,
			version: '0.8.0',
			refusal:
				'the Unreleased part of CHANGELOG.md: HTML `<script>` is not a whole comment or a balanced bare tag of its block or item (<b>, <i>, <u>, <s>, <em>, <strong>, <small>, <mark>, <del>, <ins>, <sub>, <sup>, <code>, <kbd>, <samp>, <var>, <details>, <summary>, <br>, <wbr>); put code in backticks',
		},
	])('$label → refused naming the open HTML, nothing folded', ({ text, version, refusal }) => {
		expect(
			foldChangelog({
				text,
				version,
				date: '2026-11-16',
				fragments: [],
				notes: [],
			}),
		).toEqual({ refusal })
	})

	it.each([
		{
			label: 'a fragment opening with an indented comment opener before a breaking item',
			text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
			fragments: [changed('changes/c.md', '    <!--\n\n- **Breaking:** z')],
			refusal:
				'section Changed: joining its blocks (breaking items first) changes how `<!--` reads; fence that block or indent it less (changes/c.md)',
		},
		{
			label: "a fragment's indented script tag after another fragment's breaking item",
			text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
			fragments: [
				changed('changes/a.md', '- **Breaking:** z'),
				changed('changes/b.md', '    <script>'),
			],
			refusal:
				'section Changed: joining its blocks (breaking items first) changes how `<script>` reads; fence that block or indent it less (changes/b.md, after changes/a.md)',
		},
		{
			label: 'two fragments joining an item and an indented comment, nothing breaking',
			text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
			fragments: [
				{
					file: 'changes/a.md',
					sections: [{ section: 'Added' as const, text: '- a' }],
				},
				{
					file: 'changes/b.md',
					sections: [{ section: 'Added' as const, text: '    <!-- shown -->' }],
				},
			],
			refusal:
				'section Added: joining its blocks (breaking items first) changes how `<!-- shown -->` reads; fence that block or indent it less (changes/b.md, after changes/a.md)',
		},
		{
			label:
				'the Unreleased part opening a section with an indented comment opener before a breaking item',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n    <!--\n\n- **Breaking:** z\n\n${OLD_RELEASE}`,
			fragments: [],
			refusal:
				'the Unreleased part of CHANGELOG.md: section Changed: joining its blocks (breaking items first) changes how `<!--` reads; fence that block or indent it less',
		},
	])('$label → refused, nothing folded', ({ text, fragments, refusal }) => {
		expect(
			foldChangelog({
				text,
				version: '0.8.0',
				date: '2026-11-16',
				fragments,
				notes: [],
			}),
		).toEqual({
			refusal,
		})
	})

	it.each([
		{
			label: 'an Unreleased summary opening with indented code',
			text: `${HEAD}\n## [Unreleased]\n\n    <!-- note\n\n### Changed\n\n- a.\n\n${OLD_RELEASE}`,
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n    <!-- note\n\n### Changed\n\n- a.\n\n${OLD_RELEASE}`,
		},
		{
			label: 'a section opening with indented code and no breaking item',
			text: `${HEAD}\n## [Unreleased]\n\n### Changed\n\n    code line\n\n- a.\n\n${OLD_RELEASE}`,
			folded: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Changed\n\n    code line\n\n- a.\n\n${OLD_RELEASE}`,
		},
	])('$label → its indentation kept', ({ text, folded }) => {
		expect(
			foldChangelog({
				text,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [],
				notes: [],
			}),
		).toEqual({
			text: folded,
		})
	})
})

const NO_NOTES: readonly NoEntryNote[] = []

const NOTE: NoEntryNote = {
	file: 'changes/n.none.md',
	reason: 'a wording fix',
}

const SUMMARY_ENTRY = '## [0.8.0] - 2026-11-10\n\nSummary kept.\n\n### Added\n\n- existing.\n\n'

/** A changelog whose newest section is [0.8.0], under the given Unreleased part. */
function refoldable(unreleased: string): string {
	return `${HEAD}\n## [Unreleased]\n\n${unreleased}${SUMMARY_ENTRY}${OLD_RELEASE}`
}

const SHIPPED_ITEM = [
	'- **Already shipped in 0.33.0, missing from its notes: the commit prune report.**',
	'  - the report is `pruneReport` and `commit` returns `{ reports: true }` when it runs.',
	'  - nothing else changes.',
].join('\n')

const SHIPPED_FRAGMENT: Fragment = {
	file: 'changes/a-shipped.md',
	sections: [{ section: 'Added', text: SHIPPED_ITEM }],
}

describe('foldChangelog, a version the changelog already holds', () => {
	it('without refold → the fact held, nothing written', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n### Added\n\n- x.\n\n${OLD_RELEASE}`,
				version: '0.7.0',
				date: '2026-11-16',
				fragments: [],
				notes: NO_NOTES,
			}),
		).toEqual({ held: true })
	})

	it('refold on a changelog without that version → refused, nothing folded again', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [changed('changes/a.md', '- a.')],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({ refusal: 'CHANGELOG.md holds no [0.8.0] to fold again' })
	})

	it('refold → existing entries, then the Unreleased ones, then the fragments, breaking first per section; both summaries; the section in place with the new date; Unreleased emptied', () => {
		expect(
			foldChangelog({
				text: refoldable(
					'Unreleased summary.\n\n### Added\n\n- unreleased entry.\n\n### Fixed\n\n- unreleased fix.\n\n',
				),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [
					{
						file: 'changes/a.md',
						sections: [{ section: 'Added', text: '- fragment a.' }],
					},
					{
						file: 'changes/b.md',
						sections: [
							{ section: 'Added', text: '- **Breaking:** fragment b.' },
							{ section: 'Changed', text: '- fragment b, changed.' },
						],
					},
				],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\nUnreleased summary.\n\n### Added\n\n- **Breaking:** fragment b.\n- existing.\n- unreleased entry.\n- fragment a.\n\n### Changed\n\n- fragment b, changed.\n\n### Fixed\n\n- unreleased fix.\n\n${OLD_RELEASE}`,
		})
	})

	it('refold with no Unreleased summary → the existing summary alone', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [changed('changes/a.md', '- a.')],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n### Changed\n\n- a.\n\n${OLD_RELEASE}`,
		})
	})

	it('refold of a version that is not the first version part → refused naming the newest', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.7.0',
				date: '2026-11-16',
				fragments: [changed('changes/a.md', '- a.')],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			refusal:
				'[0.7.0] is not the newest section of CHANGELOG.md ([0.8.0] is): release a version newer than 0.8.0',
		})
	})

	it('refold of a section that does not read → refused naming the problem, nothing written', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-10\n\n### Improved\n\n- x.\n\n${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [changed('changes/a.md', '- a.')],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			refusal:
				'[0.8.0] of CHANGELOG.md does not read, fix it by hand: heading "### Improved" is no section: Added, Changed, Deprecated, Removed, Fixed, Security',
		})
	})

	it('refold with no fragment, no note and an empty Unreleased part → refused, every entry already there', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			refusal:
				'[0.8.0] holds every entry already: no fragment, no no-entry note and no Unreleased entry to fold again',
		})
	})

	it('refold whose join reads otherwise → refused naming the file and the existing section as the one it follows', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [
					{ file: 'changes/b.md', sections: [{ section: 'Added', text: '    <!-- shown -->' }] },
				],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			refusal:
				'section Added: joining its blocks (breaking items first) changes how `<!-- shown -->` reads; fence that block or indent it less (changes/b.md, after [0.8.0] of CHANGELOG.md)',
		})
	})

	it('refold whose Unreleased part holds only a summary → a fold appending it after the existing one', () => {
		expect(
			foldChangelog({
				text: refoldable('Unreleased summary.\n\n'),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\nUnreleased summary.\n\n### Added\n\n- existing.\n\n${OLD_RELEASE}`,
		})
	})

	it('refold with a no-entry note alone → a fold: the section rewritten with its date', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [],
				notes: [NOTE],
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n${OLD_RELEASE}`,
		})
	})
})

describe('foldChangelog, a refold writes the version in place, once', () => {
	const REFOLD = {
		version: '0.8.0',
		date: '2026-11-16',
		fragments: [] as Fragment[],
		notes: NO_NOTES,
		refold: true as const,
	}

	it('the Unreleased heading below the version section → the section written under the emptied Unreleased heading, the old one gone', () => {
		expect(
			foldChangelog({
				...REFOLD,
				text: `${HEAD}\n## [0.8.0] - 2026-11-10\n\nSummary kept.\n\n### Added\n\n- existing.\n\n## [Unreleased]\n\n### Fixed\n\n- unreleased fix.\n\n${OLD_RELEASE}`,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n### Fixed\n\n- unreleased fix.\n\n${OLD_RELEASE}`,
		})
	})

	it('no Unreleased heading, the version the newest section → an Unreleased heading above, the section once', () => {
		expect(
			foldChangelog({
				...REFOLD,
				fragments: [changed('changes/a.md', '- a.')],
				text: `${HEAD}\n${SUMMARY_ENTRY}${OLD_RELEASE}`,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n### Changed\n\n- a.\n\n${OLD_RELEASE}`,
		})
	})

	it('the version section followed by the link block → the block kept after the section', () => {
		expect(
			foldChangelog({
				...REFOLD,
				fragments: [changed('changes/a.md', '- a.')],
				text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-10\n\nSummary kept.\n\n### Added\n\n- existing.\n\n[0.8.0]: https://example.test/v0.8.0\n[Unreleased]: https://example.test/compare\n`,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n### Changed\n\n- a.\n\n[0.8.0]: https://example.test/v0.8.0\n[Unreleased]: https://example.test/compare\n`,
		})
	})

	it('a CRLF changelog → read alike, written with LF', () => {
		expect(
			foldChangelog({
				...REFOLD,
				fragments: [changed('changes/a.md', '- a.')],
				text: refoldable('').replace(/\n/g, '\r\n'),
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n\n### Changed\n\n- a.\n\n${OLD_RELEASE}`,
		})
	})

	it('a second bracketed Unreleased part between the first and the version → kept whole after the refolded section, as a first fold keeps it', () => {
		expect(
			foldChangelog({
				...REFOLD,
				text: `${HEAD}\n## [Unreleased]\n\n### Added\n\n- u.\n\n## [Unreleased]\n\n### Fixed\n\n- second.\n\n${SUMMARY_ENTRY}${OLD_RELEASE}`,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n- u.\n\n## [Unreleased]\n\n### Fixed\n\n- second.\n\n${OLD_RELEASE}`,
		})
	})

	it('a section whose problem quotes a heading holding $& → the refusal keeps it literally', () => {
		expect(
			foldChangelog({
				...REFOLD,
				fragments: [changed('changes/a.md', '- a.')],
				text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-10\n\n### Imp$&oved\n\n- x.\n\n${OLD_RELEASE}`,
			}),
		).toEqual({
			refusal:
				'[0.8.0] of CHANGELOG.md does not read, fix it by hand: heading "### Imp$&oved" is no section: Added, Changed, Deprecated, Removed, Fixed, Security',
		})
	})
})

describe('foldChangelog, no-entry notes', () => {
	it('a first fold with notes alone and no Unreleased summary → the bare version heading', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [],
				notes: [NOTE],
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n${OLD_RELEASE}`,
		})
	})
})

const BREAKING_FRAGMENT: Fragment = {
	file: 'changes/b-breaking.md',
	sections: [{ section: 'Added', text: '- **Breaking:** the breaking line.' }],
}

describe('foldChangelog, an entry saying it shipped already', () => {
	it('a first fold writes it unchanged, nested sub-items and braces included', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [SHIPPED_FRAGMENT],
				notes: NO_NOTES,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n${SHIPPED_ITEM}\n\n${OLD_RELEASE}`,
		})
	})

	it('a refold writes it unchanged after the existing entries', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [SHIPPED_FRAGMENT],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- existing.\n${SHIPPED_ITEM}\n\n${OLD_RELEASE}`,
		})
	})

	it('beside a fragment sorting after it with a breaking item → no reordered refusal, the breaking line first, then the whole shipped block, one tight list', () => {
		expect(
			foldChangelog({
				text: `${HEAD}\n## [Unreleased]\n\n${OLD_RELEASE}`,
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [SHIPPED_FRAGMENT, BREAKING_FRAGMENT],
				notes: NO_NOTES,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- **Breaking:** the breaking line.\n${SHIPPED_ITEM}\n\n${OLD_RELEASE}`,
		})
	})

	it('the same on a refold → the breaking line first, the existing entry, then the whole shipped block, one tight list', () => {
		expect(
			foldChangelog({
				text: refoldable(''),
				version: '0.8.0',
				date: '2026-11-16',
				fragments: [SHIPPED_FRAGMENT, BREAKING_FRAGMENT],
				notes: NO_NOTES,
				refold: true,
			}),
		).toEqual({
			text: `${HEAD}\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- **Breaking:** the breaking line.\n- existing.\n${SHIPPED_ITEM}\n\n${OLD_RELEASE}`,
		})
	})
})
