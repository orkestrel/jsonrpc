# JSON-RPC

How `@orkestrel/jsonrpc` classifies and validates single values, envelopes, and batch payloads against JSON-RPC 2.0 rules.

## Reading

- Each row evaluates a candidate value's `container`, `version`, `correlation`, `method`, `params`, `result`, and `error` state.
- A blank condition cell imposes no check; `|` matches any listed scalar; `not` excludes one scalar.
- Every matching row concludes `classification` (`request`, `notification`, `result`, `error`, or `invalid`), `family` (`invocation`, `response`, or `neither`), and `accepted` (`yes` or `no`).
- All rows hold against today's implementation with zero pairwise conflicts.

## Axes

| column         | part      | from                                                                           |
| -------------- | --------- | ------------------------------------------------------------------------------ |
| container      | condition | Input container shape: `record`, `batch`, or `non_record`                      |
| version        | condition | Envelope `jsonrpc` member: `v2`, `other`, or `absent`                          |
| correlation    | condition | Envelope `id` member: `valid`, `null`, `absent`, or `invalid`                  |
| method         | condition | Envelope `method` member: `string`, `absent`, or `invalid`                     |
| params         | condition | Envelope `params` member: `absent`, `record`, or `invalid`                     |
| result         | condition | Envelope `result` member: `absent`, `defined`, or `undefined_value`            |
| error          | condition | Envelope `error` member: `absent`, `valid`, or `invalid`                       |
| classification | outcome   | Arm classification: `request`, `notification`, `result`, `error`, or `invalid` |
| family         | outcome   | Message family: `invocation`, `response`, or `neither`                         |
| accepted       | outcome   | Whether `isJSONRPCMessage` accepts the value: `yes` or `no`                    |

## Rules

| id         | container  | version         | correlation               | method            | params           | result                     | error            | classification | family     | accepted | why                                                                                                 | state | today |
| ---------- | ---------- | --------------- | ------------------------- | ----------------- | ---------------- | -------------------------- | ---------------- | -------------- | ---------- | -------- | --------------------------------------------------------------------------------------------------- | ----- | ----- |
| jsonrpc-1  | batch      |                 |                           |                   |                  |                            |                  | invalid        | neither    | no       | Single-message container guards refuse batch arrays.                                                | holds |       |
| jsonrpc-2  | non_record |                 |                           |                   |                  |                            |                  | invalid        | neither    | no       | Guards refuse non-record container values including primitives and null.                            | holds |       |
| jsonrpc-3  | record     | other \| absent |                           |                   |                  |                            |                  | invalid        | neither    | no       | Every JSON-RPC envelope requires container record and version v2.                                   | holds |       |
| jsonrpc-4  | record     | v2              |                           | string \| invalid |                  | defined \| undefined_value |                  | invalid        | neither    | no       | An invocation carrying method cannot also carry a result member.                                    | holds |       |
| jsonrpc-5  | record     | v2              |                           | string \| invalid |                  | absent                     | valid \| invalid | invalid        | neither    | no       | An invocation carrying method cannot also carry an error member without result.                     | holds |       |
| jsonrpc-6  | record     | v2              |                           | absent            |                  | defined \| undefined_value | valid \| invalid | invalid        | neither    | no       | A response cannot carry both result and error members when method is absent.                        | holds |       |
| jsonrpc-7  | record     | v2              |                           | invalid           |                  | absent                     | absent           | invalid        | neither    | no       | An invocation method member must be a string.                                                       | holds |       |
| jsonrpc-8  | record     | v2              |                           | string            | invalid          | absent                     | absent           | invalid        | neither    | no       | By-name params must be a plain record when present on an invocation.                                | holds |       |
| jsonrpc-9  | record     | v2              | null \| invalid           | string            | absent \| record | absent                     | absent           | invalid        | neither    | no       | Requests require a string or integer correlation id, refusing null and invalid values.              | holds |       |
| jsonrpc-10 | record     | v2              | valid                     | string            | absent \| record | absent                     | absent           | request        | invocation | yes      | A v2 record with valid correlation id, string method, and record or absent params is request.       | holds |       |
| jsonrpc-11 | record     | v2              | absent                    | string            | absent \| record | absent                     | absent           | notification   | invocation | yes      | A v2 record with absent correlation id, string method, and record or absent params is notification. | holds |       |
| jsonrpc-12 | record     | v2              |                           | absent            |                  | undefined_value            | absent           | invalid        | neither    | no       | A result response cannot carry an undefined result value.                                           | holds |       |
| jsonrpc-13 | record     | v2              | absent \| null \| invalid | absent            |                  | defined                    | absent           | invalid        | neither    | no       | A result response requires a valid string or integer correlation id.                                | holds |       |
| jsonrpc-14 | record     | v2              | valid                     | absent            |                  | defined                    | absent           | result         | response   | yes      | A v2 record with valid correlation id and defined result and no method or error is result.          | holds |       |
| jsonrpc-15 | record     | v2              |                           | absent            |                  | absent                     | invalid          | invalid        | neither    | no       | An error response requires a valid error object with integer code and string message.               | holds |       |
| jsonrpc-16 | record     | v2              | absent \| invalid         | absent            |                  | absent                     | valid            | invalid        | neither    | no       | An error response requires a valid correlation id or null.                                          | holds |       |
| jsonrpc-17 | record     | v2              | valid \| null             | absent            |                  | absent                     | valid            | error          | response   | yes      | A v2 record with valid or null correlation id and valid error and no method or result is error.     | holds |       |
| jsonrpc-18 | record     | v2              |                           | absent            |                  | absent                     | absent           | invalid        | neither    | no       | A v2 record with absent method, absent result, and absent error is invalid.                         | holds |       |
