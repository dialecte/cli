/** `movedDeclarationLines`: the line printed for each lot file a move archived, failed to archive, or left as it is. */
import { FOLDER, LINE_ROWS } from './moved-declaration-lines.constants.ts'
import { movedDeclarationLines } from './moved-declaration-lines.ts'

import { describe, expect, it } from 'vitest'

describe('movedDeclarationLines', () => {
	it.each(LINE_ROWS)('$name -> $lines', ({ moved, lines }) => {
		expect(movedDeclarationLines({ moved, folder: FOLDER })).toEqual(lines)
	})
})
