/**
 * The header our own callers send so a gate call is not counted as one from outside
 * (lib/gate-calls.ts, stats `gateCalls7d`): the /gate page's own reads, the harness, the example
 * capture. On its own, so a browser component can name it without the counter's server code.
 */
export const INTERNAL_HEADER_NAME = 'x-agentscore-internal'
