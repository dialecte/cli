/** `subjectOf`: the subject git records for a message, measured against git's own `%s`. */
import { subjectOf } from './git-subject.ts'

import { describe, expect, it } from 'vitest'

type SubjectRow = { title: string; message: string; subject: string }

describe('subjectOf', () => {
	it.each<SubjectRow>([
		{
			title: 'a two-line first paragraph and a body -> the lines joined by a space',
			message: 'feat: a\nmore\n\nbody',
			subject: 'feat: a more',
		},
		{
			title: 'trailing spaces and a tab on the lines -> only the line ends are trimmed',
			message: 'feat: a  \n  more\t\n\nbody',
			subject: 'feat: a   more',
		},
		{
			title: 'blank lines before the first paragraph -> skipped',
			message: '\n\n  \nfeat: a\nmore',
			subject: 'feat: a more',
		},
		{
			title: 'a line of spaces after the first line -> it ends the paragraph',
			message: 'feat: a\n   \nmore',
			subject: 'feat: a',
		},
		{
			title: 'CRLF line ends -> the carriage returns are trimmed',
			message: 'feat: a\r\nmore\r\n',
			subject: 'feat: a more',
		},
		{
			title: 'a leading space -> kept',
			message: '  feat: a',
			subject: '  feat: a',
		},
		{
			title: 'a leading tab on two lines -> kept, the lines joined',
			message: '\tfeat: a\n\tmore',
			subject: '\tfeat: a \tmore',
		},
		{
			title: 'a form feed alone on a line -> not git whitespace, it joins the paragraph',
			message: 'feat: a\n\f\nmore',
			subject: 'feat: a \f more',
		},
		{
			title: 'a vertical tab ending the first line -> kept',
			message: 'feat: a\v\nmore',
			subject: 'feat: a\v more',
		},
		{
			title: 'a no-break space ending a line before another -> kept',
			message: 'feat: a\u00a0\nmore',
			subject: 'feat: a\u00a0 more',
		},
		{
			title: 'a no-break space ending the message -> kept',
			message: 'feat: a\u00a0',
			subject: 'feat: a\u00a0',
		},
		{
			title: 'a vertical tab alone on the first line -> kept, the lines joined',
			message: '\v\nfeat: a',
			subject: '\v feat: a',
		},
		{
			title: 'a comment line in the first paragraph -> kept, no cleanup here',
			message: '# a comment\nfeat: a',
			subject: '# a comment feat: a',
		},
		{
			title: 'one line with a final newline -> the line',
			message: 'feat: a\n',
			subject: 'feat: a',
		},
		{ title: 'all blank lines -> empty', message: '\n \n', subject: '' },
		{ title: 'an empty message -> empty', message: '', subject: '' },
	])('$title', ({ message, subject }) => {
		expect(subjectOf(message)).toBe(subject)
	})
})
