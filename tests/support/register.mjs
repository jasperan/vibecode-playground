// `import { installDoubles } from "./support/register.mjs"` at the top of a test file, call it,
// then load the code under test with `await import(...)`: static imports run before the hooks exist.
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = import.meta.dirname;
export const ROOT = path.resolve(here, "../..");

// double name -> the module it replaces, and the file that replaces it.
const DOUBLES = {
  db: { replaces: "lib/db.ts", file: "doubles/db.mjs" },
  auth: { replaces: "auth.ts", file: "doubles/auth.mjs" },
  nextCache: { replaces: "next/cache", file: "doubles/next-cache.mjs" },
  nextAuth: { replaces: "next-auth", file: "doubles/next-auth.mjs" },
  prismaAdapter: { replaces: "@auth/prisma-adapter", file: "doubles/prisma-adapter.mjs" },
};

export function installDoubles(names) {
  const doubles = {};
  for (const name of names) {
    const entry = DOUBLES[name];
    if (!entry) throw new Error(`unknown double: ${name}`);
    doubles[entry.replaces] = pathToFileURL(path.join(here, entry.file)).href;
  }
  register("./hooks.mjs", { parentURL: import.meta.url, data: { root: ROOT, doubles } });
}
