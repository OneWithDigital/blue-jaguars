import { getRequest } from "@tanstack/react-start/server";

/**
 * A best-effort key for the visitor sending a public form, used only for rate
 * limiting in memory. Server only (`.server` suffix): it reads the request.
 */
export function visitorKey(): string {
  const request = getRequest();
  if (!request) return "local";
  const h = request.headers;
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || h.get("cf-connecting-ip") || "unknown";
}
