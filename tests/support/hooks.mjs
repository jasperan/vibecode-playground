// Module hooks for the test suite. They let `node --test` import the app's TypeScript:
//   - resolve the `@/` alias and extensionless relative imports the way tsconfig does,
//   - transpile .ts/.tsx with the `typescript` package the repo already depends on,
//   - swap chosen modules (database client, Auth.js, next/cache) for the doubles in ./doubles.
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

let root = "";
// Keyed by a project-relative path ("lib/db.ts") or a bare specifier ("next/cache").
let doubles = new Map();

export function initialize(data) {
  root = data.root;
  doubles = new Map(Object.entries(data.doubles));
}

const SUFFIXES = ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx", "/index.js"];

function probe(base) {
  for (const suffix of SUFFIXES) {
    const file = base + suffix;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (doubles.has(specifier)) return { url: doubles.get(specifier), shortCircuit: true };

  const parent = context.parentURL ?? "";
  let base = null;
  if (specifier.startsWith("@/")) {
    base = path.join(root, specifier.slice(2));
  } else if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    parent.startsWith("file:") &&
    !parent.includes("/node_modules/")
  ) {
    base = path.resolve(path.dirname(fileURLToPath(parent)), specifier);
  }
  const file = base && probe(base);
  if (file) {
    const relative = path.relative(root, file);
    if (doubles.has(relative)) return { url: doubles.get(relative), shortCircuit: true };
    return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.tsx?$/.test(url) && !url.includes("/node_modules/")) {
    const fileName = fileURLToPath(url);
    const { outputText } = ts.transpileModule(await readFile(fileName, "utf8"), {
      fileName,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        isolatedModules: true,
      },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
