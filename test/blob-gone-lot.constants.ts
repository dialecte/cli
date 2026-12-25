/** The shared area and package.json of the blob-gone lots. */
import { DECLARED_GLOB } from './design-workspace.constants.ts'

/** The shared area the lot's base declares in the blob-gone lots. */
export const BLOB_GONE_GLOB = DECLARED_GLOB

/** A `package.json` declaring `BLOB_GONE_GLOB`, its content its own (no other file shares its blob). */
export const BLOB_GONE_MANIFEST = `${JSON.stringify({ name: 'blob-gone-lot', dialecte: { risk: { high: [BLOB_GONE_GLOB] } } })}\n`
