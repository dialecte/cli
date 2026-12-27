/** A lot as a row leaves it, one run of the verb away from the answer under test. */
export type RunLot = () => Promise<string>

export type CaseRun = { exitCode: number; line: string }
