/** A per-call cancellation signal. */
export interface RequestOptions {
  signal?: AbortSignal;
}

type QueryValue = string | number | boolean | null | undefined;

/** Input for a call to any API path. */
export interface ApiRequestOptions extends RequestOptions {
  /** An array repeats its field. */
  query?: Record<string, QueryValue | readonly QueryValue[]>;
  body?: unknown;
  /** Replaces the client's timeout per attempt for this call. */
  timeoutMs?: number;
}

/** Connection settings for a single Zellwo workspace. */
export interface ZellwoOptions {
  workspace: string;
  token: string;
  /** Timeout per attempt in milliseconds. Defaults to 10 seconds. */
  timeoutMs?: number;
  /** Additional attempts for GET requests, from zero to two. */
  maxRetries?: number;
  /** Substitute fetch for tests or custom transport configuration. */
  fetch?: typeof globalThis.fetch;
}

/** The workspace, token or transport settings are invalid. */
export class ZellwoConfigError extends Error {
  override name = "ZellwoConfigError";
}

/** The server returned a non-success status. */
export class ZellwoHttpError extends Error {
  override name = "ZellwoHttpError";

  constructor(public readonly status: number, public readonly detail: string, public readonly field?: string | null) {
    super(detail);
  }
}

/** A request failed to complete or was cancelled. */
export class ZellwoTransportError extends Error {
  override name = "ZellwoTransportError";

  constructor(public readonly kind: "network" | "timeout" | "cancelled") {
    super(`Zellwo request failed (${kind})`);
  }
}

/** A successful status carried an invalid response body. */
export class ZellwoResponseError extends Error {
  override name = "ZellwoResponseError";

  constructor(public readonly status: number) {
    super("Zellwo returned an invalid success response");
  }
}

interface RequestInput {
  path?: Record<string, string | number>;
  query?: ApiRequestOptions["query"];
  body?: unknown;
  options?: RequestOptions;
  batchLimit?: number;
  timeoutMs?: number;
  /** Expected statuses of a JSON object. Without them any success and any JSON is accepted. */
  success?: readonly number[];
}

export type Request = <Result>(path: string, method: string, input: RequestInput) => Promise<Result>;

const retryStatuses = new Set([429, 500, 502, 503, 504]);
const userAgent = "zellwo-node/0.3.0";
const apiPath = /^\/api\/(?:[A-Za-z0-9._~!$&'()*+,;=:@\/-]|%[0-9A-Fa-f]{2})*$/;
const dotSegment = /(?:\/|%2f|%5c)(?:\.|%2e){1,2}(?:\/|%2f|%5c|$)/i;

/** Keep the token on the workspace host: no origin, query, fragment or dot segment, also percent-encoded. */
export function requireApiPath(path: string): string {
  if (!apiPath.test(path) || dotSegment.test(path)) {
    throw new TypeError("Provide a percent-encoded path under /api/ without a query, fragment or dot segments");
  }
  return path;
}

function requireTimeout(timeoutMs: number): void {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new ZellwoConfigError("timeoutMs must be a positive timer interval");
  }
}

function workspaceOrigin(workspace: string): string {
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(workspace)) {
    return `https://${workspace.toLowerCase()}.zellwo.com`;
  }
  if (/^https:\/\/[^@/?#\\\s]+\/?$/i.test(workspace)) {
    try {
      return new URL(workspace).origin;
    } catch {
      // Report a configuration error without exposing the supplied value.
    }
  }
  throw new ZellwoConfigError("Provide a workspace slug or an HTTPS origin");
}

function makeUrl(origin: string, path: string, input: RequestInput): URL {
  const target = input.path?.conversation_id ?? (isObject(input.body) ? input.body.conversation_id : undefined);
  if ((path === "/api/v1/messages" || path.startsWith("/api/v1/conversations")) &&
      typeof target === "number" && (!Number.isSafeInteger(target) || target <= 0)) {
    throw new RangeError("Use a positive safe integer or pass the conversation ID as a string");
  }
  const resolved = path.replace(/\{([^}]+)\}/g, (_, field: string) => {
    const value = input.path?.[field];
    if (!value || value === "." || value === "..") {
      throw new TypeError("Provide a non-empty path identifier");
    }
    return encodeURIComponent(value);
  });
  const url = new URL(resolved, origin);
  for (const [key, value] of Object.entries(input.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) url.searchParams.append(key, String(item));
    }
  }
  return url;
}

function readDelay(header: string | null, attempt: number): number {
  if (header !== null) {
    const value = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - Date.now();
    if (Number.isFinite(value)) return Math.max(0, value);
  }
  return 100 * 2 ** attempt + Math.floor(Math.random() * 100);
}

function waitForRetry(delay: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new ZellwoTransportError("cancelled"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, delay);
    function cancel(): void {
      clearTimeout(timer);
      reject(new ZellwoTransportError("cancelled"));
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function decode<Result>(response: Response, success?: readonly number[]): Promise<Result> {
  if (response.ok && success && !success.includes(response.status)) throw new ZellwoResponseError(response.status);
  if (response.status === 204) return (success ? undefined : null) as Result;
  let payload: unknown;
  const body = response.ok ? await response.text() : await response.text().catch(() => "");
  if (response.ok && !success && body === "") return null as Result;
  try {
    payload = JSON.parse(body);
  } catch {
    // Invalid JSON gets a status-specific error below.
  }
  if (!response.ok) {
    const detail = isObject(payload) && typeof payload.detail === "string" ? payload.detail : `Zellwo returned HTTP ${response.status}`;
    const field = isObject(payload) && (typeof payload.field === "string" || payload.field === null) ? payload.field : undefined;
    throw new ZellwoHttpError(response.status, detail, field);
  }
  if (payload === undefined || (success && !isObject(payload))) throw new ZellwoResponseError(response.status);
  return payload as Result;
}

/** Build the workspace-bound request function used by each resource. */
export function createRequest(config: ZellwoOptions): Request {
  const origin = workspaceOrigin(config.workspace);
  const { token, timeoutMs = 10_000, maxRetries = 2, fetch: fetchRequest = globalThis.fetch } = config;
  if (typeof token !== "string" || !/^[!-~]+$/.test(token)) {
    throw new ZellwoConfigError("Provide a bearer token without whitespace");
  }
  requireTimeout(timeoutMs);
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 2) {
    throw new ZellwoConfigError("maxRetries must be an integer from zero to two");
  }
  return async function request<Result>(path: string, method: string, input: RequestInput): Promise<Result> {
    if (input.batchLimit !== undefined && (!Array.isArray(input.body) || input.body.length === 0 || input.body.length > input.batchLimit)) {
      throw new RangeError(`Provide an array of 1 to ${input.batchLimit} events`);
    }
    const limit = input.timeoutMs ?? timeoutMs;
    requireTimeout(limit);
    const url = makeUrl(origin, path, input);
    const headers = new Headers({ Accept: "application/json", Authorization: `Bearer ${token}`, "User-Agent": userAgent });
    const body = input.body === undefined ? undefined : JSON.stringify(input.body);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    return runRequest<Result>(fetchRequest, url, { body, headers, method, redirect: "manual" },
      input.options?.signal, limit, method === "GET" ? maxRetries : 0, input.success);
  };
}

async function runRequest<Result>(
  fetchRequest: typeof globalThis.fetch, url: URL, init: RequestInit, signal: AbortSignal | undefined,
  timeoutMs: number, maxRetries: number, success?: readonly number[],
): Promise<Result> {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new ZellwoTransportError("cancelled");
    const timeout = AbortSignal.timeout(timeoutMs);
    const attemptSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let delay: number;
    try {
      const response = await fetchRequest(url, { ...init, signal: attemptSignal });
      delay = readDelay(response.headers.get("Retry-After"), attempt);
      if (attempt === maxRetries || !retryStatuses.has(response.status) || delay >= timeoutMs) {
        return await decode<Result>(response, success);
      }
      await response.body?.cancel().catch(() => undefined);
    } catch (error) {
      if (signal?.aborted) throw new ZellwoTransportError("cancelled");
      if (error instanceof ZellwoHttpError || error instanceof ZellwoResponseError) throw error;
      if (attempt === maxRetries) throw new ZellwoTransportError(timeout.aborted ? "timeout" : "network");
      delay = readDelay(null, attempt);
    }
    await waitForRetry(delay, signal);
  }
}
