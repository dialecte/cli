import { PLAN_HEADING } from './brief-workspace.constants.ts'

import type { WiringStep } from './wiring-fixtures.types.ts'

/** The heading line, the header and the separator row of the table, as the design fixes them. */
export const WIRING_HEADING = '## Wiring sites'
export const WIRING_HEADER = '| Site | File | Step | Bound | Old export | Note |'
export const WIRING_SEPARATOR = '|---|---|---|---|---|---|'

/** The site every valid row names: declared in the scratch repository at the base, inside the valid brief's scope. */
export const WIRING_SITE = 'subscribe'
export const WIRING_FILE = 'src/dataflow/subscribe.ts'

/** The second step's heading in the plan (the first is `PLAN_HEADING`). */
export const WIRING_SECOND_HEADING = '## 4. Unsubscribe'

/** The valid brief's step 1: its first behaviour holds `subscribe` in backticks alone, so a row binds. */
export const WIRING_STEP_ONE: WiringStep = {
	title: 'subscribe one data set',
	spec: PLAN_HEADING,
	behaviours: [
		`a data set with no subscriber -> \`${WIRING_SITE}\` adds one ExtRef per attribute`,
		'an existing ExtRef -> left as it is',
	],
}

/** A second step, binding `subscribe` again (two rows of one site, one per step). */
export const WIRING_STEP_TWO: WiringStep = {
	title: 'subscribe a second time',
	spec: WIRING_SECOND_HEADING,
	behaviours: [`a second call -> \`${WIRING_SITE}\` leaves the ExtRefs as they are`],
}
