/** The policy settings type restates nothing: its keys are the registry's policy keys (checked by tsc). */
import { CONFIG_KEYS } from './config-keys.constants.ts'

import { describe, expect, it } from 'vitest'

import type { PolicySettings } from './config.types.ts'

/** `true` when `Left` and `Right` are the same type. */
type Equal<Left, Right> =
	(<Probe>() => Probe extends Left ? 1 : 2) extends <Probe>() => Probe extends Right ? 1 : 2
		? true
		: false

/** The keys the registry declares for the policy class. */
type PolicyKeys = Extract<(typeof CONFIG_KEYS)[number], { layer: 'policy' }>['key']

/** Compiles only when `Check` is `true`; a no-op at run time. */
function assertTrue<Check extends true>(): Check | undefined {
	return undefined
}

describe('the policy settings type', () => {
	it('the keys of PolicySettings are the registry keys of the policy class', () => {
		assertTrue<Equal<keyof PolicySettings, PolicyKeys>>()

		expect(CONFIG_KEYS.filter((spec) => spec.layer === 'policy').map((spec) => spec.key)).toEqual([
			'hotFileOwners',
		])
	})
})
