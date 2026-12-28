/** The choice of `api.json` files, from the pages alone. */
import { apiJsonFilesOf } from './api-json-files.ts'

import { describe, expect, it } from 'vitest'

const END = '<!-- /dialecte-skills:generated -->'

describe('apiJsonFilesOf', () => {
	it('pages with the api block, with another block and with none → the api.json beside the api pages only', () => {
		const pages = [
			{
				file: 'skills/demo/references/api.md',
				markdown: `<!-- dialecte-skills:generated api -->\nx\n${END}\n`,
			},
			{
				file: 'skills/hooks/SKILL.md',
				markdown: `<!-- dialecte-skills:generated hooks -->\nx\n${END}\n`,
			},
			{ file: 'skills/plain/SKILL.md', markdown: 'Plain.\n' },
		]

		expect(apiJsonFilesOf({ pages })).toEqual(['skills/demo/references/api.json'])
	})
})
