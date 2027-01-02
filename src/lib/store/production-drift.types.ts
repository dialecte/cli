import type { LotEvent } from '../events/event.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'

/** The answer of the comparison of production now with what the last edit station handed over. */
export type ProductionDrift =
	| { kind: 'clear' }
	/** Not compared: the `!` line, and the mark a red taken then holds. */
	| { kind: 'unchecked'; line: string; mark: string }
	| { kind: 'refused'; lines: string[] }

/** The end of the edit station compared with, and the events recorded after it. */
export type DriftAnchor = { end: LotEvent; later: LotEvent[] }

/** What the events give: the anchor, and the latest run after it that the lot base moved under. */
export type DriftEnds = { anchor: DriftAnchor | undefined; moved: string | undefined }

/** What a package declares, as its files are judged. */
export type DriftPackage = { declaration: PackageDeclaration; syncOutputs: SyncOutputs }
