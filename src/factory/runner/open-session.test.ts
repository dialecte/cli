/**
 * Session open over ACP (design SO4-A section 3, cases B-5 to B-9 and B-12): model, effort and mode re-sent and read
 * back before any prompt on a new, resumed or loaded session, the servers and options on every request; a model or
 * effort not offered, a setting not applied and a failed sandboxed new session refused once, the session closed, no
 * retry; a model without an effort option and none asked -> effort skipped.
 */
import {
	LIFECYCLE_SCRIPT,
	LIFECYCLE_SCRIPT_WITHOUT_CLOSE,
	configRequestsOf,
	lifecycleKitOf,
	lockFilesOf,
	openOf,
	requestsOf,
} from './__tests__/lifecycle-kit.ts'
import { refusalOf } from './refusal.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeAcpScript, FakeSessionScript } from './__tests__/fake-acp-script.types.ts'
import type { OpenSession, RunnerRefusal, RunnerSession } from './runner.types.ts'
import type { McpServerSpec } from './session-options.types.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

const SERVER_A: McpServerSpec = {
	name: 'server-a',
	command: 'server-a-bin',
	args: ['--x'],
	env: { K: 'v' },
}

const ACP_SERVER_A = {
	name: 'server-a',
	command: 'server-a-bin',
	args: ['--x'],
	env: [{ name: 'K', value: 'v' }],
}

/** The whole script with some session fields replaced. */
function scriptWith(session: Partial<FakeSessionScript>): FakeAcpScript {
	return { ...LIFECYCLE_SCRIPT, session: { ...LIFECYCLE_SCRIPT.session, ...session } }
}

/** The whole agent without the resume capability. */
function withoutResume(): FakeAcpScript {
	return {
		...LIFECYCLE_SCRIPT,
		initialize: {
			...LIFECYCLE_SCRIPT.initialize,
			agentCapabilities: {
				loadSession: true,
				mcpCapabilities: { http: true, sse: false },
				sessionCapabilities: { close: {}, list: {} },
			},
		},
	}
}

const REQUEST_METHOD = {
	new: 'session/new',
	resume: 'session/resume',
	load: 'session/load',
} as const

describe('openSession: model, effort and mode re-sent and read back before any prompt', () => {
	it.each<{
		name: string
		how: 'new' | 'resume' | 'load'
		effort?: string
		efforts: readonly string[]
	}>([
		{ name: 'new, no effort resolved', how: 'new', efforts: ['default'] },
		{ name: 'resume, effort high', how: 'resume', effort: 'high', efforts: ['high'] },
		{ name: 'load, no effort resolved', how: 'load', efforts: ['default'] },
	])(
		'$name -> the session request, then model, effort, mode in that order, read back as applied',
		async ({ how, effort, efforts }) => {
			const fake = kit.fakeOf()
			const connection = await kit.start({ fake })
			const opened = connection.openSession(openOf({ how, effort }))

			await expect(opened).resolves.toMatchObject({ sessionId: 'session-a', how })
			const session = (await opened) as RunnerSession
			expect(fake.received().map((message) => message.method)).toEqual([
				'initialize',
				REQUEST_METHOD[how],
				'session/set_config_option',
				'session/set_config_option',
				'session/set_config_option',
			])
			expect(configRequestsOf(fake)).toEqual([
				{ configId: 'model', value: 'model-b' },
				{ configId: 'effort', value: efforts[0] },
				{ configId: 'mode', value: 'default' },
			])
			expect(session.observation()).toMatchObject({
				setModel: 'model-b',
				setEffort: efforts[0],
				mode: 'default',
				how,
			})
		},
	)

	it.each<{ how: 'new' | 'resume' | 'load'; named: Record<string, string> }>([
		{ how: 'new', named: {} },
		{ how: 'resume', named: { sessionId: 'session-a' } },
		{ how: 'load', named: { sessionId: 'session-a' } },
	])(
		'$how -> the request carries the config servers, the working folder, no settings sources and no bypass',
		async ({ how, named }) => {
			const fake = kit.fakeOf()
			const connection = await kit.start({ fake })
			const opened = connection.openSession(openOf({ how, config: { mcpServers: [SERVER_A] } }))

			await expect(opened).resolves.toHaveProperty('sessionId')
			const [request] = requestsOf({ fake, method: REQUEST_METHOD[how] })
			expect(request?.params).toMatchObject({
				cwd: fake.folder,
				mcpServers: [ACP_SERVER_A],
				_meta: {
					claudeCode: {
						options: { settingSources: [], allowDangerouslySkipPermissions: false },
					},
				},
			})
			expect(request?.params).toMatchObject(named)
			for (const set of requestsOf({ fake, method: 'session/set_config_option' }))
				expect(set.params).toMatchObject({ sessionId: 'session-a' })
		},
	)

	it('a resume where the agent resets the model -> model, effort and mode sent again and read back', async () => {
		const fake = kit.fakeOf({ script: scriptWith({ resetModelOnResume: true }) })
		const connection = await kit.start({ fake })
		const first = connection.openSession(openOf())
		await expect(first).resolves.toHaveProperty('sessionId')

		const resumed = connection.openSession(openOf({ how: 'resume', sessionId: 'session-r' }))

		await expect(resumed).resolves.toMatchObject({ sessionId: 'session-r', how: 'resume' })
		expect(configRequestsOf(fake).slice(3)).toEqual([
			{ configId: 'model', value: 'model-b' },
			{ configId: 'effort', value: 'default' },
			{ configId: 'mode', value: 'default' },
		])
		const session = (await resumed) as RunnerSession
		expect(session.observation()).toMatchObject({ setModel: 'model-b', mode: 'default' })
		expect(requestsOf({ fake, method: 'session/prompt' })).toEqual([])
	})
})

describe('openSession: a setting not applied, a model or effort not offered', () => {
	it.each<{
		name: string
		script: FakeAcpScript
		effort?: string
		sent: readonly string[]
	}>([
		{
			name: 'the agent ignores the model set',
			script: scriptWith({ ignoredOptions: ['model'] }),
			sent: ['model'],
		},
		{
			name: 'the agent ignores the effort set',
			script: scriptWith({ ignoredOptions: ['effort'] }),
			effort: 'high',
			sent: ['model', 'effort'],
		},
		{
			name: 'the agent ignores the mode set',
			script: scriptWith({ ignoredOptions: ['mode'] }),
			sent: ['model', 'effort', 'mode'],
		},
		{
			name: 'the agent answers the model set with an error',
			script: scriptWith({ setOptionError: 'cannot set' }),
			sent: ['model'],
		},
	])(
		'$name -> config-not-applied after the settings sent so far, session closed, lock gone, no prompt',
		async ({ script, effort, sent }) => {
			const fake = kit.fakeOf({ script })
			const connection = await kit.start({ fake })
			const opened = connection.openSession(openOf({ effort }))

			await expect(opened).resolves.toMatchObject({ refusal: 'config-not-applied' })
			expect(configRequestsOf(fake).map((request) => request.configId)).toEqual(sent)
			expect(requestsOf({ fake, method: 'session/close' })).toMatchObject([
				{ params: { sessionId: 'session-a' } },
			])
			expect(requestsOf({ fake, method: 'session/prompt' })).toEqual([])
			expect(lockFilesOf(fake.folder)).toEqual([])
		},
	)

	it.each<{ name: string; script: FakeAcpScript; closes: number }>([
		{ name: 'an agent that can close', script: LIFECYCLE_SCRIPT, closes: 1 },
		{ name: 'an agent that cannot close', script: LIFECYCLE_SCRIPT_WITHOUT_CLOSE, closes: 0 },
	])(
		'$name, a model it does not offer -> model-not-offered, no set_config_option, closed only when capable, lock gone',
		async ({ script, closes }) => {
			const fake = kit.fakeOf({ script })
			const connection = await kit.start({ fake })
			const opened = connection.openSession(openOf({ model: 'model-z' }))

			await expect(opened).resolves.toMatchObject({ refusal: 'model-not-offered' })
			expect(requestsOf({ fake, method: 'session/set_config_option' })).toEqual([])
			expect(requestsOf({ fake, method: 'session/close' })).toHaveLength(closes)
			expect(lockFilesOf(fake.folder)).toEqual([])
		},
	)
})

describe('openSession: what the station requires of the agent', () => {
	it.each<{
		name: string
		script: FakeAcpScript
		open: OpenSession
		method: string
	}>([
		{
			name: 'close required of an agent without it, a new session',
			script: LIFECYCLE_SCRIPT_WITHOUT_CLOSE,
			open: { ...openOf(), requires: ['close'] },
			method: 'session/new',
		},
		{
			name: 'resume of an agent without the resume capability',
			script: withoutResume(),
			open: openOf({ how: 'resume' }),
			method: 'session/resume',
		},
	])('$name -> requirement-missing, $method never sent', async ({ script, open, method }) => {
		const fake = kit.fakeOf({ script })
		const connection = await kit.start({ fake })
		const opened = connection.openSession(open)

		await expect(opened).resolves.toMatchObject({ refusal: 'requirement-missing' })
		expect(requestsOf({ fake, method })).toEqual([])
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

describe('openSession: a failed sandboxed new session', () => {
	it('the agent fails session/new when the sandbox is in the options -> session-refused with its message, one session/new, no retry', async () => {
		const message = 'sandbox unavailable here'
		const fake = kit.fakeOf({ script: scriptWith({ failNewWhenSandbox: message }) })
		const connection = await kit.start({ fake })
		const opened = connection.openSession(
			openOf({ config: { access: 'edit', sandbox: 'required', writeRoots: [fake.folder] } }),
		)

		await expect(opened).resolves.toMatchObject({
			refusal: 'session-refused',
			line: expect.stringContaining(message),
		})
		expect(requestsOf({ fake, method: 'session/new' })).toHaveLength(1)
		expect(requestsOf({ fake, method: 'session/set_config_option' })).toEqual([])
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

describe('openSession: a session/new answer without a session id', () => {
	it('F-3: no sessionId in the answer -> session-refused, the agent returned no session id, no setting sent, no lock left', async () => {
		const fake = kit.fakeOf({ script: scriptWith({ omitSessionId: true }) })
		const connection = await kit.start({ fake })

		const opened = await connection.openSession(openOf())

		expect({
			opened,
			settings: configRequestsOf(fake),
			locks: lockFilesOf(fake.folder),
		}).toEqual({
			opened: refusalOf({ refusal: 'session-refused', detail: 'the agent returned no session id' }),
			settings: [],
			locks: [],
		})
	})
})

describe('openSession: a model without an effort option', () => {
	it('a model whose read-back has no effort option and none asked -> open, no effort request, effort unset', async () => {
		const fake = kit.fakeOf()
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ model: 'model-fast' }))

		await expect(opened).resolves.toMatchObject({ sessionId: 'session-a' })
		const session = (await opened) as RunnerSession
		expect(configRequestsOf(fake)).toEqual([
			{ configId: 'model', value: 'model-fast' },
			{ configId: 'mode', value: 'default' },
		])
		expect(session.observation().setEffort).toBeUndefined()
		expect(session.observation()).toMatchObject({ setModel: 'model-fast', mode: 'default' })
	})

	it('the same model with effort high asked -> effort-not-offered, session closed, lock gone, no prompt', async () => {
		const fake = kit.fakeOf()
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ model: 'model-fast', effort: 'high' }))

		await expect(opened).resolves.toMatchObject({ refusal: 'effort-not-offered' })
		expect(configRequestsOf(fake)).toEqual([{ configId: 'model', value: 'model-fast' }])
		expect(requestsOf({ fake, method: 'session/close' })).toHaveLength(1)
		expect(requestsOf({ fake, method: 'session/prompt' })).toEqual([])
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

/** What a mode set that did not take shows after its lookup label. */
const MODE_NOT_SHOWN = ': asked default, the agent shows undefined'

describe('openSession: the detail names how an option was looked up', () => {
	it.each<{
		name: string
		profile: 'acp-generic' | 'claude-code'
		session?: Partial<FakeSessionScript>
		effort?: string
		model: string
		refusal: RunnerRefusal['refusal']
		detail: string
	}>([
		{
			name: 'F-5a: generic profile, a model without an effort option, effort high -> effort-not-offered naming the category',
			profile: 'acp-generic',
			effort: 'high',
			model: 'model-fast',
			refusal: 'effort-not-offered',
			detail: 'model-fast offers no option of category thought_level',
		},
		{
			name: 'F-5b: claude-code profile, the same open -> effort-not-offered naming the id',
			profile: 'claude-code',
			effort: 'high',
			model: 'model-fast',
			refusal: 'effort-not-offered',
			detail: 'model-fast offers no option with id effort',
		},
		{
			name: 'F-5c: generic profile, no mode option advertised -> config-not-applied naming the category lookup',
			profile: 'acp-generic',
			session: { omitModeOption: true },
			model: 'model-b',
			refusal: 'config-not-applied',
			detail: `mode (no option of category mode advertised)${MODE_NOT_SHOWN}`,
		},
		{
			name: 'F-5d: claude-code profile, the mode option under another id -> config-not-applied naming the id lookup',
			profile: 'claude-code',
			session: { modeConfigId: 'mode-a' },
			model: 'model-b',
			refusal: 'config-not-applied',
			detail: `mode (no option with id mode advertised)${MODE_NOT_SHOWN}`,
		},
	])('$name', async ({ profile, session = {}, effort, model, refusal, detail }) => {
		const fake = kit.fakeOf({ script: scriptWith(session), profile })
		const connection = await kit.start({ fake })

		const opened = await connection.openSession(openOf({ model, effort }))

		expect(opened).toEqual(refusalOf({ refusal, detail }))
	})
})

describe('openSession: the generic profile finds options by ACP category', () => {
	it('an effort option with an arbitrary id and category thought_level -> found and set by that id, session opened', async () => {
		const fake = kit.fakeOf({
			script: scriptWith({ effortConfigId: 'reasoning-a' }),
			profile: 'acp-generic',
		})
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ effort: 'high' }))

		await expect(opened).resolves.toHaveProperty('sessionId')
		expect(configRequestsOf(fake)).toMatchObject([
			{ configId: 'model' },
			{ configId: 'reasoning-a', value: 'high' },
			{ configId: 'mode' },
		])
	})

	it('an agent advertising no configOptions while the settings need one -> config-not-applied, not model-not-offered', async () => {
		const fake = kit.fakeOf({
			script: scriptWith({ omitConfigOptions: true }),
			profile: 'acp-generic',
		})
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf())

		await expect(opened).resolves.toMatchObject({ refusal: 'config-not-applied' })
	})
})
