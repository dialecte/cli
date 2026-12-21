/** The words of a retirement without its signature options: the signer and the lot, both or neither. */
export type RetireWords =
	| { words: string[]; by: string; lot: string }
	| { words: string[]; by: undefined }
