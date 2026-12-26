/**
 * tsup builds the configs of `tsup.config.ts` at once: a config that empties the output folder when its own build
 * starts can delete what another one already wrote (the tdd reporter, under load). The config empties the folder
 * once, before any build, and no build config cleans. Each config also stamps into the build what its sources are.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import config from '../tsup.config.ts'
import { temporaryFolder } from './scratch-repository.ts'

import { describe, expect, it, vi } from 'vitest'

import type { Options } from 'tsup'

const PACKAGE_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))

// clean facts naming the folder asked about, so the stamp tells which package it was read from
vi.mock('../src/lib/judge/source-facts.ts', function mockedSourceFacts() {
	return {
		sourceFactsOf: function factsNamingFolder(params: { root: string }) {
			return { commit: `facts of ${resolve(params.root)}`, dirty: false }
		},
	}
})

/** What a config stamps into its build; undefined when it stamps nothing. */
function stampOf(entry: Options): unknown {
	const stamp = entry.define?.DIALECTE_BUILD
	return stamp === undefined ? undefined : JSON.parse(stamp)
}

describe('tsup.config.ts', () => {
	it('the folder it builds into → emptied once, before any build; no build config cleans', async () => {
		const outDir = temporaryFolder('dialecte-tsup-out-')
		writeFileSync(join(outDir, 'stale.js'), '')

		const configs: Options[] = [
			typeof config === 'function' ? await config({ outDir }) : config,
		].flat()

		expect(existsSync(join(outDir, 'stale.js'))).toBe(false)
		expect(configs.map((entry) => entry.clean ?? false)).toEqual([false, false, false])
	})
})

describe('tsup.config.ts: the stamp', () => {
	const ROWS = [
		{
			name: 'S1 a build -> each config defines the facts of the package',
			watch: false,
			dirty: false,
		},
		{ name: 'S2 a watch build -> each config defines them dirty', watch: true, dirty: true },
	]

	it.each(ROWS)('$name', async ({ watch, dirty }) => {
		const outDir = temporaryFolder('dialecte-tsup-out-')

		const configs: Options[] = [
			typeof config === 'function' ? await config({ outDir, watch }) : config,
		].flat()

		const stamp = { commit: `facts of ${PACKAGE_ROOT}`, dirty }
		expect(configs.map(stampOf)).toEqual([stamp, stamp, stamp])
	})
})
