/** `orchestrate turn-input` refuses whole: the first fault is the whole answer, nothing partial is printed. */
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, git, temporaryFolder } from '../../test/scratch-repository.ts'
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it } from 'vitest'

import type { HostAdapter } from '../lib/host/host.types.ts'

const USAGE =
	'dialecte orchestrate turn-input --role <word> --rules <file> --arrived <file> [--notes <file>]... [--queue <file>] [--repository <path>]'

const FIRST_NUMBER = 7
const SECOND_NUMBER = 12

const ROLE = ['--role', 'orchestrator']
const RULES = ['--rules', 'rules.md']
const ARRIVED = ['--arrived', 'arrived.md']
const GIVEN = [...ROLE, ...RULES, ...ARRIVED]

/** A folder holding the handed files, good and bad. */
function handedFolder(): string {
	const folder = temporaryFolder('dialecte-turn-input-')
	writeFileSync(join(folder, 'rules.md'), 'Read first.\n')
	writeFileSync(join(folder, 'arrived.md'), 'nothing new\n')
	writeFileSync(join(folder, 'empty.md'), '')
	writeFileSync(join(folder, 'binary.md'), 'a\u0000b')
	writeFileSync(join(folder, 'latin.md'), Buffer.from([0x63, 0x61, 0x66, 0xe9]))
	writeFileSync(join(folder, 'other.jsonl'), 'not a shape line\n')
	writeFileSync(join(folder, 'newer.jsonl'), '{"shape":"person-queue/2","fields":{}}\n')
	mkdirSync(join(folder, 'folder.md'))
	return folder
}

/** A host of two change requests that counts its lists; the read named `refused` answers its refusal. */
function fakeHost(params: { refused?: 'list' | 'second checks' } = {}) {
	const asked: string[] = []
	const listed = [FIRST_NUMBER, SECOND_NUMBER].map((number) => ({
		number,
		url: `https://host.test/pull/${number}`,
		title: `feat: ${number}`,
		draft: false,
		head: 'abcdef0',
		branch: `feat/${number}`,
		base: 'main',
	}))
	const reads: Pick<HostAdapter, 'listOpenChangeRequests' | 'readChecks' | 'readQueued'> = {
		listOpenChangeRequests: ({ root }) => {
			asked.push(root)
			return params.refused === 'list' ? { refusal: 'gh: the list read refused' } : listed
		},
		readChecks: ({ number }) =>
			params.refused === 'second checks' && number === SECOND_NUMBER
				? { refusal: 'gh: the second checks read refused' }
				: { head: 'abcdef0', state: 'none', failing: [], pending: [], checks: [] },
		readQueued: () => ({ queued: false }),
	}
	return { host: reads as HostAdapter, asked }
}

function answerOf(params: {
	cwd: string
	argv: readonly string[]
	repository: string
	host: HostAdapter
}) {
	return runOrchestrate({
		cwd: params.cwd,
		argv: ['turn-input', ...params.argv, '--repository', params.repository],
		environment: {},
		home: '/home-none',
		host: params.host,
		machine: { loadAverage: 0 },
	})
}

function repositoryOnTrunk(): string {
	const root = createScratchRepository()
	git({ root, args: ['branch', '-m', 'main', 'trunk'] })
	return root
}

/** A folder that exists and is no git repository. */
function plainFolder(): string {
	return realpathSync(temporaryFolder('dialecte-no-git-'))
}

describe('orchestrate turn-input, the host or git refuses', () => {
	it.each([
		{
			title: 'the host refuses the list',
			refused: 'list' as const,
			repositoryOf: createScratchRepository,
			output: 'gh: the list read refused',
		},
		{
			title: 'the host refuses at the second change request',
			refused: 'second checks' as const,
			repositoryOf: createScratchRepository,
			output: 'gh: the second checks read refused',
		},
		{
			title: 'no base branch is found',
			refused: undefined,
			repositoryOf: repositoryOnTrunk,
			output:
				'no base branch found (no dialecte.baseBranch, no origin/HEAD, no main, no master): name it as dialecte.baseBranch in package.json',
		},
		{
			title: 'the --repository is no git repository',
			refused: undefined,
			repositoryOf: plainFolder,
			output: '{repository} is not a git repository',
		},
	])('$title -> that refusal alone, exit 1', ({ refused, repositoryOf, output }) => {
		const { host } = fakeHost({ refused })
		const repository = repositoryOf()

		expect(answerOf({ cwd: handedFolder(), argv: GIVEN, repository, host })).toEqual({
			exitCode: 1,
			output: output.replace('{repository}', repository),
		})
	})
})

describe('orchestrate turn-input, an option or a file is missing', () => {
	it.each([
		{ title: 'no --role', argv: [...RULES, ...ARRIVED], reason: '--role is required' },
		{ title: 'no --rules', argv: [...ROLE, ...ARRIVED], reason: '--rules is required' },
		{ title: 'no --arrived', argv: [...ROLE, ...RULES], reason: '--arrived is required' },
	])('$title -> the reason and its usage line, exit 2, the host not asked', ({ argv, reason }) => {
		const { host, asked } = fakeHost()

		const answer = answerOf({
			cwd: handedFolder(),
			argv,
			repository: createScratchRepository(),
			host,
		})

		expect({ answer, asked }).toEqual({
			answer: { exitCode: 2, output: `${reason}\nUsage: ${USAGE}` },
			asked: [],
		})
	})

	it.each([
		{
			title: 'a --rules that is missing',
			argv: [...ROLE, '--rules', 'gone.md', ...ARRIVED],
			error: '--rules {folder}/gone.md: it cannot be read',
		},
		{
			title: 'an --arrived that is missing',
			argv: [...ROLE, ...RULES, '--arrived', 'gone.md'],
			error: '--arrived {folder}/gone.md: it cannot be read',
		},
		{
			title: 'a --notes that is a folder',
			argv: [...GIVEN, '--notes', 'folder.md'],
			error: '--notes {folder}/folder.md: it cannot be read',
		},
		{
			title: 'an empty --notes after a good one',
			argv: [...GIVEN, '--notes', 'rules.md', '--notes', 'empty.md'],
			error: '--notes {folder}/empty.md: it is empty',
		},
		{
			title: 'a --notes holding a null byte',
			argv: [...GIVEN, '--notes', 'binary.md'],
			error: '--notes {folder}/binary.md: it is not a text file',
		},
		{
			title: 'a --notes that is no UTF-8',
			argv: [...GIVEN, '--notes', 'latin.md'],
			error: '--notes {folder}/latin.md: it is not a text file',
		},
		{
			title: 'a --queue that is missing',
			argv: [...GIVEN, '--queue', 'gone.jsonl'],
			error: 'person queue {folder}/gone.jsonl: no such file',
		},
		{
			title: 'a --queue without a shape line',
			argv: [...GIVEN, '--queue', 'other.jsonl'],
			error: 'person queue {folder}/other.jsonl: line 1 is not a shape line',
		},
		{
			title: 'a --queue of another shape',
			argv: [...GIVEN, '--queue', 'newer.jsonl'],
			error:
				'person queue {folder}/newer.jsonl: shape person-queue/2 is not person-queue/1: upgrade the cli',
		},
		{
			title: 'a --queue that is a folder',
			argv: [...GIVEN, '--queue', 'folder.md'],
			error: 'person queue {folder}/folder.md: cannot be read: EISDIR',
		},
	])('$title -> that fault alone, exit 2, the host not asked', ({ argv, error }) => {
		const folder = handedFolder()
		const { host, asked } = fakeHost()

		const answer = answerOf({
			cwd: folder,
			argv,
			repository: createScratchRepository(),
			host,
		})

		expect({ answer, asked }).toEqual({
			answer: { exitCode: 2, output: error.replace('{folder}', folder) },
			asked: [],
		})
	})

	it('a --repository that is no folder -> not a directory, exit 2, the host not asked', () => {
		const folder = handedFolder()
		const { host, asked } = fakeHost()

		const answer = answerOf({ cwd: folder, argv: GIVEN, repository: 'gone', host })

		expect({ answer, asked }).toEqual({
			answer: { exitCode: 2, output: `${join(folder, 'gone')} is not a directory` },
			asked: [],
		})
	})
})
