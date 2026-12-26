import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Lightweight Node 24 hook to resolve Next.js `@/*` aliases & extensionless `.ts`/`.json` imports
module.registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier;
    if (target.startsWith("@/")) {
      target = path.join(rootDir, "src", target.slice(2));
    } else if (
      (target.startsWith("./") || target.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      target = path.resolve(parentDir, target);
    } else {
      return nextResolve(specifier, context);
    }

    const candidates = [
      target,
      `${target}.ts`,
      `${target}.tsx`,
      `${target}.json`,
      path.join(target, "index.ts"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const url = pathToFileURL(candidate).href;
        if (candidate.endsWith(".json")) {
          return { url, format: "json", shortCircuit: true };
        }
        if (candidate.endsWith(".ts") || candidate.endsWith(".tsx")) {
          return { url, format: "module-typescript", shortCircuit: true };
        }
        return { url, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      const source = fs.readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: `export default ${source};`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

await import(pathToFileURL(path.join(rootDir, "tests", "core.test.ts")).href);
