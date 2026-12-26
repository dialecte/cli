import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readListedPatterns } from './committed-text.ts'

import { describe, expect, it } from 'vitest'

describe('readListedPatterns on a refused allowReferences entry', () => {
	it.each<{ label: string; allowReferences: string[]; message: string }>([
		{
			label: 'one entry that can never be allowed',
			allowReferences: ['FAKE-VALUE'],
			message:
				'dialecte.allowReferences, entry #0 can never be allowed (only a tag can); allowable: plan tag, acceptance criterion, ticket number',
		},
		{
			label: 'two refused entries around an allowable one',
			allowReferences: ['FAKE-ONE', 'ticket number', 'FAKE-TWO'],
			message:
				'dialecte.allowReferences, entry #0, entry #2 can never be allowed (only a tag can); allowable: plan tag, acceptance criterion, ticket number',
		},
	])('$label → throws, naming each by position', ({ allowReferences, message }) => {
		const root = temporaryFolder('dialecte-references-')
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({ name: 'app', dialecte: { profile: 'contributor', allowReferences } }),
		)

		expect(() => readListedPatterns(root)).toThrow(new Error(message))
	})
})
