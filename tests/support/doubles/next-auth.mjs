// Stands in for next-auth when auth.ts itself is under test: keeps the config auth.ts passes in.
export default function NextAuth(config) {
  globalThis.__vibecodeTest.nextAuthConfig = config;
  return { auth: async () => globalThis.__vibecodeTest.session, handlers: {}, signIn: async () => {}, signOut: async () => {} };
}
