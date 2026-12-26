import type { LotSymbolEvidence } from '../src/lib/tdd/lot-symbol-evidence.types.ts'
import type { EvidenceCase } from './lot-symbol-evidence-fixtures.types.ts'

/** An evidence entry that may also carry the dotted keys the base lacks. */
export type KeyedEvidence = readonly (LotSymbolEvidence[number] & { keys?: readonly string[] })[]

/** One whole fixture of the read of the keys a lot adds. */
export type KeyedEvidenceCase = Omit<EvidenceCase, 'expected'> & { expected: KeyedEvidence }
