/** The lines of a station run's prompt (`{name}` filled); a line with nothing to say is left out. */
export const STATION_PROMPT_LINES = {
	run: 'You run the `{station}` station of the lot {lot}{position}{attempt}.',
	step: ', step {step}',
	round: ', round {round}',
	attempt: ', attempt {attempt}',
	definition: "Your station's definition (the dialecte-lot skill, section `{station}`):",
	definitionIndent: '  ',
	work: 'Work only in {worktree}. Brief: {brief}.',
	plan: ' Plan: {plan}.',
	design: ' Design: {design}.',
	scope: 'Scope: {count} entries',
	findings: 'Open findings: {count}',
	finding: '{id} round {round} {severity} {at}: {text}',
	findingNoRound: '-',
	questions: 'Open questions: {count}',
	question: '{id} ({audience}): {text}',
	entryIndent: '  ',
	localTests: 'Local tests of the lot: {tests}',
	shellDenied: 'Shell commands are denied in this run: use your file tools.',
	record: "Do not run `dialecte lot station`: the runner records this station's start and end.",
	verdictRequired: 'End your last message with one line: verdict: {words}',
	verdictOptional:
		'If the tests cannot be made to pass as written, end your last message with one line: verdict: {words}',
	verdictSeparator: '|',
} as const

/** What a review station is told beside its commands. */
export const STATION_REVIEW_LINES: readonly string[] = [
	"Tests and checks are CI's, not yours: do not run them or the gate; judge from the diff and the history.",
]
