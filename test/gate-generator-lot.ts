/** A station lot whose package has a generator, and what a case does with it: the gates that run it. */
import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { shellQuote } from '../src/lib/shell-quote.ts'
import {
	BLOCK_HAND_LINE,
	GENERATED_BLOCK_FILE,
	GENERATED_WHOLE_FILE,
	GENERATOR_COMMIT_MESSAGE,
	GENERATOR_SCRIPT,
	GENERATOR_STEPS,
	UNHELD_TREE,
	blockTextOf,
	wholeTextOf,
} from './gate-generator-lot.constants.ts'
import { linkLot } from './lot-stores.ts'
import { runGateIn } from './scratch-checks.ts'
import { git, temporaryFolder, writeFiles } from './scratch-repository.ts'
import { setIdentityEffort, writeLotBrief } from './station-records-workspace.ts'
import { createStationTreeLot } from './station-tree-lot.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type {
	GeneratorInputs,
	GeneratorLot,
	GeneratorTreeSide,
} from './gate-generator-lot.types.ts'

/**
 * A station-tree lot whose committed package has `schema:check` and `schema:generate`, with a brief when `brief`
 * (`lot snapshot` asks for one). The generator writes what its inputs say; none is set yet.
 */
export function createGeneratorLot(params: { brief?: boolean } = {}): GeneratorLot {
	const lot = createStationTreeLot()
	linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	const inputs = temporaryFolder('dialecte-generator-inputs-')
	const script = join(temporaryFolder('dialecte-generator-script-'), 'generate.cjs')
	writeFileSync(script, GENERATOR_SCRIPT)
	writeFiles({
		root: lot.worktree,
		files: {
			'package.json': `${JSON.stringify({
				name: 'scratch',
				type: 'module',
				scripts: {
					'schema:check': 'true',
					'schema:generate': `node ${shellQuote(script)} ${shellQuote(inputs)}`,
				},
				dialecte: { gate: { fast: GENERATOR_STEPS, full: GENERATOR_STEPS } },
			})}\n`,
			[GENERATED_WHOLE_FILE]: wholeTextOf('one'),
			[GENERATED_BLOCK_FILE]: blockTextOf({ value: 'one', hand: BLOCK_HAND_LINE }),
		},
	})
	git({ root: lot.worktree, args: ['add', '-A'] })
	git({ root: lot.worktree, args: ['commit', '-q', '-m', GENERATOR_COMMIT_MESSAGE] })
	if (params.brief) {
		setIdentityEffort({ lot, level: 'medium' })
		writeLotBrief({ lot, stepCount: 1 })
	}
	return { ...lot, inputs }
}

/** Replaces the generator's inputs with `inputs`. */
export function setInputs(params: { lot: GeneratorLot; inputs: GeneratorInputs }): void {
	for (const name of ['x', 'block', 'new', 'fail'] as const) {
		const value = params.inputs[name]
		const file = join(params.lot.inputs, name)
		if (value === undefined) rmSync(file, { force: true })
		else writeFileSync(file, value === true ? '1' : value)
	}
}

/** `gate --fast` (or the mode `argv` names) in the lot's worktree. */
export function runLotGate(params: { lot: GeneratorLot; argv?: string[] }): Promise<CommandResult> {
	return runGateIn({ cwd: params.lot.worktree, argv: params.argv ?? [] })
}

/** A gate that must pass: throws with its output when it does not. */
export async function passingGate(params: { lot: GeneratorLot; argv?: string[] }): Promise<void> {
	const result = await runLotGate(params)
	if (result.exitCode !== 0) throw new Error(`the gate failed: ${result.output}`)
}

/** `npm run schema:generate` in the worktree, outside any gate. */
export function runGeneratorByHand(params: { lot: GeneratorLot }): void {
	const result = spawnSync('npm', ['run', 'schema:generate'], {
		cwd: params.lot.worktree,
		encoding: 'utf8',
	})
	if (result.status !== 0) throw new Error(`the generator failed: ${result.stderr}`)
}

/** Every `generated` tree of `side` in the lot's events replaced by a tree git does not hold. */
export function loseGeneratedTree(params: { lot: GeneratorLot; side: GeneratorTreeSide }): void {
	const lines = readFileSync(params.lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => {
			const event = JSON.parse(line) as { generated?: Record<GeneratorTreeSide, string> }
			if (event.generated === undefined) return line
			return JSON.stringify({
				...event,
				generated: { ...event.generated, [params.side]: UNHELD_TREE },
			})
		})
	writeFileSync(params.lot.eventsFile, `${lines.join('\n')}\n`)
}
