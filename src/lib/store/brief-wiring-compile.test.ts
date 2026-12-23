import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	createWiringWorkspace,
	wiringBriefOf,
	wiringPlanOf,
	wiringRowOf,
	wiringSectionOf,
} from '../../../test/wiring-fixtures.ts'
import { checkBrief } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The words the one refusal's detail must hold; none: the plan passes. */
type Fault = { mentions: string[] }

/** A case as written: one compile row, the files committed on `main`, the refusal expected. */
type Spec = {
	/** The design row (SM-1) the case belongs to, then what it shows. */
	name: string
	site: string
	file: string
	/** The old export: its name and the file it is declared in. */
	old: { name: string; path: string }
	files: Record<string, string>
	fault?: Fault
}

const OLD_FILE = 'src/dataflow/old.ts'
const USER_FILE = 'src/dataflow/user.ts'
const OTHER_FILE = 'src/dataflow/other.ts'
const OLD = { name: 'retired', path: OLD_FILE }
const OLD_TEXT = 'export function retired() {}\n'
const OLD_TYPE_TEXT = 'export type Retired = string\n'
const OTHER_TEXT = 'export function retired() {}\nexport function sibling() {}\n'
const NOT_THERE_TEXT = 'export function sibling() {}\n'
const SITE_FIELD = 'steps[0]'
/** Astral characters: two UTF-16 units each, so a code-point scan drifts by one per character. */
const EMOJIS = '🚀'.repeat(12)
const CALLS = 'return retired()'
const NESTED_OLD_FILE = 'src/dataflow/nested/old.ts'
const NESTED_USER_FILE = 'src/dataflow/nested/user.ts'

/** A user of the old export: imports `specifier` and its declaration `use` holds `body`. */
function userOf(params: { specifier: string; body: string; names?: string }): string {
	const names = params.names ?? 'retired'
	return `import { ${names} } from '${params.specifier}'\nexport function use() {\n\t${params.body}\n}\n`
}

const SPECS: Spec[] = [
	// 4.1: the site is the old declaration itself
	{
		name: '4.1 pass: the site is the old declaration',
		site: 'retired',
		file: OLD_FILE,
		old: OLD,
		files: { [OLD_FILE]: OLD_TEXT },
	},
	// 4.3 (ii): the site's declaration uses the name, and its file is or imports from the old path
	{
		name: '4.3 pass: a site in the old file using the name',
		site: 'use',
		file: OLD_FILE,
		old: OLD,
		files: { [OLD_FILE]: `${OLD_TEXT}export function use() {\n\treturn retired()\n}\n` },
	},
	{
		name: '4.3 pass: imported with a .js specifier',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: { [OLD_FILE]: OLD_TEXT, [USER_FILE]: userOf({ specifier: './old.js', body: CALLS }) },
	},
	{
		name: '4.3 pass: imported with no extension',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: { [OLD_FILE]: OLD_TEXT, [USER_FILE]: userOf({ specifier: './old', body: CALLS }) },
	},
	{
		name: '4.3 pass: imported as a type',
		site: 'use',
		file: USER_FILE,
		old: { name: 'Retired', path: OLD_FILE },
		files: {
			[OLD_FILE]: OLD_TYPE_TEXT,
			[USER_FILE]:
				"import type { Retired } from './old.ts'\nexport function use(): Retired {\n\treturn ''\n}\n",
		},
	},
	// 4.2: the old export is no declaration of a typed base file
	{
		name: '4.2 the old file does not declare the name',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: NOT_THERE_TEXT,
			[USER_FILE]: userOf({ specifier: './old.ts', body: CALLS }),
		},
		fault: { mentions: ['retired', OLD_FILE] },
	},
	{
		name: '4.2 the old file is absent at the base',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: { [USER_FILE]: userOf({ specifier: './old.ts', body: CALLS }) },
		fault: { mentions: ['retired', OLD_FILE] },
	},
	{
		name: '4.2 the old file is a script',
		site: 'retired',
		file: 'src/dataflow/old.js',
		old: { name: 'retired', path: 'src/dataflow/old.js' },
		files: { 'src/dataflow/old.js': OLD_TEXT },
		fault: { mentions: ['retired', 'src/dataflow/old.js'] },
	},
	{
		name: '4.2 the old file is a document',
		site: 'retired',
		file: 'src/dataflow/old.md',
		old: { name: 'retired', path: 'src/dataflow/old.md' },
		files: { 'src/dataflow/old.md': OLD_TEXT },
		fault: { mentions: ['retired', 'src/dataflow/old.md'] },
	},
	// 4.3: the site's declaration does not use the old export, or its file does not hold the link
	{
		name: '4.3 the declaration only imports the name',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: userOf({ specifier: './old.ts', body: 'return 1' }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the name only in a comment',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: userOf({ specifier: './old.ts', body: 'return 1 // retired()' }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the name only in a comment after an emoji string',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: userOf({
				specifier: './old.ts',
				body: `const label = '${EMOJIS}'\n\treturn 1 // retired()`,
			}),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the name only in a string',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: userOf({ specifier: './old.ts', body: "return 'retired'" }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the name only as a member access',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: userOf({ specifier: './old.ts', body: 'return box.retired' }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the file imports the name from another file',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[OTHER_FILE]: OTHER_TEXT,
			[USER_FILE]: userOf({ specifier: './other.ts', body: CALLS }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the file imports another name from the old file',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: `${OLD_TEXT}export function sibling() {}\n`,
			[USER_FILE]: userOf({ specifier: './old.ts', names: 'sibling', body: CALLS }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the file declares a name of its own',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: 'function retired() {}\nexport function use() {\n\treturn retired()\n}\n',
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 the site has the old name in another file',
		site: 'retired',
		file: USER_FILE,
		old: OLD,
		files: { [OLD_FILE]: OLD_TEXT, [USER_FILE]: 'export function retired() {\n\treturn 1\n}\n' },
		fault: { mentions: ['retired', USER_FILE] },
	},
	{
		name: '4.3 a site in the old file not using the name',
		site: 'sibling',
		file: OLD_FILE,
		old: OLD,
		files: { [OLD_FILE]: `${OLD_TEXT}export function sibling() {}\n` },
		fault: { mentions: ['sibling', 'retired'] },
	},
	{
		name: '4.3 the file imports the name as a default',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[USER_FILE]: "import retired from './old.ts'\nexport function use() {\n\t" + CALLS + '\n}\n',
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 a same-named file in another folder',
		site: 'use',
		file: NESTED_USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: OLD_TEXT,
			[NESTED_OLD_FILE]: OLD_TEXT,
			[NESTED_USER_FILE]: userOf({ specifier: './old.ts', body: CALLS }),
		},
		fault: { mentions: ['use', 'retired'] },
	},
	{
		name: '4.3 pass: one import of two names',
		site: 'use',
		file: USER_FILE,
		old: OLD,
		files: {
			[OLD_FILE]: `${OLD_TEXT}export function sibling() {}\n`,
			[USER_FILE]: userOf({ specifier: './old.ts', names: 'sibling, retired', body: CALLS }),
		},
	},
]
/** The whole plan, the whole brief, the files and the refusals of a spec. */
function caseOf(spec: Spec) {
	const row = wiringRowOf({
		site: `\`${spec.site}\``,
		file: `\`${spec.file}\``,
		step: '1',
		bound: 'compile',
		oldExport: `\`${spec.old.name}\` in \`${spec.old.path}\``,
		note: 'caller of the old export',
	})
	return {
		name: spec.name,
		plan: wiringPlanOf({ sections: wiringSectionOf({ rows: [row] }) }),
		brief: wiringBriefOf(),
		files: spec.files,
		field: SITE_FIELD,
		faults: spec.fault === undefined ? [] : [spec.fault],
	}
}

const CASES = SPECS.map(caseOf)

/** A word as a whole word: no identifier character around it. */
function wordOf(word: string): string {
	return `(?<![\\w$])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`
}

/** The pattern a detail must match: every word held. */
function detailOf(fault: Fault): RegExp {
	return new RegExp(`^${fault.mentions.map((word) => `(?=[\\s\\S]*${wordOf(word)})`).join('')}`)
}

describe('checkBrief: lot start binds each compile site', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(CASES)('$name', ({ plan, brief, files, field, faults }) => {
		const { briefPath } = createWiringWorkspace({ plan, brief, files })
		const result = checkBrief({ briefPath, caseInsensitive: false })
		expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual(
			faults.map((fault) => ({
				rule: 'wiring',
				field,
				detail: expect.stringMatching(detailOf(fault)),
			})),
		)
		// a wiring fault is a refusal: nothing is checked
		expect(result.checked === undefined).toBe(faults.length > 0)
	})
})
