/** A station end as the round readers pass it: its station, its round (none when unplaced), and whether it completed. */
export type RoundOrderEnd = {
	station: string
	round: number | undefined
	completed: boolean
}
