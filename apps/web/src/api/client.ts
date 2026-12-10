import {
  AnalysisListItemSchema,
  AnalysisResultSchema,
  ApiErrorBodySchema,
  DocumentDetailSchema,
  DocumentSummarySchema,
  HealthResponseSchema,
  UploadResponseSchema,
  type AnalysisListItem,
  type AnalysisResult,
  type CreateAnalysisRequest,
  type DocumentDetail,
  type DocumentSummary,
  type ErrorCode,
  type HealthResponse,
  type UploadResponse,
} from "@docbench/shared";
import { z } from "zod";

/** Server error codes plus the two the client can produce on its own. */
export type ClientErrorCode = ErrorCode | "NETWORK_ERROR" | "BAD_RESPONSE";

export class ApiError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ClientErrorCode, message: string, status = 0, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const NETWORK_MESSAGE =
  "Can't reach the DocBench API. Check that the server is running (npm run dev) and try again.";

const BASE = "/api";

function errorFromBody(status: number, body: unknown): ApiError {
  const parsed = ApiErrorBodySchema.safeParse(body);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiError(code, message, status, details);
  }
  if (status === 413) return new ApiError("PAYLOAD_TOO_LARGE", "The upload is too large.", status);
  if (status === 429) return new ApiError("RATE_LIMITED", "Too many requests. Wait a moment and retry.", status);
  if (status === 502 || status === 503 || status === 504) {
    return new ApiError("NETWORK_ERROR", NETWORK_MESSAGE, status);
  }
  return new ApiError("INTERNAL_ERROR", `The server returned an unexpected error (${status}).`, status);
}

function parseWith<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(
      "BAD_RESPONSE",
      "The server sent a response this version of the app doesn't understand.",
      200,
      parsed.error.issues,
    );
  }
  return parsed.data;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function request<S extends z.ZodType>(
  path: string,
  schema: S | null,
  init: RequestInit = {},
): Promise<z.infer<S>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Accept: "application/json", ...(init.headers ?? {}) },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError("NETWORK_ERROR", NETWORK_MESSAGE);
  }
  const body = await readJson(res);
  if (!res.ok) throw errorFromBody(res.status, body);
  if (schema === null) return undefined as z.infer<S>;
  return parseWith(schema, body);
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request("/health", HealthResponseSchema, { signal: signal ?? null });
}

export function listDocuments(): Promise<DocumentSummary[]> {
  return request("/documents", z.array(DocumentSummarySchema));
}

export function getDocument(id: string, signal?: AbortSignal): Promise<DocumentDetail> {
  return request(`/documents/${encodeURIComponent(id)}`, DocumentDetailSchema, { signal: signal ?? null });
}

export async function deleteDocument(id: string): Promise<void> {
  await request(`/documents/${encodeURIComponent(id)}`, null, { method: "DELETE" });
}

export function createAnalysis(body: CreateAnalysisRequest, signal?: AbortSignal): Promise<AnalysisResult> {
  return request("/analyses", AnalysisResultSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? null,
  });
}

export function listAnalyses(): Promise<AnalysisListItem[]> {
  return request("/analyses", z.array(AnalysisListItemSchema));
}

export function getAnalysis(id: string, signal?: AbortSignal): Promise<AnalysisResult> {
  return request(`/analyses/${encodeURIComponent(id)}`, AnalysisResultSchema, { signal: signal ?? null });
}

/**
 * Upload files as multipart field "files". Uses XHR (not fetch) so the caller
 * gets upload progress as loaded/total bytes.
 */
export function uploadDocuments(
  files: readonly File[],
  onProgress?: (loaded: number, total: number) => void,
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const f of files) form.append("files", f, f.name);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/documents`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.responseType = "text";
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded, e.total);
      };
    }
    xhr.onerror = () => reject(new ApiError("NETWORK_ERROR", NETWORK_MESSAGE));
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = xhr.responseText ? (JSON.parse(xhr.responseText) as unknown) : null;
      } catch {
        body = null;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(errorFromBody(xhr.status, body));
        return;
      }
      try {
        resolve(parseWith(UploadResponseSchema, body));
      } catch (err) {
        reject(err);
      }
    };
    xhr.send(form);
  });
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  return new ApiError("INTERNAL_ERROR", err instanceof Error ? err.message : "Something went wrong.");
}
