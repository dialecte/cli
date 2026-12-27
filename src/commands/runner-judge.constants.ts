/** The folder of the package that holds the shipped judgement kinds, and the ending of a kind's file. */
export const KINDS_FOLDER = 'kinds'
export const KIND_FILE_EXTENSION = '.md'

/** A judged file may hold at most this many bytes (about 100 000 tokens). */
export const JUDGED_FILE_MAX_BYTES = 400_000

/** Why a file cannot be judged. */
export const JUDGED_FILE_FAULTS = {
	unreadable: 'it cannot be read',
	empty: 'it is empty',
	notText: 'it is not a text file',
	tooLarge: `it is over ${JUDGED_FILE_MAX_BYTES} bytes`,
} as const
