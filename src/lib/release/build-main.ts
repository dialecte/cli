/** `npm run build`: tsup into a folder of its own, swapped into `dist/` once it succeeds. */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

import { ownBin } from '../bin.ts'
import { firstLineOf } from '../error-reason.ts'
import { printLines } from '../print/print.ts'
import { TSUP_MISSING } from './build-swap.constants.ts'
import { buildAndSwap } from './build-swap.ts'

import type { RunBuild } from './build-swap.types.ts'

/** Runs the package's tsup with this node, its output passed through; `null` when a signal killed it. */
function runTsup(params: Parameters<RunBuild>[0]): ReturnType<RunBuild> {
	const tsup = ownBin({ pkg: 'tsup', binName: 'tsup' })
	if (tsup === undefined) return Promise.reject(new Error(TSUP_MISSING))
	const run = spawnSync(process.execPath, [tsup, ...params.args], {
		cwd: params.root,
		stdio: 'inherit',
	})
	return run.error ? Promise.reject(run.error) : Promise.resolve(run.status)
}

const root = resolve(import.meta.dirname, '..', '..', '..')
try {
	process.exitCode = await buildAndSwap({ root, args: process.argv.slice(2), runBuild: runTsup })
} catch (error) {
	printLines({ stream: 'stderr', lines: [firstLineOf(error)] })
	process.exitCode = 1
}
