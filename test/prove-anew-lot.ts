/**
 * A store lot of two vitest or pytest packages whose receipts a route text speaks of, and the walk of that text: the
 * verbs it prints, run as printed from the package's folder in the main checkout, then `tdd red` in the lot's
 * worktree. Production is never written after the setup.
 */
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import {
	PACKAGE_A,
	PACKAGE_B,
	SETUP_GREEN_AT,
	SETUP_RED_AT,
	WALK_AT,
	WALK_PERSON,
	WALK_REASON,
	WALK_RED_AT,
	WALK_RUNNERS,
} from './prove-anew-lot.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { stepOf, stripPackages } from './tdd-ledger-package.ts'

import type { RebuiltLot } from './carry-tdd-workspace.types.ts'

/** The files of `folder`, their paths from the repository top. */
function under(params: { folder: string; files: Record<string, string> }): Record<string, string> {
	const { folder, files } = params
	return Object.fromEntries(
		Object.entries(files).map(([file, text]) => [`${folder}/${file}`, text]),
	)
}

async function proveIn(params: { lot: RebuiltLot; folder: string; files: Record<string, string> }) {
	const { lot, folder, files } = params
	const cwd = join(lot.worktree, folder)
	await tddIn({ cwd, argv: ['red'], now: SETUP_RED_AT })
	writeFiles({ root: cwd, files })
	await tddIn({ cwd, argv: ['green'], now: SETUP_GREEN_AT })
}

function lotOf(params: {
	runner: keyof typeof WALK_RUNNERS
	committed: Record<string, string>
	rebuilt: Record<string, string>
}): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { '.gitignore': WALK_RUNNERS[params.runner].ignore, ...params.committed },
		source: { canned: true },
		rebuilt: params.rebuilt,
		from: false,
	})
}

/**
 * `a` proven red then green, `b` holding the same test case: its code right on the base (`rightOnBase`), written in
 * the lot (`newInLot`), or the one of `a` (`elsewhere`).
 */
export async function receiptsElsewhereLot(params: {
	runner: keyof typeof WALK_RUNNERS
	code: 'rightOnBase' | 'newInLot' | 'elsewhere'
}): Promise<RebuiltLot> {
	const runner = WALK_RUNNERS[params.runner]
	const bCode = {
		rightOnBase: { committed: { [runner.code]: runner.right }, written: {} },
		newInLot: {
			committed: { [runner.code]: runner.wrong },
			written: { [runner.code]: runner.right },
		},
		elsewhere: { committed: {}, written: {} },
	}[params.code]
	const bManifests = params.code === 'elsewhere' ? runner.elsewhereManifests : runner.manifests
	const bText = params.code === 'elsewhere' ? runner.elsewhereText : runner.testText
	const lot = await lotOf({
		runner: params.runner,
		committed: {
			...under({ folder: PACKAGE_A, files: { ...runner.manifests, [runner.code]: runner.wrong } }),
			...under({ folder: PACKAGE_B, files: { ...bManifests, ...bCode.committed } }),
		},
		rebuilt: under({ folder: PACKAGE_A, files: { [runner.test]: runner.testText } }),
	})
	await proveIn({ lot, folder: PACKAGE_A, files: { [runner.code]: runner.right } })
	writeFiles({
		root: join(lot.worktree, PACKAGE_B),
		files: { ...bCode.written, [runner.test]: bText },
	})
	return lot
}

/**
 * Receipts of `a` that name no package beside a package `b` with a test file: a red and a green (`red`), or an
 * `unchanged` receipt and no red (`none`).
 */
export async function unnamedLot(params: {
	runner: keyof typeof WALK_RUNNERS
	holds: 'red' | 'none'
}): Promise<RebuiltLot> {
	const runner = WALK_RUNNERS[params.runner]
	const code = params.holds === 'red' ? runner.wrong : runner.right
	const base = params.holds === 'red' ? {} : { [runner.test]: runner.testText }
	const lot = await lotOf({
		runner: params.runner,
		committed: {
			...under({ folder: PACKAGE_A, files: { ...runner.manifests, [runner.code]: code, ...base } }),
			...under({
				folder: PACKAGE_B,
				files: { ...runner.manifests, [runner.test]: runner.testText },
			}),
		},
		rebuilt: under({
			folder: PACKAGE_A,
			files: {
				[runner.test]: params.holds === 'red' ? runner.testText : runner.noted,
			},
		}),
	})
	const cwd = join(lot.worktree, PACKAGE_A)
	if (params.holds === 'red')
		await proveIn({ lot, folder: PACKAGE_A, files: { [runner.code]: runner.right } })
	else await tddIn({ cwd, argv: ['red'], now: SETUP_RED_AT })
	stripPackages(lot.worktree)
	return lot
}

/** The bytes of each production file of the two packages in the lot's worktree; `absent` where there is none. */
export function productionOf(params: {
	lot: RebuiltLot
	runner: keyof typeof WALK_RUNNERS
}): string[] {
	return [PACKAGE_A, PACKAGE_B].map(function bytesOf(folder) {
		const file = join(params.lot.worktree, folder, WALK_RUNNERS[params.runner].code)
		try {
			return readFileSync(file, 'utf8')
		} catch {
			return 'absent'
		}
	})
}

/** The person-signed verbs a text prints, in its order, each in the form it prints it. */
export function printedVerbsOf(text: string): string[] {
	const printed = /lot (accept|voided) '<file>::<case>' <reason> --by <person> --lot <lot>/g
	return [...text.matchAll(printed)].map((match) => match[1])
}

/** One printed verb run from `folder` of the main checkout, its placeholders filled; its exit code. */
export async function runPrinted(params: {
	lot: RebuiltLot
	folder: string
	verb: string
	label: string
}): Promise<number> {
	const { lot, folder, verb, label } = params
	const result = await lotCommand({
		cwd: join(lot.start.repository, folder),
		argv: [verb, label, WALK_REASON, '--by', WALK_PERSON, '--lot', basename(lot.lotFolder)],
		now: WALK_AT,
	})
	return result.exitCode
}

/** The printed steps followed to their end: each verb's exit code, the red's case lines, the gate's tdd step. */
export async function walkRoute(params: {
	lot: RebuiltLot
	folder: string
	label: string
	verbs: readonly string[]
}) {
	const { lot, folder, label, verbs } = params
	const exits: Array<[string, number]> = []
	for (const verb of verbs) {
		const exit = await runPrinted({ lot, folder, verb, label })
		exits.push([verb, exit])
	}
	const cwd = join(lot.worktree, folder)
	const red = await tddIn({ cwd, argv: ['red'], now: WALK_RED_AT })
	const step = await stepOf(cwd)
	return {
		exits,
		red: caseLinesOf(red.output),
		gate: step.status,
		unnamed: step.unnamed,
		route: step.route,
	}
}

/** The case lines of a run, as `<status> <label>`. */
export function caseLinesOf(output: string): string[] {
	return output
		.split('\n')
		.filter((line) => /^(red|green|unchanged|kept|accepted|refused) {2,}/.test(line))
		.map((line) => line.split(/ {2,}/).slice(0, 2).join(' '))
}
