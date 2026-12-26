/** What a station check answers: made and clean (or nothing to check), files edited, a read that failed, nothing left to compare. */
export type StationCheck =
	| { kind: 'clear' }
	| { kind: 'edited'; lines: string[]; unchecked?: string }
	| { kind: 'unread'; lines: string[] }
	| { kind: 'unchecked'; reason: string }
