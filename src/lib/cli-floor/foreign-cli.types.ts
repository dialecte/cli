/** What a foreign cli answers instead of running: the one line, its stream and its exit code. */
export type ForeignCliAnswer = {
	stream: 'stdout' | 'stderr'
	line: string
	exitCode: 0 | 2
}
