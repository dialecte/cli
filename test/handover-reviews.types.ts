/** One station run of the recorded lot: its end carries `runner` when `byRunner`, and its word. */
export type RecordedRun = {
	station: string
	/** None for an edit station's end: it ends with no word. */
	verdict?: string
	byRunner: boolean
	/** The `--exit` the end carries (a failed hand run has an exit and no word). */
	exit?: number
	step?: number
}
