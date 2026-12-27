/**
 * The `guards` step of this package's gate hook (`dialecte.gate.hook` in package.json): the test files whose head
 * comment holds a `@guard` line, run with `vitest run`, each failed one named at the end of the output.
 */
import { runGuardTests } from './lib/gate/guard-tests.ts'
import { childLinesOf, printRelayed } from './lib/print/relayed.ts'

const run = runGuardTests({ root: process.cwd() })
// vitest's own output and the red lines, relayed line by line
printRelayed({ stream: 'stdout', lines: childLinesOf(run.output.replace(/\r?\n$/, '')) })
process.exitCode = run.exitCode
