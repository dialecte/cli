/** What the words of `lot settings` ask for. */
export type SettingsRequest =
	| { kind: 'read'; id: string; json: boolean }
	| { kind: 'repin'; id: string; by: string; reason: string }

/** A re-pin on its way to the records of the lot in `lotFolder`. */
export type RepinParams = {
	request: Extract<SettingsRequest, { kind: 'repin' }>
	lotFolder: string
	now: Date
}
