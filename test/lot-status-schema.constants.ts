/** The schema files of the lot-status family, by basename. */
export const LOT_STATUS_SCHEMA = 'lot-status.schema.json'
export const LOT_ANSWER_SCHEMA = 'lot-answer.schema.json'

/** The def of the status alone, and the label a check gives a schema made of a reference to it. */
export const LOT_STATUS_JSON_REFERENCE = `${LOT_STATUS_SCHEMA}#/$defs/json`
export const DEF_CHECK_LABEL = 'def-check.schema.json'

/** The one fault line of a schema file that is not there (no writer made it yet). */
export const SCHEMA_MISSING_FAULT = '$: schema missing'
