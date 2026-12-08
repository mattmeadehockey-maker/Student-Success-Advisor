/**
 * Next calls this on server start and on every server error. The real work lives in instrumentation-node.ts and is
 * only loaded on the Node runtime (the edge build can't contain the database).
 */

import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNode } = await import("./instrumentation-node");
    await registerNode();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { reportRequestError } = await import("./instrumentation-node");
    await reportRequestError(err, request);
  }
};
