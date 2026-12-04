/**
 * The agent hosts the running process says it runs inside (design B1.4): each host names the environment variables it
 * sets in the processes it runs, `detectAgentHosts` reads them from an environment it is given, and the suite clears
 * them from its own so no test depends on the host the suite happens to run in.
 */
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

import { detectAgentHosts } from './detect-agent-hosts.ts'
import { VENDOR_HOSTS } from './model-tiers.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')
const SETUP_FILE = join(PACKAGE_ROOT, 'test', 'git-environment.setup.ts')

/** The marker names the hosts hold, as the design lists them. */
const MARKERS = ['CLAUDECODE', 'COPILOT_CLI']

describe('the process markers of the hosts', () => {
	it('every host has the field, an array of non-empty names; only the hosts with a confirmed marker name one', () => {
		expect({
			valid: VENDOR_HOSTS.every(
				(host) =>
					Array.isArray(host.processMarkers) &&
					host.processMarkers.every((name) => typeof name === 'string' && name !== ''),
			),
			named: VENDOR_HOSTS.filter((host) => host.processMarkers.length > 0).map(
				(host) => host.agent,
			),
		}).toEqual({ valid: true, named: ['claude-code', 'copilot'] })
	})

	it('claude-code sets CLAUDECODE, copilot sets COPILOT_CLI, the others name none until one is confirmed', () => {
		expect(
			Object.fromEntries(VENDOR_HOSTS.map((host) => [host.agent, host.processMarkers])),
		).toEqual({
			'claude-code': ['CLAUDECODE'],
			codex: [],
			'gemini-cli': [],
			copilot: ['COPILOT_CLI'],
			cursor: [],
		})
	})

	it('the suite setup deletes every marker name from the environment, whatever host the suite runs in', () => {
		const child = spawnSync(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				`await import(${JSON.stringify(SETUP_FILE)}); console.log(JSON.stringify(${JSON.stringify(MARKERS)}.filter((name) => process.env[name] !== undefined)))`,
			],
			{
				cwd: PACKAGE_ROOT,
				encoding: 'utf8',
				env: { ...process.env, CLAUDECODE: '1', COPILOT_CLI: '1' },
			},
		)

		expect({ status: child.status, stillSet: child.stdout.trim() }).toEqual({
			status: 0,
			stillSet: '[]',
		})
	})

	it('the markers the setup is told to delete are the ones the hosts name', () => {
		expect(VENDOR_HOSTS.flatMap((host) => [...host.processMarkers])).toEqual(MARKERS)
	})
})

describe('detectAgentHosts', () => {
	it('one marker set -> that host', () => {
		expect([
			detectAgentHosts({ env: { CLAUDECODE: '1' } }),
			detectAgentHosts({ env: { COPILOT_CLI: '1' } }),
		]).toEqual([['claude-code'], ['copilot']])
	})

	it('two markers set -> both hosts in table order, whatever the order of the environment', () => {
		expect(detectAgentHosts({ env: { COPILOT_CLI: 'true', CLAUDECODE: '1' } })).toEqual([
			'claude-code',
			'copilot',
		])
	})

	it('a marker set to an empty value, or to undefined -> not detected', () => {
		expect([
			detectAgentHosts({ env: { CLAUDECODE: '' } }),
			detectAgentHosts({ env: { COPILOT_CLI: undefined } }),
		]).toEqual([[], []])
	})

	it('no marker, or only variables no host names -> none', () => {
		expect([
			detectAgentHosts({ env: {} }),
			detectAgentHosts({ env: { PATH: '/usr/bin', HOME: '/home/x' } }),
		]).toEqual([[], []])
	})

	it('a host with no marker is never detected, whatever the environment holds', () => {
		expect(
			detectAgentHosts({ env: { CODEX: '1', GEMINI_CLI: '1', CURSOR: '1', CURSOR_AGENT: '1' } }),
		).toEqual([])
	})
})
