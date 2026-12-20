// Stands in for lib/db.ts: forwards every property to the fake client of the current test world.
export const db = new Proxy({}, { get: (_target, prop) => globalThis.__vibecodeTest.db[prop] });
