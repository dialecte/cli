/** The reader of the pin of the refusal of a red read against a declined file. */
import { DECLINED_RED_PIN } from './declined-red.constants.ts'

/** The refusal of a case that reads `reads`, each as `<name> of <file>`, joined with `; `. */
export function declinedRedReasonOf(reads: string): string {
	return DECLINED_RED_PIN.replace('{reads}', () => reads)
}
