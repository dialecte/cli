/**
 * The commit-msg hook's judge (`gate --commit-msg <file>`): on a commit of a lot's branch that the brief's commit list
 * declares, the title of the message, as git will record it, must be the entry's message. Every other commit passes:
 * `pre-commit` judged the set, and the tree may have changed since.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { readGateSource } from '../ci/local-check-steps.ts'
import { resultOf } from '../command-result.ts'
import { readIndexTree } from '../gate-records/check-key.ts'
import { subjectOf } from '../git-subject.ts'
import { readGit, tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { readSyncOutputs } from '../tdd/tdd-files.ts'
import { cleanupModeOf, messageSourceOf } from './commit-message-cleanup.ts'
import { runHookCommitSetStep } from './hook-commit-set.ts'
import {
	COMMIT_MSG_CLEANUP_WHY,
	COMMIT_MSG_DEFAULT_COMMENT_CHAR,
	COMMIT_MSG_DEFAULT_WHY,
	COMMIT_MSG_KEEPS_COMMENTS,
	COMMIT_MSG_KEEPS_SCISSORS,
	COMMIT_MSG_SEQUENCER_REFS,
	COMMIT_MSG_SCISSORS_LINE,
	COMMIT_MSG_SOURCE_SIGNAL,
	COMMIT_MSG_TEXTS,
} from './hook-declared-commit.constants.ts'
import { hookLotOf, resolveHookLotBase } from './hook-design.ts'
import { readStepSource } from './step-source.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { CleanupMode, CommitCleanup, MessageSource } from './hook-declared-commit.types.ts'

/**
 * The commit-msg verdict for the message file `file`, judged against the commit the index (`indexFile`, else the
 * worktree's own) holds: exit 0 unless the commit is one the commit list declares and its title is not the entry's
 * message (exit 1); an unreadable file is a usage fault (exit 2).
 *
 * @intent refuse a declared commit whose title is not its entry's message
 * @internal
 */
export function runCommitMessageGate(params: {
	cwd: string
	file: string
	indexFile: string | undefined
	gitEditor: string | undefined
}): CommandResult {
	const { cwd } = params
	const text = readMessage(params.file)
	if (text === undefined)
		return resultOf({
			exitCode: 2,
			lines: [
				fillMessage({
					template: COMMIT_MSG_TEXTS.unreadable,
					values: { file: params.file },
				}),
			],
		})
	if (isSequencerCommit(cwd)) return resultOf({ exitCode: 0, lines: [] })
	const lot = hookLotOf({ cwd })
	const stepSource = readStepSource(cwd)
	// a gate config the cli cannot run stopped the commit in `pre-commit`
	if (lot === undefined || 'refusal' in stepSource) return resultOf({ exitCode: 0, lines: [] })
	const gateSource = readGateSource({
		root: cwd,
		packageJson: stepSource.packageJson,
	})
	const base = resolveHookLotBase({
		cwd,
		packageJson: gateSource.hookPackageJson ?? gateSource.packageJson,
		lot,
	})
	const run = runHookCommitSetStep({
		cwd,
		lot,
		base,
		tree: readIndexTree({
			root: cwd,
			...(params.indexFile && { indexFile: params.indexFile }),
		}),
		syncOutputs: readSyncOutputs(workTreeTopOf(cwd) ?? cwd),
	})
	const declared = run?.declared
	if (declared === undefined) return resultOf({ exitCode: 0, lines: [] })
	const source = messageSourceOf({ gitEditor: params.gitEditor, indexFile: params.indexFile })
	const cleanup = cleanupModeOf({ configured: configOf({ cwd, key: 'commit.cleanup' }), source })
	const title = commitTitleOf({ cwd, text, cleanup: cleanup.mode })
	if (title === declared.message) return resultOf({ exitCode: 0, lines: [] })
	const why = cleanupWhyOf({ cleanup, source })
	return resultOf({
		exitCode: 1,
		lines: [
			fillMessage({
				template: COMMIT_MSG_TEXTS.title,
				values: {
					title,
					mode: cleanup.mode,
					why,
					index: String(declared.index + 1),
					of: String(declared.of),
					message: declared.message,
				},
			}),
		],
	})
}

/** Why the cleanup was read, the sentence the refusal's clause names: the configured value, or git's default for the source. */
function cleanupWhyOf(params: { cleanup: CommitCleanup; source: MessageSource }): string {
	const { cleanup, source } = params
	if (cleanup.from === 'default') return COMMIT_MSG_DEFAULT_WHY[source]
	return fillMessage({
		template: COMMIT_MSG_CLEANUP_WHY[cleanup.from],
		values: {
			configured: cleanup.configured ?? '',
			signal: source === 'editor' ? '' : COMMIT_MSG_SOURCE_SIGNAL[source],
		},
	})
}

/** A revert or a cherry-pick is committing: git wrote the message, the title says nothing of a lot's entry. */
function isSequencerCommit(cwd: string): boolean {
	return COMMIT_MSG_SEQUENCER_REFS.some(
		(ref) => tryReadGit({ root: cwd, args: ['rev-parse', '-q', '--verify', ref] }) !== undefined,
	)
}

/** The message file's text; undefined when it cannot be read. */
function readMessage(file: string): string | undefined {
	try {
		return readFileSync(file, 'utf8')
	} catch {
		return undefined
	}
}

/**
 * The subject git will record for `text`: cut at the scissors line when the configured cleanup does and a line follows
 * it, stripped of comment lines when it does, then git's subject (`subjectOf`).
 */
function commitTitleOf(params: { cwd: string; text: string; cleanup: CleanupMode }): string {
	const { cwd, cleanup } = params
	const configured = configOf({ cwd, key: 'core.commentChar' })
	const commentChar =
		configured === undefined || configured === 'auto' ? COMMIT_MSG_DEFAULT_COMMENT_CHAR : configured
	const scissors = fillMessage({
		template: COMMIT_MSG_SCISSORS_LINE,
		values: { char: commentChar },
	})
	const lines = params.text.split('\n')
	const cut = lines.indexOf(scissors)
	// git cuts where a newline follows the scissors line: a last line without one stays in the message
	const cutsHere = cut !== -1 && cut < lines.length - 1
	const kept =
		COMMIT_MSG_KEEPS_SCISSORS.includes(cleanup) || !cutsHere ? lines : lines.slice(0, cut)
	const message = kept.join('\n')
	const stripped = COMMIT_MSG_KEEPS_COMMENTS.includes(cleanup)
		? message
		: stripComments({ cwd, message })
	return subjectOf(stripped)
}

/** `message` without its comment lines, as `git stripspace --strip-comments` leaves it (it reads the comment character). */
function stripComments(params: { cwd: string; message: string }): string {
	const result = spawnSync('git', ['stripspace', '--strip-comments'], {
		cwd: params.cwd,
		encoding: 'utf8',
		input: params.message,
	})
	return result.status === 0 ? result.stdout : params.message
}

/** The value git has for `key`; undefined when none is set. */
function configOf(params: { cwd: string; key: string }): string | undefined {
	try {
		return (
			readGit({
				root: params.cwd,
				args: ['config', '--get', params.key],
			}).trim() || undefined
		)
	} catch {
		return undefined
	}
}
