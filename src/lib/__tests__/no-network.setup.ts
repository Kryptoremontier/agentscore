/**
 * No unit test reaches the network (Etap 17, run B). A test that needs an answer from the indexer, a
 * registry, GitHub or OSV fakes it; a read nobody faked fails at once, the same way on a laptop, in
 * the sandbox and in CI. Before this, a forgotten fake was a real request in CI and a failed one
 * elsewhere: two different results for one test.
 */
globalThis.fetch = (async (input: unknown) => {
  let host = 'an unreadable address'
  try {
    host = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url).host
  } catch {
    // The message names no more than this.
  }
  throw new TypeError(`fetch failed: unit tests have no network (${host})`)
}) as typeof fetch
