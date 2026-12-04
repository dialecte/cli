/** The refusal texts of the model-name holds of a landing; `{name}` is the matched text as the line spells it. */
export const LANDING_NAME_LINES = {
	commit:
		"lot land: commit {sha} message line {line} names a model or vendor: {name}; name the tier and station only: reword the commit (git commit --amend for the last commit, an older commit through a rebase of the lot's commits) and, when the line is the lot's message, its brief too (dialecte lot brief {lot} --from <brief.json> --by <who> --reason <text>), then land again: nothing pushed",
	changes:
		'lot land: {file} line {line} names a model or vendor: {name}; name the tier and station only, commit the entry again and land again: nothing pushed',
	title:
		"the {changeRequestNoun} title names a model or vendor: {name}; change the lot's message in its brief (dialecte lot brief {lot} --from <brief.json> --by <who> --reason <text>) and run it again: nothing sent",
	body: "the {changeRequestNoun} body line {line} names a model or vendor: {name}; change the brief's summary, steps or sections (dialecte lot brief {lot} --from <brief.json> --by <who> --reason <text>), or the record that part reads (dialecte lot describe {lot} --print shows the body), and run it again: nothing sent",
	unreadable:
		"the lot's station events ({file}) cannot be read, so its recorded names cannot be checked: {reason}; nothing sent",
} as const

/** The events whose recorded vendor and model a lot's texts must not name. */
export const STATION_EVENT_KINDS: readonly string[] = ['station.start', 'station.end']

/** The fields of a station event that name a vendor or a model. */
export const RECORDED_NAME_FIELDS = ['vendor', 'model'] as const

/** Why the events path holds no readable events file though something that is not a file stands there (a folder, a link to one, a fifo). */
export const EVENTS_NOT_A_FILE_REASON = 'what stands at that path is not a file'
