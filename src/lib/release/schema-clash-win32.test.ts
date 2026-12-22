/**
 * The schema clash text on a win32 path module: the two paths a clash names are root-relative with `/`
 * separators on every platform, as the generated-module paths beside them are.
 */
import { SHIPPED_SCHEMA_CLASH } from './release.constants.ts'

import { describe, expect, it, vi } from 'vitest'

vi.mock('node:path', async function win32PathModule() {
	const path = await vi.importActual<typeof import('node:path')>('node:path')
	return { ...path.win32, default: path.win32 }
})

describe('schemaClashesOf over win32 paths', () => {
	it('two schemas with one basename under a win32 root → both paths root-relative with / separators', async () => {
		const { schemaClashesOf } = await import('./shipped-schemas.ts')
		const first = 'src/commands/alpha.schema.json'
		const second = 'src/other/alpha.schema.json'

		expect(
			schemaClashesOf({
				root: 'C:\\package',
				files: [
					'C:\\package\\src\\commands\\alpha.schema.json',
					'C:\\package\\src\\other\\alpha.schema.json',
				],
			}),
		).toEqual([
			{
				first,
				second,
				text: SHIPPED_SCHEMA_CLASH.replace('{first}', first).replace('{second}', second),
			},
		])
	})
})
