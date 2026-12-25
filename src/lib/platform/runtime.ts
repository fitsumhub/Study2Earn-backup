/** True inside Cloudflare Workers (workerd); false under Node (local development, Vercel). */
export const isWorkers = () =>
  typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
