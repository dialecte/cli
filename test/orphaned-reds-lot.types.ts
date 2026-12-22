/** What the gate's tdd step answers, as the orphaned-reds rows read it. */
export type GateStepRead = {
	status: string
	reason: string | undefined
	/** Every printed line of the step: its lines then its details. */
	lines: string[]
}
