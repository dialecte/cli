/**
 * The gate's step source over a package.json that cannot be read: a refusal naming the file, with why as data, never
 * a throw and never the dialecte.json or the tools beside it.
 */
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { readStepSource } from './step-source.ts'

import { describe, expect, it } from 'vitest'

const ROWS = {
	'no JSON': { text: '{ not json\n', problem: { kind: 'unparsable' }, words: 'it is not JSON' },
	'a list': {
		text: '[]\n',
		problem: { kind: 'not-an-object' },
		words: 'it is no JSON object',
	},
	'a dialecte that is a number': {
		text: '{ "name": "demo", "dialecte": 3 }\n',
		problem: { kind: 'wrong-field', field: 'dialecte', shape: 'an object' },
		words: '"dialecte" must be an object',
	},
}

describe('readStepSource', () => {
	it.each(Object.entries(ROWS))(
		'a package.json holding %s, a dialecte.json beside it -> a refusal naming package.json',
		(_name, { text, problem, words }) => {
			const root = temporaryFolder('dialecte-step-source-')
			writeFiles({
				root,
				files: {
					'package.json': text,
					'dialecte.json':
						'{ "gate": { "fast": [{ "name": "own", "run": "true" }], "full": [{ "name": "own", "run": "true" }] } }\n',
				},
			})
			const path = join(root, 'package.json')
			const sentence = `${path} cannot be read: ${words}`

			expect(readStepSource(root)).toEqual({
				refusal: `${sentence}; fix it, then run the command again`,
				unread: { path, problem, text: sentence },
			})
		},
	)
})
