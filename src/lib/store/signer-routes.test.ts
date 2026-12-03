/**
 * The two place predicates the verb guard and the signer rules read (design B1.3): `isLotWorkplace`, the lot's
 * worktree-bound workplace, and `mainCheckoutPlaceOf`, the main checkout of the lot's repository (or of the cwd's own
 * repository when no lot is named), judged by git and the lot store alone.
 */
import { realpathSync } from 'node:fs'

import { addLandingLot, addRoundOf, landingLotOf } from '../../../test/landing-lot.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { addVerifyThrowaway, rehearsalCloneOf } from '../../../test/scope-guard-lot.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { isLotWorkplace, mainCheckoutPlaceOf, personSignerRefusal } from './signer-rules.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Where a case runs from, around the lot. */
type Place = 'worktree' | 'round' | 'verify' | 'other-worktree' | 'main' | 'clone' | 'outside'

/** The real path of `place` for the lot. */
function placeOf(params: { lot: LandingLot; place: Place }): string {
	const { lot, place } = params
	if (place === 'worktree') return lot.worktree
	if (place === 'round') return addRoundOf({ lot, round: 1 })
	if (place === 'verify') return addVerifyThrowaway(lot)
	if (place === 'other-worktree')
		return addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y' }).worktree
	if (place === 'main') return realpathSync(lot.repository.root)
	if (place === 'clone') return rehearsalCloneOf({ root: lot.worktree, branch: lot.branch })
	return realpathSync(temporaryFolder('dialecte-place-outside-'))
}

describe('isLotWorkplace', { timeout: STORE_CASE_TIMEOUT }, () => {
	const ROWS: { place: Place; workplace: boolean }[] = [
		{ place: 'worktree', workplace: true },
		{ place: 'round', workplace: true },
		{ place: 'verify', workplace: true },
		{ place: 'main', workplace: false },
		{ place: 'other-worktree', workplace: false },
		{ place: 'clone', workplace: false },
		{ place: 'outside', workplace: false },
	]

	for (const { place, workplace } of ROWS)
		it(`from the ${place} -> ${workplace ? "the lot's workplace" : 'not its workplace'}`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place })

			expect(isLotWorkplace({ cwd, lotFolder: lot.lotFolder })).toBe(workplace)
		})

	it("the identity names the repository as the lot's worktree, run from that repository -> the workplace", () => {
		const lot = createStationLot({ repositoryIsWorktree: true })

		expect(isLotWorkplace({ cwd: lot.cwd, lotFolder: lot.lotFolder })).toBe(true)
	})

	it('a simulated lot, run from its repository -> no workplace', () => {
		const lot = createStationLot({ simulated: true })

		expect(isLotWorkplace({ cwd: lot.cwd, lotFolder: lot.lotFolder })).toBe(false)
	})
})

describe('mainCheckoutPlaceOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	const ROWS: { place: Place; here: boolean }[] = [
		{ place: 'main', here: true },
		{ place: 'worktree', here: false },
		{ place: 'round', here: false },
		{ place: 'verify', here: false },
		{ place: 'other-worktree', here: false },
		{ place: 'clone', here: false },
		{ place: 'outside', here: false },
	]

	for (const { place, here } of ROWS)
		it(`naming the lot, from the ${place} -> the lot's main checkout, ${here ? 'here' : 'not here'}`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place })

			expect(mainCheckoutPlaceOf({ cwd, lotFolder: lot.lotFolder })).toEqual({
				main: realpathSync(lot.repository.root),
				here,
			})
		})

	const OWN_REPOSITORY_ROWS: { place: Place; here: boolean }[] = [
		{ place: 'main', here: true },
		{ place: 'worktree', here: false },
		{ place: 'round', here: false },
	]

	for (const { place, here } of OWN_REPOSITORY_ROWS)
		it(`naming no lot, from the ${place} -> the cwd's own repository's main checkout, ${here ? 'here' : 'not here'}`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place })

			expect(mainCheckoutPlaceOf({ cwd })).toEqual({
				main: realpathSync(lot.repository.root),
				here,
			})
		})

	it('naming no lot, outside any git repository -> none', () => {
		const cwd = placeOf({ lot: landingLotOf(), place: 'outside' })

		expect(mainCheckoutPlaceOf({ cwd })).toBeUndefined()
	})

	it('the identity names the repository as the lot worktree, run from that repository -> it is the main checkout, here', () => {
		const lot = createStationLot({ repositoryIsWorktree: true })

		expect(mainCheckoutPlaceOf({ cwd: lot.cwd, lotFolder: lot.lotFolder })).toEqual({
			main: realpathSync(lot.cwd),
			here: true,
		})
	})
})

describe(
	'personSignerRefusal: the signer first, then the place',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/** The line of a signer that is no person, whatever the place: it names the main checkout the person signs from. */
		function signerLine(params: { verb: string; who: string; main: string }): string {
			return `lot ${params.verb} --by ${params.who}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${params.main}`
		}

		const SIGNERS = ['orchestrator', 'Orchestrator', 'lot-session', 'test-writer', 'reviewer']
		const PLACES: Place[] = [
			'worktree',
			'round',
			'verify',
			'other-worktree',
			'clone',
			'outside',
			'main',
		]

		for (const who of SIGNERS)
			for (const place of PLACES)
				it(`--by ${who} from the ${place} -> the signer line naming the main checkout, never the place line`, () => {
					const lot = landingLotOf()
					const cwd = placeOf({ lot, place })

					expect(
						personSignerRefusal({ by: who, cwd, verb: 'accept', lotFolder: lot.lotFolder }),
					).toBe(signerLine({ verb: 'accept', who, main: realpathSync(lot.repository.root) }))
				})

		it('--by person-a from the lot worktree -> the place line, as before', () => {
			const lot = landingLotOf()
			const main = realpathSync(lot.repository.root)

			expect(
				personSignerRefusal({
					by: 'person-a',
					cwd: lot.worktree,
					verb: 'accept',
					lotFolder: lot.lotFolder,
				}),
			).toBe(
				`lot accept --by is a person's signature: run it from the main checkout ${main} of the lot's repository`,
			)
		})

		it('--by person-a from a clone and from a folder outside git -> the place line, as before', () => {
			const lot = landingLotOf()
			const main = realpathSync(lot.repository.root)
			const place = `lot accept --by is a person's signature: run it from the main checkout ${main} of the lot's repository`

			expect([
				personSignerRefusal({
					by: 'person-a',
					cwd: placeOf({ lot, place: 'clone' }),
					verb: 'accept',
					lotFolder: lot.lotFolder,
				}),
				personSignerRefusal({
					by: 'person-a',
					cwd: placeOf({ lot, place: 'outside' }),
					verb: 'accept',
					lotFolder: lot.lotFolder,
				}),
			]).toEqual([place, place])
		})

		it('--by person-a from the main checkout -> no refusal', () => {
			const lot = landingLotOf()

			expect(
				personSignerRefusal({
					by: 'person-a',
					cwd: placeOf({ lot, place: 'main' }),
					verb: 'accept',
					lotFolder: lot.lotFolder,
				}),
			).toBeUndefined()
		})
	},
)
