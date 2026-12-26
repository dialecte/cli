import type { StationLot } from './lot-station-workspace.types.ts'

/** The inputs a generator reads: each file it is to write, by its input name; a name left out writes nothing. */
export type GeneratorInputs = {
	x?: string
	block?: string
	new?: string
	fail?: true
}

/** A station lot whose package has a generator: the lot and the folder its generator reads its inputs from. */
export type GeneratorLot = StationLot & { inputs: string }

/** Which tree of a recorded generator run a case takes away. */
export type GeneratorTreeSide = 'before' | 'after'
