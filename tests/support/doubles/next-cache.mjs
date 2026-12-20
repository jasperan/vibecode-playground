// Stands in for next/cache, which only works inside the Next.js runtime. Records the paths.
export const revalidatePath = (path) => {
  globalThis.__vibecodeTest.revalidated.push(path);
};
export const revalidateTag = () => {};
