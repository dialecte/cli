/**
 * The two question defs of `lot-status.schema.json` list the same properties: the status question without `asked` is
 * exactly the question record. A type row: vitest erases types, so the case passes at run time, and `npm run type-check`
 * proves it (a key added to one def alone fails the check).
 */
import { describe, expectTypeOf, it } from 'vitest'

import type {
	LotStatusQuestion,
	LotStatusQuestionRecord,
} from '../factory/json-schema/generated/lot-status.schema.generated.ts'

describe('the question defs of lot-status.schema.json', () => {
	it('the status question without asked -> exactly the question record', () => {
		expectTypeOf<Omit<LotStatusQuestion, 'asked'>>().toEqualTypeOf<LotStatusQuestionRecord>()
	})
})
