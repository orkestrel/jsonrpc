import type { Matrix, MatrixCase, MatrixSubject } from '@orkestrel/test'
import { attempt, isArray, isRecord, isString, parseJSON } from '@orkestrel/contract'
import { parseMatrix } from '@orkestrel/test'
import { readMatrix } from '@orkestrel/test/server'
import { readFileSync } from 'node:fs'
import {
	buildJSONRPCError,
	buildJSONRPCResult,
	isJSONRPCError,
	isJSONRPCErrorResponse,
	isJSONRPCId,
	isJSONRPCInvocation,
	isJSONRPCMessage,
	isJSONRPCNotification,
	isJSONRPCRequest,
	isJSONRPCResponse,
	isJSONRPCResultResponse,
	JSONRPC_INVALID_PARAMS,
	JSONRPC_INVALID_REQUEST,
	JSONRPC_METHOD_NOT_FOUND,
	JSONRPC_PARSE_ERROR,
} from '@src/core'

const MATRIX_DIRECTORY = new URL('./fixtures/matrices', import.meta.url)
const MATRIX_FILE = new URL('./fixtures/matrices/jsonrpc.md', import.meta.url)

/** Lists all container shape values admitted by the JSON-RPC matrix. */
export const JSONRPC_CONTAINERS = Object.freeze(['record', 'batch', 'non_record'] as const)

/** Lists all JSON-RPC version states admitted by the JSON-RPC matrix. */
export const JSONRPC_VERSIONS = Object.freeze(['v2', 'other', 'absent'] as const)

/** Lists all correlation id states admitted by the JSON-RPC matrix. */
export const JSONRPC_CORRELATIONS = Object.freeze(['valid', 'null', 'absent', 'invalid'] as const)

/** Lists all method states admitted by the JSON-RPC matrix. */
export const JSONRPC_METHODS = Object.freeze(['string', 'absent', 'invalid'] as const)

/** Lists all params states admitted by the JSON-RPC matrix. */
export const JSONRPC_PARAMS = Object.freeze(['absent', 'record', 'invalid'] as const)

/** Lists all result states admitted by the JSON-RPC matrix. */
export const JSONRPC_RESULTS = Object.freeze(['absent', 'defined', 'undefined_value'] as const)

/** Lists all error states admitted by the JSON-RPC matrix. */
export const JSONRPC_ERRORS = Object.freeze(['absent', 'valid', 'invalid'] as const)

/** Lists all prose-grounding pairs checked against the JSON-RPC matrix. */
export const JSONRPC_SPOKEN: ReadonlyArray<readonly [pattern: RegExp, fields: readonly string[]]> =
	Object.freeze([
		[/\bcontainer\b|\bbatch\b|\bnon-record\b/iu, ['container']],
		[/\bversion\b/iu, ['version']],
		[/\bcorrelation\b/iu, ['correlation']],
		[/\bmethod\b/iu, ['method']],
		[/\bparams\b/iu, ['params']],
		[/\bresult\b/iu, ['result']],
		[/\berror\b/iu, ['error']],
	])

/** Represents one real input sample paired with its descriptive label. */
export interface JSONRPCSample {
	readonly label: string
	readonly value: unknown
}

/** Represents the classified outcome of parsing a wire JSON-RPC payload. */
export interface JSONRPCWireClassification {
	readonly shape: 'parse_error' | 'batch' | 'single'
	readonly singleAccepted: boolean
	readonly classification: string
	readonly items: readonly MatrixSubject[]
}

/** Reads the JSON-RPC decision matrix fixture from disk. */
export function readJSONRPCMatrix(): Matrix {
	return readMatrix(MATRIX_DIRECTORY, 'jsonrpc')
}

/** Reads the raw Markdown text of the JSON-RPC decision matrix fixture. */
export function readJSONRPCMatrixText(): string {
	return readFileSync(MATRIX_FILE, 'utf8')
}

function classifyContainer(value: unknown): (typeof JSONRPC_CONTAINERS)[number] {
	if (isArray(value)) return 'batch'
	if (isRecord(value)) return 'record'
	return 'non_record'
}

function classifyVersion(
	record: Readonly<Record<string, unknown>>,
): (typeof JSONRPC_VERSIONS)[number] {
	if (!('jsonrpc' in record)) return 'absent'
	return record.jsonrpc === '2.0' ? 'v2' : 'other'
}

function classifyCorrelation(
	record: Readonly<Record<string, unknown>>,
): (typeof JSONRPC_CORRELATIONS)[number] {
	if (!('id' in record)) return 'absent'
	if (record.id === null) return 'null'
	return isJSONRPCId(record.id) ? 'valid' : 'invalid'
}

function classifyMethod(
	record: Readonly<Record<string, unknown>>,
): (typeof JSONRPC_METHODS)[number] {
	if (!('method' in record)) return 'absent'
	return isString(record.method) ? 'string' : 'invalid'
}

function classifyParams(
	record: Readonly<Record<string, unknown>>,
): (typeof JSONRPC_PARAMS)[number] {
	if (!('params' in record)) return 'absent'
	return isRecord(record.params) ? 'record' : 'invalid'
}

function classifyResult(
	record: Readonly<Record<string, unknown>>,
): (typeof JSONRPC_RESULTS)[number] {
	if (!('result' in record)) return 'absent'
	return record.result === undefined ? 'undefined_value' : 'defined'
}

function classifyError(record: Readonly<Record<string, unknown>>): (typeof JSONRPC_ERRORS)[number] {
	if (!('error' in record)) return 'absent'
	return isJSONRPCError(record.error) ? 'valid' : 'invalid'
}

/** Projects any unknown value into its flat JSON-RPC matrix subject. */
export function projectJSONRPCSubject(value: unknown): MatrixSubject {
	const container = classifyContainer(value)
	if (container !== 'record' || !isRecord(value)) {
		return {
			container,
			version: 'absent',
			correlation: 'absent',
			method: 'absent',
			params: 'absent',
			result: 'absent',
			error: 'absent',
		}
	}
	const projected = attempt(() => ({
		container,
		version: classifyVersion(value),
		correlation: classifyCorrelation(value),
		method: classifyMethod(value),
		params: classifyParams(value),
		result: classifyResult(value),
		error: classifyError(value),
	}))
	if (!projected.success) {
		return {
			container: 'non_record',
			version: 'absent',
			correlation: 'absent',
			method: 'absent',
			params: 'absent',
			result: 'absent',
			error: 'absent',
		}
	}
	return projected.value
}

/** Observes classification, family, and message acceptance through the real `@orkestrel/jsonrpc` guards. */
export function observeJSONRPCValue(value: unknown): MatrixSubject {
	const request = isJSONRPCRequest(value)
	const notification = isJSONRPCNotification(value)
	const result = isJSONRPCResultResponse(value)
	const error = isJSONRPCErrorResponse(value)
	const invocation = isJSONRPCInvocation(value)
	const response = isJSONRPCResponse(value)
	const message = isJSONRPCMessage(value)
	const arms = [request, notification, result, error].filter(Boolean).length
	if (arms > 1) {
		throw new Error('JSON-RPC arm guards accepted more than one arm for a single value')
	}
	if (invocation !== (request || notification) || response !== (result || error)) {
		throw new Error('JSON-RPC family guard disagrees with its constituent arm guards')
	}
	if (message !== (invocation || response)) {
		throw new Error('isJSONRPCMessage disagrees with invocation and response guards')
	}
	const classification = request
		? 'request'
		: notification
			? 'notification'
			: result
				? 'result'
				: error
					? 'error'
					: 'invalid'
	const family = invocation ? 'invocation' : response ? 'response' : 'neither'
	return {
		classification,
		family,
		accepted: message ? 'yes' : 'no',
	}
}

/** Builds a representative sample corpus covering all 18 JSON-RPC matrix rules and edge cases. */
export function buildJSONRPCSamples(): readonly JSONRPCSample[] {
	const error = { code: JSONRPC_METHOD_NOT_FOUND, message: 'Method not found' }
	return [
		{ label: 'batch empty array', value: [] },
		{
			label: 'batch valid request and notification',
			value: [
				{ jsonrpc: '2.0', id: 1, method: 'ping' },
				{ jsonrpc: '2.0', method: 'initialized' },
			],
		},
		{ label: 'non-record null', value: null },
		{ label: 'non-record primitive string', value: 'hello' },
		{ label: 'non-record null-prototype object', value: Object.create(null) },
		{ label: 'record missing jsonrpc version', value: { id: 1, method: 'ping' } },
		{ label: 'record wrong jsonrpc version', value: { jsonrpc: '1.0', id: 1, method: 'ping' } },
		{
			label: 'hybrid method with defined result',
			value: { jsonrpc: '2.0', id: 1, method: 'ping', result: null },
		},
		{
			label: 'hybrid method with undefined result',
			value: { jsonrpc: '2.0', id: 1, method: 'ping', result: undefined },
		},
		{
			label: 'hybrid method with valid error',
			value: { jsonrpc: '2.0', id: 1, method: 'ping', error },
		},
		{
			label: 'hybrid method with invalid error',
			value: { jsonrpc: '2.0', id: 1, method: 'ping', error: { code: 1.5 } },
		},
		{
			label: 'response with both defined result and valid error',
			value: { jsonrpc: '2.0', id: 1, result: 'ok', error },
		},
		{
			label: 'invocation with non-string method',
			value: { jsonrpc: '2.0', id: 1, method: 42 },
		},
		{
			label: 'request with positional array params',
			value: { jsonrpc: '2.0', id: 1, method: 'sum', params: [1, 2] },
		},
		{
			label: 'notification with positional array params',
			value: { jsonrpc: '2.0', method: 'log', params: ['ready'] },
		},
		{
			label: 'invocation with null id',
			value: { jsonrpc: '2.0', id: null, method: 'ping' },
		},
		{
			label: 'invocation with fractional id',
			value: { jsonrpc: '2.0', id: 1.5, method: 'ping' },
		},
		{
			label: 'valid request without params',
			value: { jsonrpc: '2.0', id: 1, method: 'initialize' },
		},
		{
			label: 'valid request with record params and string id',
			value: { jsonrpc: '2.0', id: 'req-1', method: 'sum', params: { a: 1, b: 2 } },
		},
		{
			label: 'valid notification without params',
			value: { jsonrpc: '2.0', method: 'initialized' },
		},
		{
			label: 'valid notification with record params',
			value: { jsonrpc: '2.0', method: 'progress', params: { step: 1 } },
		},
		{
			label: 'builder result with undefined result',
			value: buildJSONRPCResult(1, undefined),
		},
		{
			label: 'result response missing id',
			value: { jsonrpc: '2.0', result: { ok: true } },
		},
		{
			label: 'result response with null id',
			value: { jsonrpc: '2.0', id: null, result: { ok: true } },
		},
		{
			label: 'builder result with fractional id',
			value: buildJSONRPCResult(1.5, null),
		},
		{
			label: 'builder valid result with null value',
			value: buildJSONRPCResult('req-2', null),
		},
		{
			label: 'builder valid result with integer zero id',
			value: buildJSONRPCResult(0, { capabilities: {} }),
		},
		{
			label: 'error response with invalid error object',
			value: { jsonrpc: '2.0', id: 1, error: { code: 1.5, message: 'bad' } },
		},
		{
			label: 'error response missing id',
			value: { jsonrpc: '2.0', error },
		},
		{
			label: 'error response with invalid id',
			value: { jsonrpc: '2.0', id: true, error },
		},
		{
			label: 'builder valid error with null id',
			value: buildJSONRPCError(null, JSONRPC_PARSE_ERROR, 'Parse error'),
		},
		{
			label: 'builder valid error with string id and data',
			value: buildJSONRPCError('req-3', JSONRPC_INVALID_PARAMS, 'Invalid params', { field: 'x' }),
		},
		{
			label: 'empty v2 envelope without method, result, or error',
			value: { jsonrpc: '2.0', id: 1 },
		},
		{
			label: 'wire parsed invalid request envelope',
			value: parseJSON('{"jsonrpc":"2.0","id":1,"method":"ping","params":[1,2]}'),
		},
		{
			label: 'builder invalid request error envelope',
			value: buildJSONRPCError(null, JSONRPC_INVALID_REQUEST, 'Invalid Request'),
		},
	]
}

/** Collects observed MatrixCase records from real samples and deduplicates them. */
export function collectJSONRPCCases(): readonly MatrixCase[] {
	return buildJSONRPCSamples().map(({ label, value }) => ({
		label,
		subject: projectJSONRPCSubject(value),
		observed: observeJSONRPCValue(value),
	}))
}

/** Builds all 2,916 synthetic subjects across every JSON-RPC condition axis. */
export function buildJSONRPCCartesianSubjects(): readonly MatrixSubject[] {
	return JSONRPC_CONTAINERS.flatMap((container) =>
		JSONRPC_VERSIONS.flatMap((version) =>
			JSONRPC_CORRELATIONS.flatMap((correlation) =>
				JSONRPC_METHODS.flatMap((method) =>
					JSONRPC_PARAMS.flatMap((params) =>
						JSONRPC_RESULTS.flatMap((result) =>
							JSONRPC_ERRORS.map((error) => ({
								container,
								version,
								correlation,
								method,
								params,
								result,
								error,
							})),
						),
					),
				),
			),
		),
	)
}

/** Parses raw JSON-RPC wire text and classifies parse errors, batches, and single envelopes. */
export function parseJSONRPCWire(payload: string): JSONRPCWireClassification {
	const parsed = parseJSON(payload)
	if (parsed === undefined) {
		const errorEnvelope = buildJSONRPCError(null, JSONRPC_PARSE_ERROR, 'Parse error')
		const observed = observeJSONRPCValue(errorEnvelope)
		return {
			shape: 'parse_error',
			singleAccepted: false,
			classification: String(observed.classification),
			items: [observed],
		}
	}
	if (isArray(parsed)) {
		return {
			shape: 'batch',
			singleAccepted: isJSONRPCMessage(parsed),
			classification: 'invalid',
			items: parsed.map((entry) => observeJSONRPCValue(entry)),
		}
	}
	const observed = observeJSONRPCValue(parsed)
	return {
		shape: 'single',
		singleAccepted: isJSONRPCMessage(parsed),
		classification: String(observed.classification),
		items: [observed],
	}
}

/** Builds a mutated matrix copy for planted-fault negative controls. */
export function buildJSONRPCPlantedFault(
	fault: 'conflict' | 'dropped_row' | 'ungrounded_prose',
): Matrix {
	const text = readJSONRPCMatrixText()
	if (fault === 'conflict') {
		return parseMatrix(
			'jsonrpc',
			`${text}| jsonrpc-99 | record | v2 | valid | string | absent | absent | absent | invalid | neither | no | Conflicting duplicate request rule. | holds | |\n`,
		)
	}
	if (fault === 'dropped_row') {
		return parseMatrix(
			'jsonrpc',
			text
				.split(/\r?\n/u)
				.filter((line) => !line.startsWith('| jsonrpc-10 '))
				.join('\n'),
		)
	}
	return parseMatrix(
		'jsonrpc',
		`${text}| jsonrpc-99 | batch | | | | | | | invalid | neither | no | Mentions version without checking it. | holds | |\n`,
	)
}
