/** The places a lot verb is run from and the lines the place guard answers, for the signer cells of the guard's tests. */
import { realpathSync } from 'node:fs'

import { addLandingLot, addRoundOf } from './landing-lot.ts'
import { temporaryFolder } from './scratch-repository.ts'

import type { LandingLot } from './landing-lot.types.ts'
import type { Refusal, Where } from './signer-place-lines.types.ts'

export function fromMain(lot: LandingLot): string {
	return realpathSync(lot.repository.root)
}

export function fromWorktree(lot: LandingLot): string {
	return lot.worktree
}

export function fromThrowaway(lot: LandingLot): string {
	return addRoundOf({ lot, round: 1 })
}

export function fromOtherLot(lot: LandingLot): string {
	return addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y' }).worktree
}

export function fromOutside(): string {
	return realpathSync(temporaryFolder('dialecte-signer-outside-'))
}

export function passes(): undefined {
	return undefined
}

export function refused(line: string): Refusal {
	return { exitCode: 2, output: line }
}

/** The refusal of a lot session, a station or an agent label, its line to run from the main checkout. */
export function session(params: { verb: string; by: string; line: (name: string) => string }) {
	return function expected({ main, name }: Where): Refusal {
		return refused(
			`lot ${params.verb}: refused: --by ${params.by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot ${params.line(name)}`,
		)
	}
}

/** The guard's line for a verb that runs from the main checkout, the words as typed. */
export function mainLine(params: { verb: string; words: (name: string) => string }) {
	return function expected({ main, name }: Where): Refusal {
		return refused(
			`lot ${params.verb} runs from the main checkout of lot ${name}'s repository: cd ${main} && npx --no-install dialecte lot ${params.words(name)}`,
		)
	}
}

/** The guard's line for a verb that writes into the lot's worktree. */
export function workplaceLine(params: { verb: string; words: (name: string) => string }) {
	return function expected({ worktree, name }: Where): Refusal {
		return refused(
			`lot ${params.verb} writes into lot ${name}: run it in its worktree: cd ${worktree} && npx --no-install dialecte lot ${params.words(name)}`,
		)
	}
}
