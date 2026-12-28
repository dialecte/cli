/**
 * The kinds of file the package's `tsconfig.build.json` leaves out by name are test code, as that config stands at the
 * lot base. The answers come from the declaration reader and the predicate; the runs at the end are real vitest runs.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { BASE_UNREAD_NOTE } from '../../test/package-declaration-lot.constants.ts'
import { commitAll, lotBranch, manifestText } from '../../test/package-declaration-lot.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	TDO_ADD_IMPLEMENTED,
	TDO_ADD_STUB,
	TDO_CASE,
	TDO_GUARD_SCENARIO_TIMEOUT,
} from '../../test/tdo-guard-production.constants.ts'
import { receiptsAfter, tdd } from '../../test/tdo-guard-production.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { readPackageDeclaration } from '../lib/tdd/package-declaration.ts'
import { isPackageTestCode } from '../lib/tdd/tdd-files.ts'
import { PASSES_ON_LOT_BASE } from '../lib/tdd/tdd.constants.ts'

import { describe, expect, it } from 'vitest'

const CONFIG = 'tsconfig.build.json'
const BY_NAME = '**/*.fixtures.ts'
const FIXTURE = 'src/sum.fixtures.ts'
const WIDGET = 'packages/widget'

function configText(config: Record<string, unknown>): string {
	return `${JSON.stringify(config, null, '\t')}\n`
}

/** `include: ["src"]` and the given `exclude` patterns. */
function excluding(...exclude: string[]): string {
	return configText({ include: ['src'], exclude })
}

type KindRow = {
	row: string
	/** The base's files beside `package.json`. */
	files: Record<string, string>
	/** The package's folder in the repository. */
	folder?: string
	dialecte?: Record<string, unknown>
	/** Written after the lot branch, never committed. */
	untracked?: Record<string, string>
	file: string
	testCode: boolean
}

/** A branch `lot` over `row`'s base, with the asked file on disk; the package's root. */
function packageOf(row: KindRow): string {
	const folder = row.folder ?? '.'
	const top = lotBranch({
		files: {
			'.gitignore': 'node_modules\n',
			[join(folder, 'package.json')]: manifestText(row.dialecte ?? {}),
			...row.files,
		},
	})
	const root = join(top, folder)
	writeFiles({ root, files: { [row.file]: 'export const A = 1\n', ...row.untracked } })
	return root
}

/** Whether `file` is test code by the declaration of the package at `root`; the refusal when it does not read. */
function testCodeAnswer(params: { root: string; file: string }): boolean | string {
	const read = readPackageDeclaration({ root: params.root })
	if ('unread' in read) return read.unread.text
	return isPackageTestCode({ ...params, declaration: read.declaration })
}

const OWN = { [CONFIG]: excluding(BY_NAME) }

const PATTERN_ROWS: KindRow[] = [
	{ row: 'a name pattern → test code', files: OWN, file: FIXTURE, testCode: true },
	{
		row: 'a name pattern under a folder → test code',
		files: { [CONFIG]: excluding('src/**/*.setup.ts') },
		file: 'src/db/x.setup.ts',
		testCode: true,
	},
	{
		row: 'a name pattern with a wildcard after its dotted literal → test code',
		files: { [CONFIG]: excluding('**/*.copies.modules*.ts') },
		file: 'src/a.copies.modules-two.ts',
		testCode: true,
	},
	{
		row: 'a folder → not test code',
		files: { [CONFIG]: excluding('src/store/contract/**') },
		file: 'src/store/contract/run.ts',
		testCode: false,
	},
	{
		row: 'a folder by its name alone → not test code',
		files: { [CONFIG]: excluding('src/store') },
		file: 'src/store/run.ts',
		testCode: false,
	},
	{
		row: 'an exact path with a dotted name → not test code',
		files: { [CONFIG]: excluding(FIXTURE) },
		file: FIXTURE,
		testCode: false,
	},
	{
		row: 'every .ts of a folder → not test code',
		files: { [CONFIG]: excluding('src/legacy/*.ts') },
		file: 'src/legacy/old.ts',
		testCode: false,
	},
	{
		row: 'a bare extension of two dots → not test code',
		files: { [CONFIG]: excluding('**/*.d.ts') },
		file: 'src/env.d.ts',
		testCode: false,
	},
	{
		row: 'a bare .tsx of a folder → not test code',
		files: { [CONFIG]: excluding('src/worker/*.tsx') },
		file: 'src/worker/view.tsx',
		testCode: false,
	},
	{
		row: 'a file outside include → not test code',
		files: OWN,
		file: 'scripts/sum.fixtures.ts',
		testCode: false,
	},
	{ row: 'no tsconfig.build.json → not test code', files: {}, file: FIXTURE, testCode: false },
	{
		row: 'a pattern only in tsconfig.json → not test code',
		files: { 'tsconfig.json': excluding(BY_NAME) },
		file: FIXTURE,
		testCode: false,
	},
	{
		row: 'a name pattern under a declared production folder → not test code',
		files: OWN,
		dialecte: { tdd: { production: ['src/support'] } },
		file: 'src/support/sum.fixtures.ts',
		testCode: false,
	},
	{
		row: 'a vitest setup file of a left-out kind → production',
		files: {
			[CONFIG]: excluding('**/*.setup.ts'),
			'vitest.config.ts': "export default { test: { setupFiles: ['./src/x.setup.ts'] } }\n",
		},
		file: 'src/x.setup.ts',
		testCode: false,
	},
]

const NORMALISATION_ROWS: KindRow[] = [
	{
		row: 'a pattern starting with ./ → test code',
		files: { [CONFIG]: excluding('./src/**/*.fixtures.ts') },
		file: FIXTURE,
		testCode: true,
	},
	{
		row: 'a pattern starting with ${configDir}/ → test code',
		files: { [CONFIG]: excluding('${configDir}/**/*.fixtures.ts') },
		file: FIXTURE,
		testCode: true,
	},
	{
		row: 'an include naming a folder with ./ and a trailing / → everything under it',
		files: { [CONFIG]: configText({ include: ['./src/'], exclude: [BY_NAME] }) },
		file: 'src/deep/sum.fixtures.ts',
		testCode: true,
	},
	{
		row: 'no include → every file',
		files: { [CONFIG]: configText({ exclude: [BY_NAME] }) },
		file: 'scripts/sum.fixtures.ts',
		testCode: true,
	},
]

const INHERITED_ROWS: KindRow[] = [
	{
		row: 'a pattern inherited from a root config → test code',
		folder: WIDGET,
		files: {
			'tsconfig.base.json': configText({ exclude: [BY_NAME] }),
			[`${WIDGET}/${CONFIG}`]: configText({
				extends: '../../tsconfig.base.json',
				include: ['src'],
			}),
		},
		file: FIXTURE,
		testCode: true,
	},
	{
		row: 'a pattern inherited from a config in node_modules → test code',
		files: { [CONFIG]: configText({ extends: './node_modules/shared/tsconfig.json' }) },
		untracked: {
			'node_modules/shared/tsconfig.json': configText({
				include: ['../../src'],
				exclude: ['../../**/*.fixtures.ts'],
			}),
		},
		file: FIXTURE,
		testCode: true,
	},
	{
		row: 'a pattern climbing into a sibling folder → not test code',
		folder: WIDGET,
		files: { [`${WIDGET}/${CONFIG}`]: excluding('../other/**/*.fixtures.ts') },
		file: FIXTURE,
		testCode: false,
	},
	{
		row: 'a package folder holding glob characters → its own pattern still counts',
		folder: 'packages/(widget)',
		files: { [`packages/(widget)/${CONFIG}`]: excluding(BY_NAME) },
		file: FIXTURE,
		testCode: true,
	},
]

describe('isPackageTestCode by the build config', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([...PATTERN_ROWS, ...NORMALISATION_ROWS, ...INHERITED_ROWS])('$row', (row) => {
		const root = packageOf(row)

		expect(testCodeAnswer({ root, file: row.file })).toBe(row.testCode)
	})

	it('a deleted file of a left-out kind → test code', () => {
		const root = lotBranch({
			files: {
				'package.json': manifestText({}),
				[FIXTURE]: 'export const A = 1\n',
				...OWN,
			},
		})
		rmSync(join(root, FIXTURE))

		expect(testCodeAnswer({ root, file: FIXTURE })).toBe(true)
	})
})

type LotEditRow = {
	row: string
	/** The base's files beside `package.json`. */
	base: Record<string, string>
	/** What the lot commits over them. */
	lot: Record<string, string>
	testCode: boolean
}

const PARENT = 'tsconfig.base.json'
const EXTENDING = configText({ extends: './tsconfig.base.json', include: ['src'] })

const LOT_EDIT_ROWS: LotEditRow[] = [
	{
		row: 'the lot takes the pattern out → still test code',
		base: { [CONFIG]: excluding(BY_NAME) },
		lot: { [CONFIG]: excluding() },
		testCode: true,
	},
	{
		row: 'the lot takes the pattern out of an inherited config → still test code',
		base: { [CONFIG]: EXTENDING, [PARENT]: configText({ exclude: [BY_NAME] }) },
		lot: { [PARENT]: configText({ exclude: [] }) },
		testCode: true,
	},
	{
		row: 'the lot adds the pattern → still production',
		base: { [CONFIG]: excluding() },
		lot: { [CONFIG]: excluding(BY_NAME) },
		testCode: false,
	},
	{
		row: 'the lot adds the build config, the base has none → still production',
		base: {},
		lot: { [CONFIG]: excluding(BY_NAME) },
		testCode: false,
	},
]

describe('the left-out kinds at the lot base', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(LOT_EDIT_ROWS)('$row', (row) => {
		const root = packageOf({ ...row, files: row.base, file: FIXTURE })
		writeFiles({ root, files: row.lot })
		commitAll(root)

		expect(testCodeAnswer({ root, file: FIXTURE })).toBe(row.testCode)
	})

	it('a base config that does not parse, repaired in the lot → the worktree counts, and the read says so', () => {
		const root = lotBranch({ files: { 'package.json': manifestText({}), [CONFIG]: '{' } })
		writeFiles({ root, files: OWN })
		commitAll(root)

		const read = readPackageDeclaration({ root })
		const said = 'note' in read && BASE_UNREAD_NOTE.test(read.note ?? '')

		expect({ said, testCode: testCodeAnswer({ root, file: FIXTURE }) }).toEqual({
			said: true,
			testCode: true,
		})
	})
})

type UnreadRow = { row: string; config: string }

const MISSING_PARENT = './missing.json'

const UNREAD_ROWS: UnreadRow[] = [
	{ row: 'a syntax error → unread', config: '{ "include": [' },
	{
		row: 'an unreadable extends and no exclude of its own → unread',
		config: configText({ extends: MISSING_PARENT, include: ['src'] }),
	},
	{
		row: 'an unreadable extends and no include of its own → unread',
		config: configText({ extends: MISSING_PARENT, exclude: [BY_NAME] }),
	},
]

type ReadsRow = { row: string; config: string }

const COMMENTED_CONFIG = [
	'// what ships',
	'{',
	'\t/* the sources */',
	'\t"include": ["src",],',
	`\t"exclude": ["${BY_NAME}",], // test support`,
	'}',
	'',
].join('\n')

const READS_ROWS: ReadsRow[] = [
	{
		row: 'an unreadable extends beside its own include and exclude → reads, test code',
		config: configText({ extends: MISSING_PARENT, include: ['src'], exclude: [BY_NAME] }),
	},
	{
		row: 'no file of the base under include → reads, test code',
		config: excluding(BY_NAME),
	},
	{ row: 'comments and trailing commas → reads, test code', config: COMMENTED_CONFIG },
]

describe('readPackageDeclaration over the build config', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(UNREAD_ROWS)('$row', (row) => {
		const root = lotBranch({ files: { 'package.json': manifestText({}), ...OWN } })
		writeFiles({ root, files: { [CONFIG]: row.config } })

		const read = readPackageDeclaration({ root })
		const named = 'unread' in read && read.unread.text.includes(CONFIG)

		expect({ unread: 'unread' in read, named }).toEqual({ unread: true, named: true })
	})

	it.each(READS_ROWS)('$row', (row) => {
		const root = packageOf({
			row: row.row,
			files: { [CONFIG]: row.config },
			file: FIXTURE,
			testCode: true,
		})

		expect(testCodeAnswer({ root, file: FIXTURE })).toBe(true)
	})
})

const ADD_FILE = 'src/add.ts'

const TOOL_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

/** A test whose assertion reads its expected sum from the helper at `from`. */
function sumTest(params: { from: string; assertion?: string }): string {
	const { from, assertion = 'expect(add(1, 2)).toBe(expectedSum())' } = params
	return [
		"import { add } from './add.ts'",
		`import { expectedSum } from '${from}'`,
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('sums each row', () => { ${assertion} })`,
		'})',
		'',
	].join('\n')
}

const SUM_HELPER = 'export function expectedSum(): number {\n\treturn 3\n}\n'
const SUM_HELPER_CHANGED = 'export function expectedSum(): number {\n\treturn 1 + 2\n}\n'
const SUM_HELPER_THROWING =
	"export function expectedSum(): number {\n\tthrow new Error('boom')\n}\n"

/** A branch `lot` of a vitest package whose `main` holds `files`. */
function vitestLot(files: Record<string, string>): string {
	const root = createVitestPackage({ files })
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	return root
}

const LEFT_OUT_WORDS =
	/left out by .{0,2}\*\*\/\*\.fixtures\.ts.{0,2} in .{0,2}tsconfig\.build\.json.{0,2} at the lot base/

type FrozenRow = {
	row: string
	helper: string
	from: string
	/** The build config as the lot leaves it after the red. */
	lotConfig: string
	named: boolean
}

const FROZEN_ROWS: FrozenRow[] = [
	{
		row: 'a helper left out by name, changed after the red → refused, naming the pattern',
		helper: FIXTURE,
		from: './sum.fixtures.ts',
		lotConfig: excluding(BY_NAME),
		named: true,
	},
	{
		row: 'its pattern taken out by the lot → still refused, naming the pattern',
		helper: FIXTURE,
		from: './sum.fixtures.ts',
		lotConfig: excluding(),
		named: true,
	},
	{
		row: 'guard: a helper in a test folder → refused, no pattern named',
		helper: 'src/test/sum.fixtures.ts',
		from: './test/sum.fixtures.ts',
		lotConfig: excluding(BY_NAME),
		named: false,
	},
]

describe('tdd over a helper left out by name', { timeout: TDO_GUARD_SCENARIO_TIMEOUT }, () => {
	it.each(FROZEN_ROWS)('$row', async (row) => {
		const root = vitestLot({ [ADD_FILE]: TDO_ADD_STUB, [row.helper]: SUM_HELPER, ...OWN })
		writeFiles({ root, files: { [TDO_CASE.file]: sumTest(row) } })
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, row.helper), SUM_HELPER_CHANGED)
		writeFileSync(join(root, ADD_FILE), TDO_ADD_IMPLEMENTED)
		writeFiles({ root, files: { [CONFIG]: row.lotConfig } })

		const green = await tdd({ cwd: root, argv: ['green'] })

		expect({
			exitCode: green.exitCode,
			named: LEFT_OUT_WORDS.test(green.output),
		}).toEqual({ exitCode: 1, named: row.named })
	})

	it('a helper left out by name, changed after the red → the refusal names the file and the pattern, whole', async () => {
		const root = vitestLot({ [ADD_FILE]: TDO_ADD_STUB, [FIXTURE]: SUM_HELPER, ...OWN })
		writeFiles({ root, files: { [TDO_CASE.file]: sumTest({ from: './sum.fixtures.ts' }) } })
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, FIXTURE), SUM_HELPER_CHANGED)
		writeFileSync(join(root, ADD_FILE), TDO_ADD_IMPLEMENTED)

		const green = await tdd({ cwd: root, argv: ['green'] })

		expect(green.output).toContain(
			`${FIXTURE} (left out by \`**/*.fixtures.ts\` in tsconfig.build.json at the lot base)`,
		)
	})

	it('a left-out helper throwing inside an assertion on the base, fixed in the lot → laid over the base: passes there', async () => {
		const root = vitestLot({
			[ADD_FILE]: TDO_ADD_IMPLEMENTED,
			[FIXTURE]: SUM_HELPER_THROWING,
			...OWN,
		})
		writeFiles({
			root,
			files: {
				[FIXTURE]: SUM_HELPER,
				[TDO_CASE.file]: sumTest({
					from: './sum.fixtures.ts',
					assertion: 'expect(() => add(1, expectedSum())).not.toThrow()',
				}),
			},
		})
		commitAll(root)

		await tdd({ cwd: root, argv: ['red'] })

		expect(receiptsAfter({ root, before: 0 }).at(-1)?.reason).toBe(PASSES_ON_LOT_BASE)
	})

	it('guard: a tool in a left-out folder with its own test → red, then green', async () => {
		const root = vitestLot({ 'tsconfig.build.json': excluding('src/tools/**') })
		writeFiles({
			root,
			files: { 'src/tools/add.ts': TDO_ADD_STUB, 'src/tools/add.test.ts': TOOL_TEST },
		})

		const red = await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, 'src/tools/add.ts'), TDO_ADD_IMPLEMENTED)
		const green = await tdd({ cwd: root, argv: ['green'] })

		expect([red.exitCode, green.exitCode]).toEqual([0, 0])
	})
})

describe('the help on what is test code', () => {
	it.each([
		[
			'tdd',
			'test-code - a test file, a file in a test or fixture folder, a snapshot, and a file tsconfig.build.json includes and leaves out by a name pattern (**/*.fixtures.ts, not a folder, an exact path or a bare extension); never a declared production folder nor the suite infrastructure; tdd green names the pattern when it refuses such a file changed since the red',
		],
		[
			'lot',
			"station write check - what is test code and what is production follows the package's declaration at the lot base (see dialecte tdd), a file kind its tsconfig.build.json leaves out by name included; one that does not read refuses with its text",
		],
	] as const)('%s → says it in these words', (command, note) => {
		expect(COMMAND_MAP[command].notes).toContain(note)
	})
})
