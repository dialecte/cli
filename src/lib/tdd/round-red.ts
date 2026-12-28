/**
 * The round red `lot accept` looks for (design LEH-SKW A1 row 2, nit N7): a red of the case taken in a throwaway that
 * holds a snapshot round's tree now. The throwaway is a worktree of the lot's repository on the branch `lot delta
 * --round <k+1> --worktree` names (`<lot branch>-round-<k>`); it counts only when its HEAD is round k's base, its
 * changed production paths are those round k's snapshot holds or deletes, their bytes as the snapshot's, and its ledger
 * holds a red of the case at the worktree's case hash taken on the production it holds now.
 */
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'

import { readGit, tryReadGit } from '../git.ts'
import { readPackageJson } from '../package-json.ts'
import { currentBranchOf } from '../review-rounds/review-delta.ts'
import { roundNames, snapshotRounds } from '../review-rounds/round-names.ts'
import { listTreeFiles } from '../review-rounds/worktree-state.ts'
import { isRollbackReceipt, receiptsOf } from './counting-receipts.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import { resolveTddBase } from './tdd-base.ts'
import { hashProduction, isProductionPath, readLedger, readSyncOutputs } from './tdd-files.ts'

import type { PackageDeclaration } from './package-declaration.types.ts'
import type { RoundRed, SyncOutputs, TestCaseId } from './tdd.types.ts'
import type { Stats } from 'node:fs'

/**
 * The newest red of `testCase` at `caseHash` in a throwaway that holds a snapshot round's tree now, with its round and
 * the lot base that throwaway's tdd red measured from; undefined when no throwaway holds one.
 */
export function findRoundRed(params: {
	lotFolder: string
	/** The lot's worktree (its top). */
	worktree: string
	/** The package root relative to the repository's top (`''` at the top). */
	packagePath: string
	testCase: TestCaseId
	caseHash: string
}): RoundRed | undefined {
	const branch = currentBranchOf(params.worktree)
	if (branch === undefined) return undefined
	const throwaways = listWorktreeBranches({ root: params.worktree })
	const found = [...snapshotRounds(params.lotFolder)].reverse().flatMap(function redOfRound(
		round: number,
	): RoundRed[] {
		const throwaway = throwaways.get(`${branch}-round-${round}`)
		if (throwaway === undefined) return []
		const red = redInThrowaway({ ...params, round, throwaway })
		return red === undefined ? [] : [red]
	})
	return found[0]
}

/** The red of the case in one throwaway holding round `round`'s tree now; undefined otherwise. */
function redInThrowaway(params: {
	lotFolder: string
	packagePath: string
	testCase: TestCaseId
	caseHash: string
	round: number
	throwaway: string
}): RoundRed | undefined {
	const { throwaway, packagePath } = params
	const root = packagePath === '' ? throwaway : join(throwaway, packagePath)
	// the throwaway's sync outputs, read once for its tree check and its production hash
	const syncOutputs = readSyncOutputs(root)
	// and its own declaration, read once for both
	const read = readPackageDeclaration({ root })
	if ('unread' in read) return undefined
	const { declaration } = read
	if (!holdsRoundTree({ ...params, syncOutputs, declaration })) return undefined
	const ledger = readLedger(root)
	if ('failure' in ledger) return undefined
	const red = receiptsOf({ ledger, testCase: params.testCase })
		.filter(
			(receipt) =>
				receipt.kind === 'red' &&
				receipt.caseHash === params.caseHash &&
				!isRollbackReceipt(receipt),
		)
		.at(-1)
	if (red === undefined) return undefined
	const packageJson = readPackageJson(root)
	// a red taken on production broken then put back is of another production than the one held now
	if (red.productionHash !== hashProduction({ root, declaration, syncOutputs })) return undefined
	const base = resolveTddBase({ root, packageJson })
	if ('failure' in base) return undefined
	return {
		round: params.round,
		red: { at: red.at, productionHash: red.productionHash, base: base.commit },
	}
}

/**
 * The throwaway holds round `round`'s tree now: its HEAD is the round's base, every production path it changed is one
 * the snapshot holds or deletes, each held at the snapshot's bytes, each deleted absent.
 */
function holdsRoundTree(params: {
	lotFolder: string
	packagePath: string
	round: number
	throwaway: string
	/** The throwaway's sync outputs (`readSyncOutputs`): never production. */
	syncOutputs: SyncOutputs
	declaration: PackageDeclaration
}): boolean {
	const { lotFolder, packagePath, throwaway } = params
	const names = roundNames(params.round)
	const basePath = join(lotFolder, names.base)
	if (!existsSync(basePath)) return false
	const head = tryReadGit({ root: throwaway, args: ['rev-parse', 'HEAD'] })?.trim()
	if (head === undefined || head !== readFileSync(basePath, 'utf8').trim()) return false
	const root = packagePath === '' ? throwaway : join(throwaway, packagePath)
	/** The repository path is a production file of the package. */
	function isProduction(path: string): boolean {
		const prefix = packagePath === '' ? '' : `${packagePath}/`
		if (!path.startsWith(prefix)) return false
		return isProductionPath({
			root,
			file: path.slice(prefix.length),
			declaration: params.declaration,
			syncOutputs: params.syncOutputs,
		})
	}
	const snapshot = join(lotFolder, names.folder)
	const held = (existsSync(snapshot) ? listTreeFiles(snapshot) : []).filter(isProduction)
	const deletedPath = join(lotFolder, names.deleted)
	const deleted = (existsSync(deletedPath) ? readFileSync(deletedPath, 'utf8') : '')
		.split('\0')
		.flatMap((path) => path.split('\n'))
		.filter((path) => path !== '' && isProduction(path))
	const expected = new Set([...held, ...deleted])
	const changed = [
		...readGit({
			root: throwaway,
			args: ['diff', '--name-only', '-z', '--no-renames', 'HEAD'],
		}).split('\0'),
		...readGit({
			root: throwaway,
			args: ['ls-files', '--others', '--exclude-standard', '-z'],
		}).split('\0'),
	].filter((path) => path !== '' && isProduction(path))
	if (changed.some((path) => !expected.has(path))) return false
	if (deleted.some((path) => lstatOrNone(join(throwaway, path)) !== undefined)) return false
	return held.every((path) =>
		isSameEntry({ left: join(throwaway, path), right: join(snapshot, path) }),
	)
}

/** Two paths hold the same entry: two links to the same target text, or two files of the same bytes. */
function isSameEntry(params: { left: string; right: string }): boolean {
	const left = lstatOrNone(params.left)
	const right = lstatOrNone(params.right)
	if (left === undefined || right === undefined) return false
	if (left.isSymbolicLink() || right.isSymbolicLink())
		return (
			left.isSymbolicLink() &&
			right.isSymbolicLink() &&
			readlinkSync(params.left) === readlinkSync(params.right)
		)
	return (
		left.isFile() && right.isFile() && readFileSync(params.left).equals(readFileSync(params.right))
	)
}

/** The entry's own status (a link not followed); undefined when nothing is there. */
function lstatOrNone(path: string): Stats | undefined {
	try {
		return lstatSync(path)
	} catch {
		return undefined
	}
}

/** The repository's worktrees by the branch each holds (`git worktree list`); a detached one is left out. */
function listWorktreeBranches(params: { root: string }): Map<string, string> {
	const listed = tryReadGit({ root: params.root, args: ['worktree', 'list', '--porcelain'] }) ?? ''
	const branches = new Map<string, string>()
	let path: string | undefined
	for (const line of listed.split('\n')) {
		if (line.startsWith('worktree ')) path = line.slice('worktree '.length)
		else if (line.startsWith('branch refs/heads/') && path !== undefined)
			branches.set(line.slice('branch refs/heads/'.length), path)
	}
	return branches
}
