/** The fake `gh` of a scratch world, as a process: `fake-host-main.ts <state file> <gh arguments…>`. */
import { answerHostCall } from './fake-host.ts'

const [stateFile = '', ...argv] = process.argv.slice(2)
const answer = answerHostCall({ stateFile, argv })
if ('error' in answer) {
	process.stderr.write(`${answer.error}\n`)
	process.exitCode = 1
} else process.stdout.write(answer.output)
