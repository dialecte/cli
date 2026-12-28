/** An optional word of a station's end that carries a reported fact: how many values it takes, and its name. */
export const END_FACT_FLAGS: Readonly<Record<string, { values: number; name: string }>> = {
	'--model': { values: 1, name: 'model' },
	'--tokens-in': { values: 1, name: 'tokens in' },
	'--tokens-out': { values: 1, name: 'tokens out' },
	'--tokens-cache-read': { values: 1, name: 'tokens cache read' },
	'--tokens-cache-write': { values: 1, name: 'tokens cache write' },
	'--tokens-total': { values: 1, name: 'tokens total' },
	'--money': { values: 2, name: 'cost' },
	'--duration': { values: 1, name: 'duration' },
}

/** Said of the facts an end goes without because the station verb refuses their value. */
export const END_FACTS_LEFT_OUT_LINE =
	'runner: left out of the end of run {run}, as the lot refuses the value: {facts}'
