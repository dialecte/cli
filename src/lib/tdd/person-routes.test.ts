/**
 * The person-signed route texts of the tdd and command constants are a reviewed set (design TDO-1 D3): a tripwire for
 * the next text that names `lot accept` or `lot gone` with a `--by <` signer, never a proof that its reader takes it.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
	PERSON_ROUTE_FOLDERS,
	PERSON_ROUTE_PATHS,
	PERSON_ROUTE_SIGNER,
	PERSON_ROUTE_VERBS,
} from '../../../test/tdo-route-guards.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..')

/** Whether a text names a person-signed route. */
function isPersonRoute(text: string): boolean {
	return (
		PERSON_ROUTE_VERBS.some((verb) => text.includes(verb)) && text.includes(PERSON_ROUTE_SIGNER)
	)
}

/** The paths (`<name>` or `<name>.<key>`, deeper keys joined the same way) of the person routes a value holds. */
function personRoutePathsOf(params: { path: string; value: unknown }): string[] {
	const { path, value } = params
	if (typeof value === 'string') return isPersonRoute(value) ? [path] : []
	if (typeof value !== 'object' || value === null) return []
	return Object.entries(value).flatMap(([key, inner]) =>
		personRoutePathsOf({ path: `${path}.${key}`, value: inner }),
	)
}

/** The constants modules of a folder, as absolute paths. */
function constantsModulesOf(folder: string): string[] {
	return readdirSync(join(PACKAGE_ROOT, folder))
		.filter((file) => file.endsWith('.constants.ts'))
		.map((file) => join(PACKAGE_ROOT, folder, file))
}

describe('the person-signed route texts', () => {
	it('of the tdd and command constants -> equal the reviewed paths', async () => {
		const modules = PERSON_ROUTE_FOLDERS.flatMap(constantsModulesOf)
		const exported = await Promise.all(
			modules.map((path): Promise<Record<string, unknown>> => import(pathToFileURL(path).href)),
		)

		const paths = exported
			.flatMap((module) => Object.entries(module))
			.flatMap(([name, value]) => personRoutePathsOf({ path: name, value }))

		expect([...new Set(paths)].sort()).toEqual(PERSON_ROUTE_PATHS)
	})
})
