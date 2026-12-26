import {
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	LIMITS_LOT_WITH_INTERFACE_TEXT,
	NEVER_AND_EXTRA_TEST_TEXT,
	SECOND_LIMITS_BASE_TEXT,
	SECOND_LIMITS_FILE,
	SECOND_LIMITS_LOT_TEXT,
	SHAPE_AND_EXTRA_TEST_TEXT,
	TEST_FILE,
	TYPED_BASE_TEXT,
	TYPED_FILE,
	TYPED_LOT_TEXT,
} from '../../../test/additive-change-declined-route.constants.ts'
import { lackingReadNamesOf } from './additive-change.ts'

import { describe, expect, it } from 'vitest'

describe('targetsLackingReadNames: the declined route of an additive change', () => {
	const BASE: Record<string, string> = {
		[LIMITS_FILE]: LIMITS_BASE_TEXT,
		[SECOND_LIMITS_FILE]: SECOND_LIMITS_BASE_TEXT,
		[TYPED_FILE]: TYPED_BASE_TEXT,
	}

	function routeOf(params: { text: string; lot: Record<string, string> }): string[] {
		const lot = { ...BASE, ...params.lot }
		return [
			...lackingReadNamesOf({
				file: TEST_FILE,
				text: params.text,
				targets: [LIMITS_FILE, SECOND_LIMITS_FILE, TYPED_FILE],
				baseTextOf: (target) => BASE[target] ?? '',
				lotTextOf: (target) => lot[target] ?? '',
			}).keys(),
		]
	}
	const SECOND_LOT = {
		[SECOND_LIMITS_FILE]: SECOND_LIMITS_LOT_TEXT,
		[TYPED_FILE]: TYPED_LOT_TEXT,
	}

	it('DR1: a name neither side exports, the lot adding another one → the limits file stays off the route (the real lack beside it is named, a type-only read of a third file is not)', () => {
		expect(
			routeOf({
				text: NEVER_AND_EXTRA_TEST_TEXT,
				lot: { [LIMITS_FILE]: LIMITS_LOT_TEXT, ...SECOND_LOT },
			}),
		).toEqual([SECOND_LIMITS_FILE])
	})

	it('DR2: an interface imported without type, the lot adding it → the limits file stays off the route (the real lack beside it is named, a type-only read of a third file is not)', () => {
		expect(
			routeOf({
				text: SHAPE_AND_EXTRA_TEST_TEXT,
				lot: { [LIMITS_FILE]: LIMITS_LOT_WITH_INTERFACE_TEXT, ...SECOND_LOT },
			}),
		).toEqual([SECOND_LIMITS_FILE])
	})
})
