/** The judge of the receipts this process writes: the build it runs, or the sources it runs from. */
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { packageRootOf } from '../package-root.ts'
import { RECORD_VERSION } from './judge.constants.ts'
import { sourceFactsOf } from './source-facts.ts'

import type { Judge, SourceFacts } from './judge.types.ts'

/** The facts of a source run's checkout, read once. */
let sourceRunFacts: SourceFacts | undefined

/**
 * The running cli's judge. A source run reads its checkout's facts at the first call, which is the door of a guarded
 * command, so a long run keeps naming the commit it started on.
 *
 * @intent name the build that judges what this process writes
 * @internal
 */
export function runningJudge(): Judge {
	if (typeof DIALECTE_BUILD !== 'undefined')
		return { version: RECORD_VERSION, ...DIALECTE_BUILD, from: 'build' }
	sourceRunFacts ??= sourceFactsOf({ root: ownPackageRoot() })
	return { version: RECORD_VERSION, ...sourceRunFacts, from: 'source' }
}

/** The package folder these sources are in. */
function ownPackageRoot(): string {
	const folder = dirname(fileURLToPath(import.meta.url))
	return packageRootOf(folder) ?? folder
}
