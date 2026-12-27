/** The words of the gate's step notes: a filled template against the whole sentence, written out here. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { NESTED_NPM_NOTE } from './gate-config.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the words of the nested npm note', () => {
	it.each<[string, { template: string; values: Record<string, string>; sentence: string }]>([
		[
			'NESTED_NPM_NOTE → the script named, run as written',
			{
				template: NESTED_NPM_NOTE,
				values: { script: 'check' },
				sentence: '(npm run check runs other npm scripts: run as written)',
			},
		],
	])('%s', (_name, { template, values, sentence }) => {
		expect(fillMessage({ template, values })).toBe(sentence)
	})
})
