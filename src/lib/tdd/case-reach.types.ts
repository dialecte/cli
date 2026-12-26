import type ts from 'typescript'

/** A case's place among the cases reported at one location, and how many there are. */
export type CaseRow = { index: number; count: number }

/** The parts of a test file one case reaches, collected as they are found. */
export type CaseReachWalk = {
	/** The case's own test call. */
	call: ts.CallExpression
	/** The suite calls around it. */
	suites: readonly ts.CallExpression[]
	/** Every test call of the file. */
	testCalls: readonly ts.CallExpression[]
	/** The constant holding the case's own table, when the case takes one element of it. */
	ownTable: ts.VariableDeclaration | undefined
	/** Takes a part the case reaches. */
	reach: (node: ts.Node) => void
}

/** The case's own table read by element: that element, what stands for it in the call, and the constant holding it. */
export type OwnRow = {
	table: ts.Expression
	element: ts.Expression
	declaration: ts.VariableDeclaration | undefined
}

/** What a loop head or a callback parameter takes its values from, and the loop or function that binds it. */
export type Feed = { owner: ts.Node; parts: readonly ts.Expression[] }
