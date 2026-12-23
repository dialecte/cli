/** The text a hand-over commits for a lot: its message without the space around it. Every subject read of a lot starts here. */
export function lotCommitMessageOf(message: string): string {
	return message.trim()
}
