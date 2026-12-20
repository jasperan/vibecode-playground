// Stands in for auth.ts: `auth()` resolves to the session of the current test world.
export const auth = async () => globalThis.__vibecodeTest.session;
export const handlers = {};
export const signIn = async () => {};
export const signOut = async () => {};
