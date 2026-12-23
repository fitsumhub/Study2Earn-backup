/**
 * Test-only module hook: replaces the TanStack Start runtime with a tiny stand-in, so server
 * functions can be called directly in Node with a chosen request (and therefore a chosen session).
 *
 * It also lets the request validator used by `apiRun` handlers pass everything through. Every call
 * then reaches the permission check, whatever it sends: a guard that only holds for well-formed
 * input would show up as something other than 401/403.
 */
const START = `
export function createServerFn() {
  let validator = null;
  const builder = {
    validator(v) { validator = v; return builder; },
    inputValidator(v) { validator = v; return builder; },
    middleware() { return builder; },
    handler(h) {
      return async (args = {}) => {
        let data = args.data;
        if (validator) data = typeof validator === "function" ? validator(data) : validator.parse(data);
        return h({ data, context: {} });
      };
    },
  };
  return builder;
}
`;
const SERVER = `
export function getRequest() { return globalThis.__testRequest; }
export function getCookie() { return undefined; }
export function setCookie() {}
export function deleteCookie() {}
`;
const url = (code) => "data:text/javascript," + encodeURIComponent(code);

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "./envelope.server" && context.parentURL?.endsWith("/wrap.server.ts")) {
    const real = new URL("./envelope.server.ts", context.parentURL).href;
    return {
      url: url(
        `export { toFailure } from ${JSON.stringify(real)}; export const parse = (_s, d) => d;`,
      ),
      shortCircuit: true,
    };
  }
  if (specifier === "@tanstack/react-start") return { url: url(START), shortCircuit: true };
  if (specifier === "@tanstack/react-start/server") return { url: url(SERVER), shortCircuit: true };
  return nextResolve(specifier, context);
}
