/** What the gate config check refuses a package with, for the tests of the refusals that carry it. */
import { validateGateConfig } from '../src/lib/gate/gate-config.ts'
import { thrownBy } from './thrown-by.ts'

import type { PackageJson } from '../src/lib/package-json.types.ts'

/** What `validateGateConfig` refuses `packageJson` with: the finding a config refusal carries. */
export function findingOf(packageJson: PackageJson): string {
	return thrownBy(() => validateGateConfig(packageJson))?.message ?? 'the config validates'
}
