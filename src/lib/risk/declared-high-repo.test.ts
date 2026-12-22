/**
 * The repository's own `dialecte.risk.high` list holds the tdd engine as one folder (RCL-1 step 1): a lot touching any
 * file of it reads high at its start and from its diff, and the list holds no dead entry. The shapes of a glob list
 * are pinned over fixture lists, not this repository's.
 */
import { join } from 'node:path'

import { designNeedOf } from '../design/design-need.ts'
import { matchesGlob } from '../tdd/match-glob.ts'
import { readDeclaredHigh } from './declared-high.ts'
import { deriveRiskClass, deriveStartRiskClass } from './derive-risk-class.ts'

import { describe, expect, it } from 'vitest'

import type { RiskDerivation, RiskDiffFile } from './risk.types.ts'

const REPOSITORY_ROOT = join(import.meta.dirname, '..', '..', '..')
const TDD_GLOB = 'src/lib/tdd/**'

/** The repository's own declared list. */
function repositoryList(): string[] {
	return readDeclaredHigh({ root: REPOSITORY_ROOT })
}

/** A one-line change of `path`. */
function oneLineChange(path: string): RiskDiffFile {
	return { path, added: [], addedCount: 1, removedCount: 0 }
}

/** A derivation that is high through one declared match of `glob`. */
function declaredHighOf(params: { entry: string; glob: string }): RiskDerivation {
	return {
		class: 'high',
		reasons: [{ kind: 'declared', file: params.entry, detail: params.glob }],
	}
}

describe('the repository list holds the tdd engine folder', () => {
	it.each([
		'src/lib/tdd/green-books.ts',
		'src/lib/tdd/new-module.ts',
		'src/lib/tdd/green-books.test.ts',
	])('R-1/R-2: a scope entry %s -> class high, declared by the folder glob', (entry) => {
		expect(deriveStartRiskClass({ declaredHigh: repositoryList(), scope: [entry] })).toEqual(
			declaredHighOf({ entry, glob: TDD_GLOB }),
		)
	})

	it.each(['src/lib/tdd/case-hash.ts', 'src/lib/tdd/x.test.ts'])(
		'R-3: a diff holding only %s -> class high, declared by the folder glob',
		(path) => {
			expect(
				deriveRiskClass({
					declaredHigh: repositoryList(),
					files: [oneLineChange(path)],
					apiChange: 'unchanged',
				}),
			).toEqual(declaredHighOf({ entry: path, glob: TDD_GLOB }))
		},
	)

	it('R-4: the folder entry itself -> class high with reason declared, not broad-scope', () => {
		expect(
			deriveStartRiskClass({ declaredHigh: repositoryList(), scope: ['src/lib/tdd'] }),
		).toEqual(declaredHighOf({ entry: 'src/lib/tdd', glob: TDD_GLOB }))
	})

	it('R-4: the folder entry as a path of a lot -> the design need names the folder glob', () => {
		expect(
			designNeedOf({
				entryKind: undefined,
				declaredHigh: repositoryList(),
				paths: ['src/lib/tdd', 'src/lib/tdd/green-books.ts'],
			}),
		).toEqual({
			required: true,
			reasons: [{ kind: 'shared', glob: TDD_GLOB, path: 'src/lib/tdd' }],
		})
	})

	it('R-7: no entry of the list is held by another entry', () => {
		const list = repositoryList()
		const dead = list.filter(function isHeldByAnother(entry) {
			return list.some(function holds(other) {
				return other !== entry && matchesGlob({ path: entry, glob: other })
			})
		})
		expect(dead).toEqual([])
	})
})

describe('the shapes of a declared list, over a fixture list', () => {
	const FIXTURE = ['src/a/**', 'src/b/c.ts', 'src/d/*.ts']

	it.each([
		['src/a/x.ts', 'src/a/**'],
		['src/b/c.ts', 'src/b/c.ts'],
		['src/d/x.ts', 'src/d/*.ts'],
	])('R-5/R-8: a scope entry %s -> class high, declared by %s', (entry, glob) => {
		expect(deriveStartRiskClass({ declaredHigh: FIXTURE, scope: [entry] })).toEqual(
			declaredHighOf({ entry, glob }),
		)
	})

	it('R-5: a scope entry broader than every declared glob -> class high, one broad-scope reason per glob', () => {
		expect(deriveStartRiskClass({ declaredHigh: FIXTURE, scope: ['src'] })).toEqual({
			class: 'high',
			reasons: FIXTURE.map((glob) => ({
				kind: 'broad-scope',
				detail: `broad scope: may touch ${glob}`,
			})),
		})
	})

	it('R-6: a path of a folder sharing the prefix of a declared folder -> class medium', () => {
		expect(deriveStartRiskClass({ declaredHigh: FIXTURE, scope: ['src/a-extra/x.ts'] })).toEqual({
			class: 'medium',
			reasons: [],
		})
	})
})
