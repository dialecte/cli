/**
 * The hand-over card puts the base's answer under a revised case's reason (design RDB-1b D6; rows 2.2 and 2.3), and
 * lists a case its entry made red on the base the same way (D9; rows 3.4 and 3.5).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { tddIn } from '../../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../../test/carry-workspace.constants.ts'
import { caseLineOf } from '../../../test/red-b-lot-lines.ts'
import { noRepositoryCli } from '../../../test/repository-cli-probe.ts'
import { git, temporaryFolder } from '../../../test/scratch-repository.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	lotVerbIn,
	startTestWriter,
} from '../../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runGate } from '../../commands/gate.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from '../tdd/check-tdd-receipts.ts'
import { ledgerPath, readLedger } from '../tdd/tdd-files.ts'
import { buildHandoverCard } from './handover-card.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SUM_FILE = 'src/sum.ts'
const TEST_FILE = 'src/sum.test.ts'
const CASE = 'src/sum.test.ts::sum > a'
const SIZE_FILE = 'src/size.ts'
const SIZE_TEST = 'src/size.test.ts'
const SIZE_CASE = 'src/size.test.ts::size > a'
const REASON = 'reworded'
const ENTRY_INDENT = '           '

const ADDS = 'export function sum(a: number, b: number): number {\n\treturn a + b\n}\n'
const MULTIPLIES = 'export function sum(a: number, b: number): number {\n\treturn a * b\n}\n'

function testText(body: string): string {
	return `import { sum } from './sum.ts'\nimport { describe, expect, it } from 'vitest'\ndescribe('sum', () => {\n\tit('a', () => { ${body} })\n})\n`
}

function sizeTestText(body: string): string {
	return `import { size } from './size.ts'\nimport { describe, expect, it } from 'vitest'\ndescribe('size', () => {\n\tit('a', () => { ${body} })\n})\n`
}

/** A lot's package: its files, runs and verbs, each dated after the one before. */
function lotPackage() {
	const { root, lot } = createLotVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
		files: {
			[SUM_FILE]: ADDS,
			[TEST_FILE]: testText('expect(sum(1, 2)).toBe(3)'),
		},
	})
	let ticks = 0
	function nextTime(): Date {
		ticks += 1
		return new Date(TDD_NOW.getTime() + ticks * 1000)
	}
	function put(written: Record<string, string>): void {
		for (const [file, text] of Object.entries(written)) {
			mkdirSync(dirname(join(root, file)), { recursive: true })
			writeFileSync(join(root, file), text)
		}
	}
	async function run(argv: string[]) {
		return await tddIn({ cwd: root, argv, now: nextTime() })
	}
	async function revise(entry: string): Promise<void> {
		await startTestWriter({ root, lot })
		await lotVerbIn({
			root,
			argv: ['revised', entry, REASON],
			now: nextTime(),
		})
	}
	/** The card's tdd lines after a gate run on the tree as it is. */
	async function cardLines(): Promise<string[]> {
		await runGate({ cwd: root, argv: ['--declare', 'src/'] })
		const card = buildHandoverCard({
			root,
			folder: temporaryFolder('dialecte-card-folder-'),
			branch: 'main',
			head: git({ root, args: ['rev-parse', 'HEAD'] }).trim(),
			notes: undefined,
			lots: [],
			commits: [],
			probe: noRepositoryCli,
		})
		return (card.tdd ?? []).map((line) => line.text)
	}
	return {
		root,
		put,
		red: () => run(['red']),
		green: () => run(['green']),
		revise,
		cardLines,
	}
}

type LotPackage = ReturnType<typeof lotPackage>

/** The base's case, following a new behaviour. */
async function followsNewBehaviour(pack: LotPackage): Promise<void> {
	pack.put({
		[TEST_FILE]: testText('expect(sum(1, 2)).toBe(2)'),
		[SUM_FILE]: MULTIPLIES,
	})
	await pack.revise(CASE)
}

/** The base's case, weakened. */
async function weakened(pack: LotPackage): Promise<void> {
	pack.put({
		[TEST_FILE]: testText('expect(sum(1, 2)).toBeDefined()'),
		[SUM_FILE]: MULTIPLIES,
	})
	await pack.revise(CASE)
}

/** A case of a file the lot adds, red, green, then emptied in place. */
async function emptiedInPlace(pack: LotPackage): Promise<void> {
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText('expect(size()).toBeGreaterThan(2)'),
	})
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 3\n' })
	await pack.green()
	pack.put({ [SIZE_TEST]: sizeTestText('expect(size).toBeDefined()') })
	await pack.revise(SIZE_CASE)
}

/** The card's lines of one revised case: its title, then the entry's reason and what follows under it. */
function entryOf(params: { lines: string[]; title: string; count: number }): string[] {
	const start = params.lines.indexOf(`  revised  ${params.title}`)
	return start < 0 ? [] : params.lines.slice(start, start + params.count)
}

const CARD_ROWS = [
	{
		row: 'it passes on the base',
		scenario: weakened,
		title: 'src/sum.test.ts › sum > a',
		words: 'passes on the base too',
	},
	{
		row: 'it fails on the base',
		scenario: followsNewBehaviour,
		title: 'src/sum.test.ts › sum > a',
		words: 'fails on the base',
	},
	{
		row: 'the base cannot load it',
		scenario: emptiedInPlace,
		title: 'src/size.test.ts › size > a',
		words: "the base can't load src/size.ts",
	},
]

describe('the card’s revised case', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(CARD_ROWS)(
		'2.2 $row → the words under the reason',
		async ({ scenario, title, words }) => {
			const pack = lotPackage()
			await scenario(pack)
			await pack.red()

			const lines = await pack.cardLines()

			expect(entryOf({ lines, title, count: 3 })).toEqual([
				`  revised  ${title}`,
				`${ENTRY_INDENT}${REASON}`,
				`${ENTRY_INDENT}${words}`,
			])
		},
	)

	it('2.3 a revised receipt of an older cli → the reason alone', async () => {
		const pack = lotPackage()
		await followsNewBehaviour(pack)
		await pack.red()
		forgetAnswers(pack.root)

		const lines = await pack.cardLines()

		expect(entryOf({ lines, title: 'src/sum.test.ts › sum > a', count: 3 })).toEqual([
			'  revised  src/sum.test.ts › sum > a',
			`${ENTRY_INDENT}${REASON}`,
		])
	})
})

/** The ledger as an older cli wrote it: no receipt holds the base's answer. */
function forgetAnswers(root: string): void {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const entries = ledger.entries.map(function withoutAnswer(entry) {
		if (entry.kind === 'freeze') return entry
		const { onBase: _onBase, ...older } = entry
		return older
	})
	writeFileSync(ledgerPath(root), `${JSON.stringify({ ...ledger, entries }, null, '\t')}\n`)
}

const HELPER = 'src/test/wanted.ts'
const SUBTRACTS = 'export function sum(a: number, b: number): number {\n\treturn a - b\n}\n'
const RED_ON_BASE = 'red on base'
const UNUSED_REVISED = /unused\s+revised/
const TITLE = 'src/sum.test.ts › sum > a'

function wantedText(value: string): string {
	return `import { expect } from 'vitest'\nexport function wanted(): unknown {\n\tvoid expect\n\treturn ${value}\n}\n`
}

/** The helper weakened in part: still more than the base's `sum` gives. */
const PARTLY_WEAK = wantedText('expect.toSatisfy((n: number) => n > 1.5)')

function wantedTestText(body: string): string {
	return `import { wanted } from './test/wanted.ts'\n${testText(body)}`
}

/** A lot whose base has a wrong `sum`, whose case reads a helper of the lot. */
function helperPackage() {
	const { root, lot } = createLotVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
		files: { [SUM_FILE]: SUBTRACTS },
	})
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	let ticks = 0
	let inStation = false
	function nextTime(): Date {
		ticks += 1
		return new Date(TDD_NOW.getTime() + ticks * 1000)
	}
	function put(written: Record<string, string>): void {
		for (const [file, text] of Object.entries(written)) {
			mkdirSync(dirname(join(root, file)), { recursive: true })
			writeFileSync(join(root, file), text)
		}
	}
	async function run(argv: string[]) {
		return await tddIn({ cwd: root, argv, now: nextTime() })
	}
	async function red(): Promise<string | undefined> {
		const { output } = await run(['red'])
		return caseLineOf({ output, id: CASE })
	}
	async function revise(entry: string): Promise<void> {
		if (!inStation) await startTestWriter({ root, lot })
		inStation = true
		await lotVerbIn({
			root,
			argv: ['revised', entry, REASON],
			now: nextTime(),
		})
	}
	/** The gate's flag line of the case, and the card after a gate run on the tree as it is. */
	async function gateAndCard() {
		const step = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			ref: base,
		})
		const lines = (step.status === 'failed' ? step.lines : step.details) ?? []
		await runGate({ cwd: root, argv: ['--declare', 'src/'] })
		const card = buildHandoverCard({
			root,
			folder: temporaryFolder('dialecte-card-folder-'),
			branch: 'main',
			head: git({ root, args: ['rev-parse', 'HEAD'] }).trim(),
			notes: undefined,
			lots: [],
			commits: [],
			probe: noRepositoryCli,
		})
		const cardLines = (card.tdd ?? []).map((line) => line.text)
		return {
			flag: lines.filter((line) => line.startsWith('flag ') && line.includes(CASE)),
			entry: entryOf({ lines: cardLines, title: TITLE, count: 3 }),
			unused: cardLines.filter((line) => UNUSED_REVISED.test(line)),
		}
	}
	return { root, put, red, green: () => run(['green']), revise, gateAndCard }
}

type HelperPackage = ReturnType<typeof helperPackage>

/** The case red, then the implementation of `sum` that makes it pass. */
async function firstRed(pack: HelperPackage): Promise<void> {
	pack.put({
		[HELPER]: wantedText('3'),
		[TEST_FILE]: wantedTestText('expect(sum(1, 2)).toEqual(wanted())'),
	})
	await pack.red()
}

/** Red, green, red again. */
async function redAfterGreen(pack: HelperPackage): Promise<void> {
	await firstRed(pack)
	pack.put({ [SUM_FILE]: ADDS })
	await pack.green()
	pack.put({
		[SUM_FILE]: MULTIPLIES,
		[TEST_FILE]: wantedTestText('expect(sum(2, 1)).toEqual(wanted())'),
	})
	await pack.red()
}

const ON_THE_CARD = {
	flag: [`flag  ${CASE}  ${RED_ON_BASE}`],
	entry: [`  revised  ${TITLE}`, `${ENTRY_INDENT}${REASON}`, `${ENTRY_INDENT}${RED_ON_BASE}`],
	unused: [],
}

describe(
	'the card’s case made red on the base by its entry',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('3.4 a partial weakening under an exact entry → flagged by tdd red and the gate, listed on the card, still so after a later red and green', async () => {
			const pack = helperPackage()
			await redAfterGreen(pack)
			pack.put({ [HELPER]: PARTLY_WEAK })
			await pack.revise(CASE)

			const red = await pack.red()
			await pack.green()
			const first = await pack.gateAndCard()
			pack.put({
				[SUM_FILE]: MULTIPLIES,
				[TEST_FILE]: wantedTestText('expect(sum(1, 1)).toEqual(wanted())'),
			})
			await pack.red()
			await handToImplementer({ root: pack.root })
			pack.put({ [SUM_FILE]: ADDS.replace('a + b', 'b + a') })
			await pack.green()
			const later = await pack.gateAndCard()

			expect({
				flagged: red?.endsWith(`flags: ${RED_ON_BASE}`),
				first,
				later,
			}).toEqual({
				flagged: true,
				first: ON_THE_CARD,
				later: ON_THE_CARD,
			})
		})

		it('3.4 after the refusal under a helper entry, then the exact entry → the older entry is not called unused', async () => {
			const pack = helperPackage()
			await redAfterGreen(pack)
			pack.put({ [HELPER]: PARTLY_WEAK })
			await pack.revise(HELPER)
			await pack.red()
			await pack.revise(CASE)
			await pack.red()
			await pack.green()

			const shown = await pack.gateAndCard()

			expect(shown).toEqual(ON_THE_CARD)
		})

		it('3.5 never green, the helper changed under an entry on the helper → listed on the card, the entry not unused', async () => {
			const pack = helperPackage()
			await firstRed(pack)
			pack.put({ [SUM_FILE]: MULTIPLIES, [HELPER]: PARTLY_WEAK })
			await pack.revise(HELPER)

			const red = await pack.red()
			await pack.green()

			const shown = await pack.gateAndCard()

			expect({ flagged: red?.endsWith(`flags: ${RED_ON_BASE}`), ...shown }).toEqual({
				flagged: true,
				...ON_THE_CARD,
			})
		})
	},
)
