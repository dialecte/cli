/** The version of a settings record line. */
export const SETTINGS_RECORD_SCHEMA = 1

/** The folder of the personal records in the git common folder: named here alone. */
export const PERSONAL_RECORDS_FOLDER = 'dialecte-settings'

/** The most bytes a settings record line may hold (one atomic append). */
export const SETTINGS_RECORD_LINE_LIMIT = 4_096

/** The ops of a settings record line. */
export const SETTINGS_RECORD_OPS = ['pin', 'run', 'repin'] as const

/** The keys every repository record holds, and those each op adds; no other key reads. */
export const SETTINGS_RECORD_KEYS = ['schema', 'at', 'op', 'code', 'profiles', 'policy'] as const
export const SETTINGS_RECORD_OP_KEYS = {
	pin: [],
	run: ['run'],
	repin: ['by', 'reason'],
} as const

/** Why the records or a settings file are refused. */
export const SETTINGS_PIN_TEXTS = {
	unreadSettings: '{path} cannot be read: {reason}',
	unreadRecords: '{file} cannot be read: {reason}',
	unreadableLines:
		'{file} holds {count} line(s) that do not read: upgrade the cli, or have a person remove them',
	noPin: '{file} holds no pin, so nothing can be compared',
} as const
