import type { StationFileKind } from '../src/lib/store/station-kind-refusal.types.ts'

/** A line of a lot's `events.jsonl`, read raw: the fields exactly as written. */
export type RawEventLine = Record<string, unknown>

/** What a row listed as refused: the kind and the path of each file, in the order the lines print. */
export type ListedFile = { kind: StationFileKind; file: string }

/** The stations that write each kind, as a keep line names them; an empty list is a kind no station writes. */
export type KeptWriters = Partial<Record<StationFileKind, string[]>>
