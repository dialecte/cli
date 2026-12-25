import type { LotSymbolEvidence } from '../src/lib/tdd/lot-symbol-evidence.types.ts'

/** One whole fixture of the read: the texts of the files, of the targets on the base and in the lot, and the answer. */
export type EvidenceCase = {
	/** The test file and its test-code dependencies, all reachability roots, by path (insertion order is the order passed). */
	files: Record<string, string>
	/** The overlaid production files, read only when reachable from `files`. */
	overlaid?: Record<string, string>
	targets: string[]
	/** The targets' texts on the base; a target not listed is absent from the base. */
	base?: Record<string, string>
	/** The targets' texts in the lot. */
	lot: Record<string, string>
	/** Specifier → local file the run's resolver knows. */
	aliases?: Record<string, string>
	expected: LotSymbolEvidence | undefined
}
