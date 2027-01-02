/** The repository half of a settings pin: sha256 hashes, `policy` null without a policy file. */
export type RepositoryHalf = { code: string; profiles: string; policy: string | null }

/** The personal half of a settings pin: a hash kept on this machine, never printed. */
export type PersonalHalf = { personal: string }

export type SettingsPin = { repository: RepositoryHalf; personal: PersonalHalf }

/** The settings of a root as pinned, or why they are refused. */
export type SettingsPinRead = SettingsPin | { refused: string }

/** The settings a station start read, which its run lines record; `unpinned` with no record yet. */
export type StationSettings = { pin: SettingsPin; unpinned: boolean }

/** What one record says it was written for. */
export type SettingsRecordEntry =
	| { op: 'pin' }
	| { op: 'run'; run: string }
	| { op: 'repin'; by: string; reason: string }

/** One line of a lot folder's repository records. */
export type RepositoryRecord = { schema: 1; at: string } & SettingsRecordEntry & RepositoryHalf

/** The records read, or why not: a file that holds no pin can be re-pinned, an unreadable one cannot. */
export type SettingsRecordsRead =
	| { records: RepositoryRecord[] }
	| { refused: string; kind: 'no-pin' | 'unreadable' }

/** One line of a lot's personal records. */
export type PersonalRecord = { at: string; personal: string } & (
	| { op: 'pin' | 'repin'; run?: undefined }
	| { op: 'run'; run: string }
)

/** A personal record as shown: changed or not, never its hash. */
export type PersonalChange = {
	at: string
	op: SettingsRecordEntry['op']
	run?: string
	changed: boolean
}

/** The personal records read, with the lines that do not read counted; or why the file does not read. */
export type PersonalChangesRead =
	| { changes: PersonalChange[]; unreadable: number }
	| { refused: string }

export type AppendSettingsRecordsParams = {
	/** The folder the repository line goes in (a start gives the folder it is still building). */
	lotFolder: string
	/** The lot's full name: the personal file's name. */
	lot: string
	/** The git common folder: the personal file goes below it. */
	commonFolder: string
	at: string
	entry: SettingsRecordEntry
	pin: SettingsPin
}
