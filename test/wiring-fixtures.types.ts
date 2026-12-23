/** The raw text of the six cells of a row (each as written between the pipes, spaces added by the builder). */
export type WiringCells = {
	site: string
	file: string
	step: string
	bound: string
	oldExport: string
	note: string
}

/** One step of a brief: the plan's heading `spec`, one behaviour per entry (each `<when> -> <then>`). */
export type WiringStep = { title: string; spec: string; behaviours: string[] }
