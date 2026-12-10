/** `testProjectsOf`: the project names a vitest test step's command selects, read through the shared command reader. */
import { testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** What `testProjectsOf` reads of a step running `run`; `counts: undefined` makes a step that counts no tests. */
async function projectsOfCommand(params: {
	run: string
	scripts?: Record<string, string>
	counts?: 'tests'
}): Promise<string[] | undefined> {
	return testProjectsOf({
		step: {
			name: 'tests',
			run: params.run,
			...('counts' in params ? { counts: params.counts } : { counts: 'tests' as const }),
		},
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('testProjectsOf: the projects a vitest command names', () => {
	it('a command naming two projects → the names, sorted and unique', async () => {
		await expect(
			projectsOfCommand({
				run: `${VITEST} run --project b --project a --project b`,
			}),
		).resolves.toEqual(['a', 'b'])
	})

	it('the project named with an equals sign or a space → read the same', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project=b --project a` }),
		).resolves.toEqual(['a', 'b'])
	})

	it('an npm script naming two projects → the names, sorted and unique', async () => {
		await expect(
			projectsOfCommand({
				run: 'npm run test',
				scripts: { test: `${VITEST} run --project b --project a` },
			}),
		).resolves.toEqual(['a', 'b'])
	})

	it('an npm script with arguments after -- naming a project → the project the arguments add is read', async () => {
		await expect(
			projectsOfCommand({
				run: 'npm run s -- --project b',
				scripts: { s: `${VITEST} run --project a` },
			}),
		).resolves.toEqual(['a', 'b'])
	})

	it('a command naming no project → no list', async () => {
		await expect(projectsOfCommand({ run: `${VITEST} run` })).resolves.toBeUndefined()
	})

	it('a command naming only negated projects → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project '!a' --project '!b'` }),
		).resolves.toBeUndefined()
	})

	it('an unreadable command (a shell expansion) → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project $(echo a)` }),
		).resolves.toBeUndefined()
	})

	it('an npm script the package lacks → no list', async () => {
		await expect(projectsOfCommand({ run: 'npm run missing' })).resolves.toBeUndefined()
	})

	it('a step that is no vitest run → no list', async () => {
		await expect(projectsOfCommand({ run: 'node --test --project a' })).resolves.toBeUndefined()
	})

	it('a step that counts no tests → no list', async () => {
		await expect(
			projectsOfCommand({
				run: `${VITEST} run --project a`,
				counts: undefined,
			}),
		).resolves.toBeUndefined()
	})

	it('a file filter → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a src/a.test.ts` }),
		).resolves.toBeUndefined()
	})

	it('a file named after -- through npm run → no list', async () => {
		await expect(
			projectsOfCommand({
				run: 'npm run s -- src/a.test.ts',
				scripts: { s: `${VITEST} run --project a` },
			}),
		).resolves.toBeUndefined()
	})

	it('the word related before the project → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} related --project a` }),
		).resolves.toBeUndefined()
	})

	it('the word --related with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --related=src/a.ts` }),
		).resolves.toBeUndefined()
	})

	it('the word --changed → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --changed` }),
		).resolves.toBeUndefined()
	})

	it('the word -t → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a -t one` }),
		).resolves.toBeUndefined()
	})

	it('the word --testNamePattern → no list', async () => {
		await expect(
			projectsOfCommand({
				run: `${VITEST} run --project a --testNamePattern one`,
			}),
		).resolves.toBeUndefined()
	})

	it('the word --shard → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --shard 1/2` }),
		).resolves.toBeUndefined()
	})

	it('the word --exclude → no list', async () => {
		await expect(
			projectsOfCommand({
				run: `${VITEST} run --project a --exclude src/a.test.ts`,
			}),
		).resolves.toBeUndefined()
	})

	it('the word --shard with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --shard=1/2` }),
		).resolves.toBeUndefined()
	})

	it('the word --testNamePattern with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --testNamePattern=one` }),
		).resolves.toBeUndefined()
	})

	it('the word --exclude with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --exclude=src/a.test.ts` }),
		).resolves.toBeUndefined()
	})

	it('a narrowing word only in the npm script it runs → no list', async () => {
		await expect(
			projectsOfCommand({
				run: 'npm run s',
				scripts: { s: `${VITEST} run --project a --shard 1/2` },
			}),
		).resolves.toBeUndefined()
	})

	it('two vitest commands joined by a semicolon → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a ; ${VITEST} run --project b` }),
		).resolves.toBeUndefined()
	})

	it('two vitest commands joined by || → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a || ${VITEST} run --project b` }),
		).resolves.toBeUndefined()
	})

	it('two vitest commands joined by a single & → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a & ${VITEST} run --project b` }),
		).resolves.toBeUndefined()
	})

	it('a chain operator only in the npm script it runs → no list', async () => {
		await expect(
			projectsOfCommand({
				run: 'npm run s',
				scripts: { s: `${VITEST} run --project a ; ${VITEST} run --project b` },
			}),
		).resolves.toBeUndefined()
	})

	it('the word -t with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a -t=foo` }),
		).resolves.toBeUndefined()
	})

	it('the word --test-name-pattern with an equals sign → no list', async () => {
		await expect(
			projectsOfCommand({ run: `${VITEST} run --project a --test-name-pattern=foo` }),
		).resolves.toBeUndefined()
	})
})
