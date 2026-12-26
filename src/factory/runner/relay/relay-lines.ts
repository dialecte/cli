import { LINE_SEPARATOR } from '../line-reader.constants.ts'

/** A frame as one line of text. */
export function relayLineOf(params: { frame: object }): string {
	return `${JSON.stringify(params.frame)}${LINE_SEPARATOR}`
}
