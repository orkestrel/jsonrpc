import {
	appendMatrixConflict,
	buildMatrixSubjects,
	dropMatrixRow,
	filterMatrixDistinct,
	renderMatrixFindings,
	replaceMatrixWhy,
	resolveMatrix,
	scanMatrix,
	scanMatrixCases,
	scanMatrixIdle,
	scanMatrixSilent,
	scanMatrixSpoken,
	scanMatrixUnlisted,
	traceMatrix,
} from '@orkestrel/test'
import {
	buildJSONRPCError,
	buildJSONRPCResult,
	isJSONRPCMessage,
	JSONRPC_INVALID_REQUEST,
	JSONRPC_METHOD_NOT_FOUND,
	JSONRPC_PARSE_ERROR,
} from '@src/core'
import { describe, expect, it } from 'vitest'
import {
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
} from '../../setupServer.js'

describe('JSON-RPC decision matrix proofs', () => {
	it('passes structural validation and has zero pairwise conflicts across ruled and today', () => {
		const matrix = readJSONRPCMatrix()
		const findings = scanMatrix(matrix)

		expect(renderMatrixFindings(findings)).toBe('')
		expect(findings).toEqual([])
	})

	it('covers every declared value on every condition axis', () => {
		const matrix = readJSONRPCMatrix()
		const findings = [
			...scanMatrixUnlisted(matrix, 'container', [...JSONRPC_CONTAINERS]),
			...scanMatrixUnlisted(matrix, 'version', [...JSONRPC_VERSIONS]),
			...scanMatrixUnlisted(matrix, 'correlation', [...JSONRPC_CORRELATIONS]),
			...scanMatrixUnlisted(matrix, 'method', [...JSONRPC_METHODS]),
			...scanMatrixUnlisted(matrix, 'params', [...JSONRPC_PARAMS]),
			...scanMatrixUnlisted(matrix, 'result', [...JSONRPC_RESULTS]),
			...scanMatrixUnlisted(matrix, 'error', [...JSONRPC_ERRORS]),
		]

		expect(renderMatrixFindings(findings)).toBe('')
		expect(findings).toEqual([])
	})

	it('grounds every prose concept in matching condition checks', () => {
		const matrix = readJSONRPCMatrix()
		const findings = scanMatrixSpoken(matrix, JSONRPC_SPOKEN)

		expect(renderMatrixFindings(findings)).toBe('')
		expect(findings).toEqual([])
	})

	it('reaches every rule row and leaves zero silent or disagreed real cases', () => {
		const matrix = readJSONRPCMatrix()
		const cases = filterMatrixDistinct(collectJSONRPCCases())
		const subjects = cases.map((entry) => entry.subject)

		expect(renderMatrixFindings(scanMatrixIdle(matrix, subjects, 'today'))).toBe('')
		expect(
			renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'classification', 'today')),
		).toBe('')
		expect(renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'family', 'today'))).toBe('')
		expect(renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'accepted', 'today'))).toBe('')
		expect(renderMatrixFindings(scanMatrixCases(matrix, cases, 'today'))).toBe('')
		expect(renderMatrixFindings(scanMatrixCases(matrix, cases, 'ruled'))).toBe('')
	})

	it('traces every combination of the 2,916-cell Cartesian space deterministically without gaps', () => {
		const matrix = readJSONRPCMatrix()
		const subjects = buildMatrixSubjects({
			container: JSONRPC_CONTAINERS,
			version: JSONRPC_VERSIONS,
			correlation: JSONRPC_CORRELATIONS,
			method: JSONRPC_METHODS,
			params: JSONRPC_PARAMS,
			result: JSONRPC_RESULTS,
			error: JSONRPC_ERRORS,
		})

		expect(
			renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'classification', 'today')),
		).toBe('')
		expect(renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'family', 'today'))).toBe('')
		expect(renderMatrixFindings(scanMatrixSilent(matrix, subjects, 'accepted', 'today'))).toBe('')
		const defects = subjects.flatMap((subject) => {
			const trace = traceMatrix(matrix, subject, 'today')
			return trace.matched.length === 1 && trace.unread.length === 0 && trace.conflicts.length === 0
				? []
				: [trace]
		})
		expect(defects).toEqual([])
	})

	it('matches matrix rules across parsed wire payloads, batch arrays, and builder round trips', () => {
		const matrix = readJSONRPCMatrix()
		const payloads = [
			'{"jsonrpc":"2.0","id":1,"method":"ping","params":{"ok":true}}',
			'{"jsonrpc":"2.0","method":"initialized"}',
			'{"jsonrpc":"2.0","id":1,"result":[1,2]}',
			'{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}',
			'[{"jsonrpc":"2.0","id":1,"method":"ping"},{"jsonrpc":"2.0","method":"log"},{}]',
			'[]',
			'42',
			'{',
		]
		const mismatches = payloads.flatMap((payload) => {
			const wire = parseJSONRPCWire(payload)
			const rawValue: unknown =
				wire.shape === 'parse_error'
					? buildJSONRPCError(null, JSONRPC_PARSE_ERROR, 'Parse error')
					: JSON.parse(payload)
			const resolved = resolveMatrix(matrix, projectJSONRPCSubject(rawValue), 'today')
			const expectedAccepted =
				wire.shape === 'parse_error' ? 'yes' : wire.singleAccepted ? 'yes' : 'no'
			return resolved.classification === wire.classification &&
				resolved.accepted === expectedAccepted
				? []
				: [{ payload, wire, resolved }]
		})
		expect(mismatches).toEqual([])

		const built = [
			buildJSONRPCResult('id-1', { ready: true }),
			buildJSONRPCResult(1.5, null),
			buildJSONRPCResult(2, undefined),
			buildJSONRPCError(null, JSONRPC_INVALID_REQUEST, 'Invalid Request'),
			buildJSONRPCError('id-2', JSONRPC_METHOD_NOT_FOUND, 'Method not found', { method: 'x' }),
		]
		for (const envelope of built) {
			const resolved = resolveMatrix(matrix, projectJSONRPCSubject(envelope), 'today')
			expect(resolved).toEqual(observeJSONRPCValue(envelope))
			expect(resolved.accepted === 'yes').toBe(isJSONRPCMessage(envelope))
		}
	})
})

describe('JSON-RPC matrix planted negative controls', () => {
	it('catches a planted pairwise conflict through scanMatrix', () => {
		const matrix = appendMatrixConflict(
			readJSONRPCMatrix(),
			'jsonrpc-10',
			'classification',
			'invalid',
		)
		const findings = scanMatrix(matrix)

		expect(findings.some((finding) => finding.rule === 'conflict')).toBe(true)
	})

	it('catches a dropped rule row through scanMatrixSilent and scanMatrixCases', () => {
		const matrix = dropMatrixRow(readJSONRPCMatrix(), 'jsonrpc-10')
		const cases = collectJSONRPCCases()
		const subjects = cases.map((entry) => entry.subject)

		expect(scanMatrixSilent(matrix, subjects, 'classification', 'today').length).toBeGreaterThan(0)
		expect(scanMatrixCases(matrix, cases, 'today').length).toBeGreaterThan(0)
	})

	it('catches a missing catalog value through scanMatrixUnlisted', () => {
		const matrix = readJSONRPCMatrix()
		const findings = scanMatrixUnlisted(matrix, 'container', [...JSONRPC_CONTAINERS, 'stream'])

		expect(findings).toEqual([
			{ id: 'stream', rule: 'column', detail: 'no row names it as a container' },
		])
	})

	it('catches an unreached active row through scanMatrixIdle', () => {
		const matrix = readJSONRPCMatrix()
		const subset = collectJSONRPCCases()
			.filter((entry) => entry.observed.classification === 'request')
			.map((entry) => entry.subject)

		expect(scanMatrixIdle(matrix, subset, 'today').length).toBeGreaterThan(0)
	})

	it('catches ungrounded prose concepts through scanMatrixSpoken', () => {
		const matrix = replaceMatrixWhy(
			readJSONRPCMatrix(),
			'jsonrpc-1',
			'Mentions version without checking it.',
		)
		const findings = scanMatrixSpoken(matrix, JSONRPC_SPOKEN)

		expect(
			findings.some((finding) => finding.id === 'jsonrpc-1' && finding.rule === 'condition'),
		).toBe(true)
	})
})
