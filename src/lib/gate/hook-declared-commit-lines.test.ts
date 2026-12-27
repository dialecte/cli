/** The words of the commit hook's `unplaced` refusals: a filled template against the whole sentence, written out here. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { COMMIT_SET_TEXTS } from './hook-declared-commit.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the words of a path in no entry of the commit list', () => {
	it.each<[string, { template: string; values: Record<string, string>; sentence: string }]>([
		[
			'unplaced → one path, move it, the brief command of the lot',
			{
				template: COMMIT_SET_TEXTS.unplaced,
				values: { paths: 'src/loose/a.ts', lot: '0001-repo-x' },
				sentence:
					'src/loose/a.ts in no entry of the commit list: move it into an open entry, or append one, or remove it if it is not meant to be committed: lot brief 0001-repo-x --from <file> --by <person or orchestrator> --reason <why>',
			},
		],
		[
			'unplacedEach → several paths, move each, the brief command of the lot',
			{
				template: COMMIT_SET_TEXTS.unplacedEach,
				values: { paths: 'src/loose/a.ts, src/loose/z.ts', lot: '0001-repo-x' },
				sentence:
					'src/loose/a.ts, src/loose/z.ts in no entry of the commit list: move each into an open entry, or append one, or remove each if it is not meant to be committed: lot brief 0001-repo-x --from <file> --by <person or orchestrator> --reason <why>',
			},
		],
	])('%s', (_name, { template, values, sentence }) => {
		expect(fillMessage({ template, values })).toBe(sentence)
	})
})
