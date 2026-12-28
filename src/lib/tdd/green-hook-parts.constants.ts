/**
 * The lines of a run's parts: the refusal when they cannot start (`{reason}` is the gate's own text), the answer of
 * passing parts with no case to judge, and under a failed step's lines what a red did not do, the way out of it, and
 * the formatter of a failed check step.
 */
export const GREEN_HOOK_PARTS_TEXTS = {
	refused: 'tdd {verb}: {reason}',
	noCases:
		'tdd green: the hook parts passed; no test file new or changed since the base, no case to judge',
	redFailed: 'tdd red: {step} fails: nothing ran, nothing is recorded, the tests are not frozen',
	redRoute:
		'route: repair it in a test-writer station (test code, a type, a stub: an unused stub parameter takes a leading `_`), then run tdd red again',
	forgiven:
		'! tdd red: {step} fails and the red goes on: no whole tdd green proved the last implementer or fixer, its production may be unfinished; repair now what names a test file, it freezes with this red',
	format:
		'format: if the format check is what fails, npm run format:fix -- <file>...   only the files you changed',
} as const
