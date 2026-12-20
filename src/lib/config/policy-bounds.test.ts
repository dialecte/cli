/** One bound against one value, and the shape of a bound. */
import { boundProblemOf, boundShapeProblemOf } from './policy-bounds.ts'

import { describe, expect, it } from 'vitest'

describe('boundProblemOf', () => {
	it.each([
		{ bound: { max: 4 }, value: 4, verdict: { verdict: 'holds' } },
		{ bound: { max: 4 }, value: 5, verdict: { verdict: 'outside', kind: 'max', limit: '4' } },
		{ bound: { min: 2 }, value: 2, verdict: { verdict: 'holds' } },
		{ bound: { min: 2 }, value: 1, verdict: { verdict: 'outside', kind: 'min', limit: '2' } },
		{ bound: { min: 2, max: 4 }, value: 3, verdict: { verdict: 'holds' } },
		{
			bound: { min: 2, max: 4 },
			value: 5,
			verdict: { verdict: 'outside', kind: 'max', limit: '4' },
		},
		{
			bound: { min: 2, max: 4 },
			value: 1,
			verdict: { verdict: 'outside', kind: 'min', limit: '2' },
		},
		{ bound: { oneOf: ['x', 'y'] }, value: 'x', verdict: { verdict: 'holds' } },
		{
			bound: { oneOf: ['x', 'y'] },
			value: 'z',
			verdict: { verdict: 'outside', kind: 'oneOf', limit: '["x","y"]' },
		},
		{ bound: { oneOf: ['x', 'y'] }, value: ['x', 'y'], verdict: { verdict: 'holds' } },
		{
			bound: { oneOf: ['x', 'y'] },
			value: ['x', 'z'],
			verdict: { verdict: 'outside', kind: 'oneOf', limit: '["x","y"]' },
		},
		{
			bound: { oneOf: [1, 2] },
			value: '1',
			verdict: { verdict: 'outside', kind: 'oneOf', limit: '[1,2]' },
		},
		{ bound: { max: 4 }, value: 'x', verdict: { verdict: 'unjudgeable', kind: 'max', limit: '4' } },
		{ bound: { min: 2 }, value: [3], verdict: { verdict: 'unjudgeable', kind: 'min', limit: '2' } },
		{
			bound: { oneOf: ['x'] },
			value: { a: 1 },
			verdict: { verdict: 'unjudgeable', kind: 'oneOf', limit: '["x"]' },
		},
	])('$bound against $value → $verdict', ({ bound, value, verdict }) => {
		expect(boundProblemOf({ bound, value })).toEqual(verdict)
	})
})

describe('boundShapeProblemOf', () => {
	it.each([
		{ bound: { max: 4 } },
		{ bound: { min: 1, max: 4 } },
		{ bound: { min: 4, max: 4 } },
		{ bound: { oneOf: ['x', 1, true] } },
	])('$bound → a bound', ({ bound }) => {
		expect(boundShapeProblemOf({ path: 'a', bound })).toBeUndefined()
	})

	it.each([
		{ bound: 'x', problem: "the bound of 'a' must be an object holding max, min or oneOf" },
		{ bound: {}, problem: "the bound of 'a' must be an object holding max, min or oneOf" },
		{ bound: { avg: 1 }, problem: "the bound of 'a' has avg: a bound holds max, min or oneOf" },
		{ bound: { max: 'x' }, problem: "the bound of 'a' has a max that is not a number" },
		{ bound: { min: 5, max: 3 }, problem: "the bound of 'a' has a min above its max" },
		{ bound: { oneOf: [] }, problem: "the bound of 'a' has an empty oneOf" },
		{
			bound: { oneOf: [{}] },
			problem: "the bound of 'a' has a oneOf item that is not a string, number or boolean",
		},
		{ bound: { oneOf: 'x' }, problem: "the bound of 'a' has a oneOf that is not a list" },
	])('$bound → $problem', ({ bound, problem }) => {
		expect(boundShapeProblemOf({ path: 'a', bound })).toBe(problem)
	})
})
