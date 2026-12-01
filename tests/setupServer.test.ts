import { describe, expect, it } from 'vitest'
import {
	buildJSONRPCCartesianSubjects,
	buildJSONRPCPlantedFault,
	buildJSONRPCSamples,
	collectJSONRPCCases,
	JSONRPC_CONTAINERS,
	JSONRPC_CORRELATIONS,
	JSONRPC_ERRORS,
	JSONRPC_METHODS,
	JSONRPC_PARAMS,
	JSONRPC_RESULTS,
	JSONRPC_SPOKEN,
	JSONRPC_VERSIONS,
	observeJSONRPCValue,
	parseJSONRPCWire,
	projectJSONRPCSubject,
	readJSONRPCMatrix,
	readJSONRPCMatrixText,
} from './setupServer.js'

describe('JSON-RPC matrix loader and catalogs', () => {
	it('reads the jsonrpc matrix fixture with all 18 rows and zero parse findings', () => {
		const matrix = readJSONRPCMatrix()

		expect(matrix.scope).toBe('jsonrpc')
		expect(matrix.findings).toEqual([])
		expect(matrix.rows).toHaveLength(18)
		expect(readJSONRPCMatrixText()).toContain('# JSON-RPC')
	})

	it('declares distinct catalog members and spoken grounding pairs', () => {
		expect(JSONRPC_CONTAINERS).toEqual(['record', 'batch', 'non_record'])
		expect(JSONRPC_VERSIONS).toEqual(['v2', 'other', 'absent'])
		expect(JSONRPC_CORRELATIONS).toEqual(['valid', 'null', 'absent', 'invalid'])
		expect(JSONRPC_METHODS).toEqual(['string', 'absent', 'invalid'])
		expect(JSONRPC_PARAMS).toEqual(['absent', 'record', 'invalid'])
		expect(JSONRPC_RESULTS).toEqual(['absent', 'defined', 'undefined_value'])
		expect(JSONRPC_ERRORS).toEqual(['absent', 'valid', 'invalid'])
		expect(JSONRPC_SPOKEN).toHaveLength(7)
	})

	it('enumerates the full 2,916-row Cartesian subject space', () => {
		const subjects = buildJSONRPCCartesianSubjects()

		expect(subjects).toHaveLength(3 * 3 * 4 * 3 * 3 * 3 * 3)
	})
})

describe('projectJSONRPCSubject and observeJSONRPCValue', () => {
	it('projects batch arrays, primitives, and record envelopes to distinct subjects', () => {
		expect(projectJSONRPCSubject([{ jsonrpc: '2.0', id: 1, method: 'ping' }])).toEqual({
			container: 'batch',
			version: 'absent',
			correlation: 'absent',
			method: 'absent',
			params: 'absent',
			result: 'absent',
			error: 'absent',
		})
		expect(projectJSONRPCSubject(42)).toEqual({
			container: 'non_record',
			version: 'absent',
			correlation: 'absent',
			method: 'absent',
			params: 'absent',
			result: 'absent',
			error: 'absent',
		})
		expect(
			projectJSONRPCSubject({ jsonrpc: '2.0', id: 'req-1', method: 'sum', params: { a: 1 } }),
		).toEqual({
			container: 'record',
			version: 'v2',
			correlation: 'valid',
			method: 'string',
			params: 'record',
			result: 'absent',
			error: 'absent',
		})
	})

	it('observes request, notification, result, error, and invalid outcomes', () => {
		expect(observeJSONRPCValue({ jsonrpc: '2.0', id: 1, method: 'ping' })).toEqual({
			classification: 'request',
			family: 'invocation',
			accepted: 'yes',
		})
		expect(observeJSONRPCValue({ jsonrpc: '2.0', method: 'log' })).toEqual({
			classification: 'notification',
			family: 'invocation',
			accepted: 'yes',
		})
		expect(observeJSONRPCValue({ jsonrpc: '2.0', id: 1, result: null })).toEqual({
			classification: 'result',
			family: 'response',
			accepted: 'yes',
		})
		expect(
			observeJSONRPCValue({
				jsonrpc: '2.0',
				id: null,
				error: { code: -32700, message: 'Parse error' },
			}),
		).toEqual({
			classification: 'error',
			family: 'response',
			accepted: 'yes',
		})
		expect(observeJSONRPCValue([{ jsonrpc: '2.0', id: 1, method: 'ping' }])).toEqual({
			classification: 'invalid',
			family: 'neither',
			accepted: 'no',
		})
	})

	it('builds samples, cases, wire classifications, and planted fault copies', () => {
		expect(buildJSONRPCSamples().length).toBeGreaterThanOrEqual(30)
		expect(collectJSONRPCCases().length).toBe(buildJSONRPCSamples().length)
		expect(parseJSONRPCWire('{"jsonrpc":"2.0","id":1,"method":"ping"}')).toEqual({
			shape: 'single',
			singleAccepted: true,
			classification: 'request',
			items: [{ classification: 'request', family: 'invocation', accepted: 'yes' }],
		})
		expect(parseJSONRPCWire('[{"jsonrpc":"2.0","method":"log"},{}]')).toEqual({
			shape: 'batch',
			singleAccepted: false,
			classification: 'invalid',
			items: [
				{ classification: 'notification', family: 'invocation', accepted: 'yes' },
				{ classification: 'invalid', family: 'neither', accepted: 'no' },
			],
		})
		expect(parseJSONRPCWire('{bad')).toEqual({
			shape: 'parse_error',
			singleAccepted: false,
			classification: 'error',
			items: [{ classification: 'error', family: 'response', accepted: 'yes' }],
		})
		expect(buildJSONRPCPlantedFault('dropped_row').rows).toHaveLength(17)
		expect(buildJSONRPCPlantedFault('conflict').rows).toHaveLength(19)
		expect(buildJSONRPCPlantedFault('ungrounded_prose').rows).toHaveLength(19)
	})
})
