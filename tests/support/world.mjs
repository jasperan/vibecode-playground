// A seeded two-user world for the tests: Alice owns two playgrounds, Mallory one.
// `createWorld()` installs it where the doubles in ./doubles read it, and returns it.
import { createFakeDb } from "./fake-db.mjs";

export const ALICE = "user-alice";
export const MALLORY = "user-mallory";
export const ALICE_PLAYGROUND = "pg-alice";
export const ALICE_SECOND_PLAYGROUND = "pg-alice-2";
export const MALLORY_PLAYGROUND = "pg-mallory";

export const ALICE_FILES = JSON.stringify({ folderName: "alice-app", items: [{ filename: "index", fileExtension: "ts", content: "ALICE-SECRET-CODE" }] });
export const MALLORY_FILES = JSON.stringify({ folderName: "mallory-app", items: [{ filename: "index", fileExtension: "ts", content: "MALLORY-CODE" }] });

const seed = () => ({
  user: [
    { id: ALICE, name: "Alice", email: "alice@example.com", image: null },
    { id: MALLORY, name: "Mallory", email: "mallory@example.com", image: null },
  ],
  account: [
    { id: "acc-alice", userId: ALICE, type: "oauth", provider: "github", providerAccountId: "gh-alice", accessToken: "ALICE-ACCESS-TOKEN", refreshToken: "ALICE-REFRESH-TOKEN", idToken: "ALICE-ID-TOKEN" },
    { id: "acc-mallory", userId: MALLORY, type: "oauth", provider: "github", providerAccountId: "gh-mallory", accessToken: "MALLORY-ACCESS-TOKEN", refreshToken: "MALLORY-REFRESH-TOKEN", idToken: "MALLORY-ID-TOKEN" },
  ],
  playground: [
    { id: ALICE_PLAYGROUND, title: "Alice app", description: "alice description", template: "REACT", userId: ALICE },
    { id: ALICE_SECOND_PLAYGROUND, title: "Alice api", description: "alice api", template: "EXPRESS", userId: ALICE },
    { id: MALLORY_PLAYGROUND, title: "Mallory app", description: "mallory description", template: "NEXTJS", userId: MALLORY },
  ],
  templateFile: [
    { id: "tf-alice", playgroundId: ALICE_PLAYGROUND, content: ALICE_FILES },
    { id: "tf-mallory", playgroundId: MALLORY_PLAYGROUND, content: MALLORY_FILES },
  ],
  starMark: [
    { id: "sm-alice", userId: ALICE, playgroundId: ALICE_PLAYGROUND, isMarked: true },
    { id: "sm-mallory", userId: MALLORY, playgroundId: MALLORY_PLAYGROUND, isMarked: true },
  ],
});

export function createWorld() {
  const world = {
    db: createFakeDb(seed()),
    session: null,
    revalidated: [],
    nextAuthConfig: null,
    signInAs(id, extra = {}) {
      world.session = { user: { id, name: id, email: `${id}@example.com`, image: null, ...extra }, expires: "2099-01-01T00:00:00.000Z" };
    },
    signOut() {
      world.session = null;
    },
  };
  globalThis.__vibecodeTest = world;
  return world;
}

// Runs an action and reports what it did without caring whether it resolved or threw:
// authorization failures may legitimately be either, as long as nothing leaks or changes.
export async function settle(run) {
  try {
    return { ok: true, value: await run(), error: undefined };
  } catch (error) {
    return { ok: false, value: undefined, error };
  }
}
