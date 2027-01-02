import type { JudgementRun1 } from '../json-schema/generated/judgement-run-1.schema.generated.ts'

/** The body of the record of one judgement run. */
export type JudgementRunBody = JudgementRun1['body']

/** A record kept: what its successor names. */
export type KeptRun = { id: string; month: string }

export type KeepRunParams = { root: string; body: JudgementRunBody; start?: KeptRun }

/** Each fault of a run not kept is one line, `<field>: <why>`. */
export type KeepRunResult = KeptRun | { faults: readonly string[] }
