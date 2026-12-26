/** `handover run` on a package.json that cannot be read: refused before anything is staged, never read as unscoped. */
import { READ_LOT, SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { editReadLot, readFolder, writeHandoverFolder } from '../../../test/scratch-checks.ts'
import { createScratchRepository, writeFiles } from '../../../test/scratch-repository.ts'
import { resolveHandoverGateScope } from './handover-gate-scope.ts'

import { describe, expect, it } from 'vitest'

describe('resolveHandoverGateScope', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each([
		['no JSON', '{ not json\n', 'it is not JSON'],
		['a list', '[]\n', 'it is no JSON object'],
		[
			'a dialecte that is a number',
			'{ "name": "demo", "dialecte": 3 }\n',
			'"dialecte" must be an object',
		],
	])('a package.json holding %s -> refused, nothing staged', (_name, text, words) => {
		const root = createScratchRepository({
			'package.json':
				'{ "name": "demo", "scripts": {}, "dialecte": { "gate": { "fast": [{ "name": "check", "run": "true" }], "full": [{ "name": "check", "run": "true" }] } } }\n',
			'.gitignore': 'node_modules\n',
			'src/read.ts': 'export function read() {}\n',
			'CHANGELOG.md': '# Changelog\n',
		})
		editReadLot(root)
		const { out } = writeHandoverFolder({ root, lots: [READ_LOT] })
		writeFiles({ root, files: { 'package.json': text } })

		expect(resolveHandoverGateScope({ handover: readFolder(out) })).toEqual({
			refusal: `handover run: ${root}/package.json cannot be read: ${words}; nothing staged, nothing committed: fix package.json, then run it again`,
		})
	})

	it.each([
		['no JSON', '{ not json\n', 'dialecte.json: not valid JSON'],
		['another schema', '{ "schema": 2 }\n', 'dialecte.json: "schema" is 1'],
	])(
		'no package.json, a dialecte.json holding %s -> refused by its own text, nothing staged',
		(_name, text, words) => {
			const root = createScratchRepository({
				'dialecte.json':
					'{ "gate": { "fast": [{ "name": "check", "run": "true" }], "full": [{ "name": "check", "run": "true" }] } }\n',
				'src/read.ts': 'export function read() {}\n',
				'CHANGELOG.md': '# Changelog\n',
			})
			editReadLot(root)
			const { out } = writeHandoverFolder({ root, lots: [READ_LOT] })
			writeFiles({ root, files: { 'dialecte.json': text } })

			const scope = resolveHandoverGateScope({ handover: readFolder(out) })

			const refusal = 'refusal' in scope ? scope.refusal : ''
			expect({
				problem: refusal.startsWith(`handover run: ${words}`),
				route: refusal.endsWith(
					'; nothing staged, nothing committed: fix dialecte.json, then run it again',
				),
			}).toEqual({ problem: true, route: true })
		},
	)

	// guard: green at the base too
	it('no package.json, no dialecte.json, no tool -> not refused, no scoped step, as before', () => {
		const root = createScratchRepository({
			'src/read.ts': 'export function read() {}\n',
			'CHANGELOG.md': '# Changelog\n',
		})
		editReadLot(root)
		const { out } = writeHandoverFolder({ root, lots: [READ_LOT] })

		expect(resolveHandoverGateScope({ handover: readFolder(out) })).toMatchObject({ scoped: false })
	})
})
