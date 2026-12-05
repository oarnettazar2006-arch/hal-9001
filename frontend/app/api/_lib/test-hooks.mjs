// Shared by the relay tests (node --test): loads route handlers and the API client
// outside Next.js. "next/server" becomes a stub whose connection() resolves at once,
// and a relative import without an extension resolves to its ".ts" file.
// Call registerTsHooks() before the dynamic imports, then deregister() after them.
import { randomBytes } from "node:crypto";
import { registerHooks } from "node:module";

export function registerTsHooks() {
  return registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "next/server") {
        return { url: "data:text/javascript,export async function connection() {}", shortCircuit: true };
      }
      if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(specifier + ".ts", context);
      return next(specifier, context);
    },
  });
}

// A session secret drawn for this test run only: no secret-like literal in the repository.
export function testSecret() {
  return randomBytes(24).toString("base64url");
}
