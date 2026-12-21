import { NextResponse } from "next/server";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export const MAX_JSON_BYTES = 64 * 1024;

export class PayloadTooLargeError extends Error {
  status = 413;
  constructor() {
    super("Payload too large");
  }
}

export async function readJson<T>(request: Request, maxBytes = MAX_JSON_BYTES): Promise<T> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new PayloadTooLargeError();
  const text = await request.text();
  if (text.length > maxBytes) throw new PayloadTooLargeError();
  return JSON.parse(text) as T;
}

export function payloadError(error: unknown) {
  if (error instanceof PayloadTooLargeError) return jsonError(error.message, 413);
  return null;
}
