/**
 * The cli's workflows: `ci.yml` runs the checks of pull requests and the merge queue, `publish.yml` publishes on the
 * push to main (the workflow file npm trusted publishing names). Both call the same reusables.
 * @guard
 */
import { spawnSync } from 'node:child_process'
import {
	chmodSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const WORKFLOWS = join(import.meta.dirname, '..', '.github', 'workflows')

/**
 * The triggers and jobs of a workflow file: what it listens to, and each job with the reusable it calls. A file that
 * does not exist has neither.
 */
function readWorkflow(file: string): {
	on: Record<string, unknown> & {
		workflow_call?: {
			inputs?: Record<string, { required?: boolean; type?: string }>
			outputs?: Record<string, { description?: string }>
		}
	}
	jobs: Record<
		string,
		{
			outputs?: Record<string, string>
			uses?: string
			'runs-on'?: string
			needs?: string[]
			if?: string
			with?: Record<string, string>
			permissions?: Record<string, string>
			steps?: {
				id?: string
				shell?: string
				run?: string
				uses?: string
				with?: Record<string, string>
				env?: Record<string, string>
			}[]
		}
	>
	concurrency?: unknown
} {
	const path = join(WORKFLOWS, file)
	return existsSync(path) ? parse(readFileSync(path, 'utf8')) : { on: {}, jobs: {} }
}

describe('the cli workflows', () => {
	it.each([
		{
			file: 'ci.yml',
			triggers: ['merge_group', 'pull_request', 'workflow_dispatch'],
			jobs: ['build', 'check', 'ci-ok', 'docs', 'install', 'test'],
		},
		{
			file: 'publish.yml',
			triggers: ['push'],
			jobs: ['build', 'create-release-tag', 'deploy', 'extract-version', 'install', 'version'],
		},
	])('$file → its triggers and jobs', ({ file, triggers, jobs }) => {
		const workflow = readWorkflow(file)

		expect({
			triggers: Object.keys(workflow.on).sort(),
			jobs: Object.keys(workflow.jobs).sort(),
		}).toEqual({ triggers, jobs })
	})

	it('ci.yml → ci-ok needs docs, and docs calls the _docs.yml reusable', () => {
		const { 'ci-ok': ciOk, docs } = readWorkflow('ci.yml').jobs

		expect({
			ciOkNeedsDocs: ciOk?.needs?.includes('docs'),
			docsUses: docs?.uses,
		}).toEqual({ ciOkNeedsDocs: true, docsUses: './.github/workflows/_docs.yml' })
	})

	it('deploy-docs.yml → runs on a push to main touching the docs sources, the site config, the package manifest or lock, or itself, and by dispatch; the site job gates the build, the deploy needs the build with no condition of its own', () => {
		const workflow = readWorkflow('deploy-docs.yml')
		const jobs = Object.entries(workflow.jobs)
		const build = jobs.find(([, job]) =>
			(job.steps ?? []).some((step) => step.run?.trim() === 'npm run doc:build'),
		)
		const upload = (build?.[1].steps ?? []).find((step) =>
			step.uses?.startsWith('actions/upload-pages-artifact'),
		)
		const deploy = jobs.find(([, job]) =>
			(job.steps ?? []).some((step) => step.uses?.startsWith('actions/deploy-pages')),
		)
		const probe = (workflow.jobs.site?.steps ?? []).find((step) => step.id === 'probe')

		expect({
			triggers: Object.keys(workflow.on).sort(),
			push: workflow.on.push,
			siteOutput: workflow.jobs.site?.outputs?.published,
			siteProbe: {
				shell: probe?.shell,
				env: probe?.env,
				expression: (probe?.run ?? '${{').includes('${{'),
			},
			buildNeeds: [build?.[1].needs ?? []].flat(),
			buildIf: build?.[1].if ?? '',
			uploadPath: upload?.with?.path,
			deployNeeds: [deploy?.[1].needs ?? []].flat(),
			deployIf: deploy?.[1].if ?? 'none',
		}).toEqual({
			triggers: ['push', 'workflow_dispatch'],
			push: {
				branches: ['main'],
				paths: [
					'doc/**',
					'.vitepress/**',
					'package.json',
					'package-lock.json',
					'.github/workflows/deploy-docs.yml',
				],
			},
			siteOutput: '${{ steps.probe.outputs.published }}',
			siteProbe: {
				shell: 'bash',
				env: { GH_TOKEN: '${{ github.token }}', REPOSITORY: '${{ github.repository }}' },
				expression: false,
			},
			buildNeeds: ['site'],
			buildIf: "needs.site.outputs.published == 'true'",
			uploadPath: '.vitepress/dist',
			deployNeeds: [build?.[0] ?? 'the build job'],
			deployIf: 'none',
		})
	})

	it('publish.yml → listens to the push to main only', () => {
		expect(readWorkflow('publish.yml').on).toEqual({ push: { branches: ['main'] } })
	})

	it('publish.yml → no concurrency group, so a pending run (maybe the version-changing push) is never replaced by a later one', () => {
		expect(readWorkflow('publish.yml').concurrency).toBeUndefined()
	})

	it.each(['ci.yml', 'publish.yml'])(
		'%s → it has jobs, and every one but ci-ok calls a reusable of .github/workflows',
		(file) => {
			const called = Object.entries(readWorkflow(file).jobs).filter(([name]) => name !== 'ci-ok')

			expect({
				jobs: called.length > 0,
				notReusable: called
					.filter(([, job]) => !job.uses?.startsWith('./.github/workflows/_'))
					.map(([name]) => name),
			}).toEqual({ jobs: true, notReusable: [] })
		},
	)

	it('publish.yml → deploy needs build and version and runs on publish; the tag job needs deploy and runs on tag, never after a failure', () => {
		const { deploy, 'create-release-tag': tag } = readWorkflow('publish.yml').jobs

		expect({
			deployNeeds: [...(deploy?.needs ?? [])].sort(),
			deployIf: deploy?.if,
			deployDistTag: deploy?.with?.['dist-tag'],
			tagNeedsDeploy: tag?.needs?.includes('deploy'),
			tagIf: tag?.if,
		}).toEqual({
			deployNeeds: ['build', 'version'],
			deployIf: "needs.version.outputs.publish == 'true'",
			deployDistTag: '${{ needs.version.outputs.dist_tag }}',
			tagNeedsDeploy: true,
			tagIf: "${{ !cancelled() && !failure() && needs.version.outputs.tag == 'true' }}",
		})
	})

	it('_publish.yml → id-token write, publishes under the dist-tag it is given, passed through env', () => {
		const workflow = readWorkflow('_publish.yml')
		const publishStep = (workflow.jobs.publish?.steps ?? []).find((step) =>
			step.run?.startsWith('npm publish'),
		)

		expect({
			idToken: workflow.jobs.publish?.permissions?.['id-token'],
			distTagInput: workflow.on.workflow_call?.inputs?.['dist-tag'],
			run: publishStep?.run?.trim(),
			env: publishStep?.env,
		}).toEqual({
			idToken: 'write',
			distTagInput: { required: true, type: 'string' },
			run: 'npm publish --access public --tag "$DIST_TAG"',
			env: { DIST_TAG: '${{ inputs.dist-tag }}' },
		})
	})

	it.each(['_publish.yml', '_tag-release.yml'])(
		'_publish.yml and _tag-release.yml → workflow_call only, no workflow_dispatch: %s',
		(file) => {
			expect(Object.keys(readWorkflow(file).on)).toEqual(['workflow_call'])
		},
	)

	it('_check-npm-version.yml → runs the decision through the cli from its sources, no 2>/dev/null', () => {
		const script = (readWorkflow('_check-npm-version.yml').jobs.check?.steps ?? [])
			.map((step) => step.run ?? '')
			.join('\n')

		expect({
			runsDecision: script.includes('node src/cli.ts ci publish-decision'),
			hidesErrors: script.includes('2>/dev/null'),
		}).toEqual({ runsDecision: true, hidesErrors: false })
	})

	it('publish.yml → its header says npm trusted publishing names the file: never renamed, its trigger kept', () => {
		const header = readFileSync(join(WORKFLOWS, 'publish.yml'), 'utf8')
			.split('\n')
			.filter((line) => line.startsWith('#'))
			.join(' ')

		expect({
			namesTrustedPublishing: header.includes('npm trusted publishing names this file'),
			neverRenamed: header.includes('never rename it'),
		}).toEqual({ namesTrustedPublishing: true, neverRenamed: true })
	})

	it('_check.yml → runs the package check, the released changelog check and the code rules against the base the change goes onto, the skills check, then ci check through the cli from its sources', () => {
		const runs = (readWorkflow('_check.yml').jobs.check?.steps ?? []).flatMap((step) =>
			step.run === undefined ? [] : [step.run.trim()],
		)

		expect(runs).toEqual([
			'npm run check',
			'git fetch --depth=1 origin "$BASE"',
			'node src/cli.ts changelog check --base "$BASE"',
			'node src/cli.ts rules --base "$BASE"',
			'npm run skills:check',
			'node src/cli.ts ci check',
		])
	})

	it('every job of every workflow file → a pinned runner image, never *-latest', () => {
		const files = readdirSync(WORKFLOWS).filter((file) => file.endsWith('.yml'))
		const unpinned = files.flatMap((file) =>
			Object.entries(readWorkflow(file).jobs)
				.filter(
					([, job]) =>
						job['runs-on'] !== undefined && !/^(ubuntu|windows)-\d+(\.\d+)?$/.test(job['runs-on']),
				)
				.map(([name, job]) => `${file} ${name}: ${job['runs-on']}`),
		)

		expect({ files: files.length > 0, unpinned }).toEqual({ files: true, unpinned: [] })
	})
})

/** The probe step of deploy-docs.yml's site job, as written in the file. */
function probeScript(): string {
	return (
		(readWorkflow('deploy-docs.yml').jobs.site?.steps ?? []).find((step) => step.id === 'probe')
			?.run ?? ''
	)
}

describe("deploy-docs.yml's site probe, run as written with a stand-in gh", () => {
	let folder = ''

	afterEach(() => {
		if (folder !== '') rmSync(folder, { recursive: true, force: true })
		folder = ''
	})

	it.each([
		{
			answer: 'a site built by the workflow',
			outcome: 'deploys',
			stdout: 'workflow\n',
			stderr: '',
			code: 0,
			expected: {
				exit: 0,
				output: 'published=true\n',
				annotation: 'none',
				summary: false,
				errorShown: false,
			},
		},
		{
			answer: 'no site (404)',
			outcome: 'skips with a notice',
			stdout: '{"message":"Not Found","status":"404"}',
			stderr: 'gh: Not Found (HTTP 404)\n',
			code: 1,
			expected: {
				exit: 0,
				output: 'published=false\n',
				annotation: 'notice',
				summary: true,
				errorShown: false,
			},
		},
		{
			answer: 'a site built from a branch',
			outcome: 'fails naming the fix',
			stdout: 'legacy\n',
			stderr: '',
			code: 0,
			expected: { exit: 1, output: '', annotation: 'error', summary: false, errorShown: false },
		},
		{
			answer: 'a server error',
			outcome: 'fails showing the error',
			stdout: '',
			stderr: 'gh: Server Error (HTTP 500)\n',
			code: 1,
			expected: { exit: 1, output: '', annotation: 'none', summary: false, errorShown: true },
		},
		{
			answer: 'a refused read (403)',
			outcome: 'fails showing the error',
			stdout: '{"message":"Resource not accessible by integration","status":"403"}',
			stderr: 'gh: Resource not accessible by integration (HTTP 403)\n',
			code: 1,
			expected: { exit: 1, output: '', annotation: 'none', summary: false, errorShown: true },
		},
		{
			answer: 'no network',
			outcome: 'fails showing the error',
			stdout: '',
			stderr: 'error connecting to api.example: no such host\n',
			code: 1,
			expected: { exit: 1, output: '', annotation: 'none', summary: false, errorShown: true },
		},
	])('$answer → $outcome', ({ stdout, stderr, code, expected }) => {
		folder = mkdtempSync(join(tmpdir(), 'dialecte-cli-site-probe-'))
		const gh = join(folder, 'gh')
		writeFileSync(
			gh,
			'#!/usr/bin/env bash\nprintf \'%s\\n\' "$@" > "$STUB_ARGS"\nprintf \'%s\' "$STUB_STDOUT"\nprintf \'%s\' "$STUB_STDERR" >&2\nexit "$STUB_CODE"\n',
		)
		chmodSync(gh, 0o755)
		const files = {
			STUB_ARGS: join(folder, 'args'),
			GITHUB_OUTPUT: join(folder, 'output'),
			GITHUB_STEP_SUMMARY: join(folder, 'summary'),
		}
		for (const file of Object.values(files)) writeFileSync(file, '')
		const run = spawnSync(
			'bash',
			['--noprofile', '--norc', '-eo', 'pipefail', '-c', probeScript()],
			{
				encoding: 'utf8',
				timeout: 10_000,
				env: {
					...files,
					PATH: `${folder}:${process.env.PATH ?? ''}`,
					RUNNER_TEMP: folder,
					REPOSITORY: 'owner/repository',
					GH_TOKEN: 'token',
					STUB_STDOUT: stdout,
					STUB_STDERR: stderr,
					STUB_CODE: String(code),
				},
			},
		)
		const annotation = run.stdout.match(/^::(notice|error)::/m)?.[1] ?? 'none'

		expect({
			exit: run.status,
			output: readFileSync(files.GITHUB_OUTPUT, 'utf8'),
			annotation,
			summary: readFileSync(files.GITHUB_STEP_SUMMARY, 'utf8') !== '',
			errorShown: stderr !== '' && run.stderr.includes(stderr.trim()),
			args: readFileSync(files.STUB_ARGS, 'utf8')
				.split('\n')
				.filter((line) => line !== ''),
		}).toEqual({
			...expected,
			args: ['api', 'repos/owner/repository/pages', '--jq', '.build_type'],
		})
	})
})
