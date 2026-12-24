/** The lines of a whole `tdd green`'s parts: the refusal when they cannot start (`{reason}` is the gate's own text), and the answer of passing parts with no case to judge. */
export const GREEN_HOOK_PARTS_TEXTS = {
	refused: 'tdd green: {reason}',
	noCases:
		'tdd green: the hook parts passed; no test file new or changed since the base, no case to judge',
} as const
