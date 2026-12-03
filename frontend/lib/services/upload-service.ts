import type { UploadResult } from "../api-types";
import { apiFetch } from "./api-client";
import type { ApiResult } from "./http";

function isUploadResult(data: unknown): data is UploadResult {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  const r = data as Record<string, unknown>;
  return (
    typeof r.source === "string" &&
    typeof r.filename === "string" &&
    typeof r.size_bytes === "number" &&
    typeof r.timestamp === "string"
  );
}

/** Upload a file to replace the data for a given source. Never call fetch() directly. */
export async function uploadSourceFile(
  source: string,
  file: File,
): Promise<ApiResult<UploadResult>> {
  const form = new FormData();
  form.append("file", file);

  let response: Response;
  try {
    response = await apiFetch(`/api/v1/sources/${encodeURIComponent(source)}/upload`, {
      method: "POST",
      body: form,
      // Content-Type is NOT set: the browser adds it with the multipart boundary
    });
  } catch {
    return { ok: false, error: { kind: "network" } };
  }

  if (!response.ok) {
    let code: string | undefined;
    try {
      const body = (await response.json()) as Record<string, unknown>;
      const detail = body.detail as Record<string, unknown> | undefined;
      if (typeof detail?.code === "string") {
        code = detail.code;
      }
    } catch {
      // ignore JSON parse errors — the status code is enough
    }
    return {
      ok: false,
      error: {
        kind: "http",
        status: response.status,
        code,
        retryAfterSeconds: undefined,
        fallbackRules: [],
      },
    };
  }

  try {
    const data: unknown = await response.json();
    if (isUploadResult(data)) {
      return { ok: true, data };
    }
  } catch {
    // ignore JSON parse errors
  }
  return { ok: false, error: { kind: "invalid_response" } };
}
