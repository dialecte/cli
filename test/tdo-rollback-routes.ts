/**
 * The packages and reads of the rollback route rows (design TDO-1 D1b, D2): the TDO case proven, then refused at a
 * guard or a whole-state return, or kept beside a red sibling.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { ROLLBACK_ROUTE_NO_LOT } from '../src/lib/tdd/tdd.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'
import {
	TDO_ADD_STUB,
	TDO_ADD_TEST_GROWN,
	TDO_CASE,
	TDO_EXTRA_PRODUCTION,
	TDO_MORE_CASE,
	TDO_MORE_TEST,
} from './tdo-guard-production.constants.ts'
import { proveTdo, tdd } from './tdo-guard-production.ts'
import { TDO_ADD_TEST_WITH_SIBLING } from './tdo-rollback-routes.constants.ts'

/** The route line a refusal prints, `{lot}` filled with the lot's name (`<lot>` when the run knows none). */
export function routeLineOf(params: { template: string; lot?: string }): string {
	return fillMessage({
		template: params.template,
		values: { lot: params.lot ?? ROLLBACK_ROUTE_NO_LOT },
	})
}

/** A pattern matching the route's line whatever lot it names. */
export function routePatternOf(template: string): RegExp {
	const escaped = template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{lot\}/g, '\\S+')
	return new RegExp(`^${escaped}$`, 'm')
}

/** The TDO case proven, an unrelated production file and its table grown: the red of it is a guard refusal. */
export async function guardRefusedPackage(): Promise<{
	root: string
	red: { exitCode: number; output: string }
}> {
	const root = createVitestPackage({})
	await proveTdo(root)
	writeFiles({
		root,
		files: { [TDO_CASE.file]: TDO_ADD_TEST_GROWN, 'src/extra.ts': TDO_EXTRA_PRODUCTION },
	})
	return { root, red: await tdd({ cwd: root, argv: ['red'] }) }
}

/** The TDO case proven, its stub back and a new failing test file: the red of it is a whole-state refusal. */
export async function wholeStateRefusedPackage(): Promise<{
	root: string
	red: { exitCode: number; output: string }
}> {
	const root = createVitestPackage({})
	await proveTdo(root)
	writeFiles({
		root,
		files: { 'src/add.ts': TDO_ADD_STUB, [TDO_MORE_CASE.file]: TDO_MORE_TEST },
	})
	return { root, red: await tdd({ cwd: root, argv: ['red'] }) }
}

/** The TDO case proven (red, green), then its file with a red sibling run: the case is kept, flagged. */
export async function keptBesideRedSibling(root: string): Promise<void> {
	await proveTdo(root)
	writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_WITH_SIBLING)
	await tdd({ cwd: root, argv: ['red'] })
}
