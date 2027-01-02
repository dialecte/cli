/** The branch a lot lands on and the commit it was cut at, as its record names them; or why it names none. */
export type RecordedBase = { branch: string; commit: string } | { refusal: string }
