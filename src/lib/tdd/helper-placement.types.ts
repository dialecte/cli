import type { PackageDeclaration } from './package-declaration.types.ts'
import type { ModuleResolver, SyncOutputs, TddLedger } from './tdd.types.ts'
import type { ChangeQuery } from './test-code-presence.types.ts'

/** What the check reads: the change since the base, the package, the run's module resolver, and the ledger's production states (every base). */
export type MisplacedHelperQuery = ChangeQuery & {
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
	resolveModule: ModuleResolver
	ledger: TddLedger
}

/** A lot-added file outside a test folder that is test code by its imports. */
export type MisplacedHelper = {
	/** The named file, relative to the package root. */
	file: string
	/** The module it imports as written, or the named file it imports. */
	through: string
}

/** One module a file names: the specifier as written, and the file of the package it resolves to. */
export type NamedImport = { specifier: string; target?: string }

/** A lot-added candidate file with the modules it names, read once. */
export type Candidate = { file: string; imports: NamedImport[] }
