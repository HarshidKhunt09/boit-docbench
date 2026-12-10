import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

/** apps/api root, valid from both src/ (tsx) and dist/ (node). */
export const API_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ConfigSchema = z.object({
  host: z.string().trim().min(1).default("127.0.0.1"),
  port: z.coerce.number().int().min(1).max(65535).default(8787),
  openaiApiKey: z.string().trim().default(""),
  openaiModel: z.string().trim().min(1).default("gpt-4o-mini"),
  maxFileMb: z.coerce.number().positive().max(100).default(10),
  maxFiles: z.coerce.number().int().min(1).max(50).default(10),
  maxDocChars: z.coerce.number().int().min(1000).max(200_000).default(12_000),
  corsOrigin: z.string().trim().min(1).default("http://localhost:5173"),
  dbPath: z.string().min(1).default(path.join(API_ROOT, "data", "docbench.db")),
  tessdataDir: z.string().min(1).default(path.join(API_ROOT, "data", "tessdata")),
  /** Built web app served at / when it exists (after `npm run build`); "" disables. */
  webDistDir: z.string().default(path.resolve(API_ROOT, "..", "web", "dist")),
  ocrTimeoutMs: z.coerce.number().int().positive().default(60_000),
  aiTimeoutMs: z.coerce.number().int().positive().default(60_000),
  analysisTimeoutMs: z.coerce.number().int().positive().default(120_000),
  aiConcurrency: z.coerce.number().int().min(1).max(10).default(3),
  analysisRateLimitPerMinute: z.coerce.number().int().positive().default(20),
  uploadRateLimitPerMinute: z.coerce.number().int().positive().default(30),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

const empty = (v: string | undefined): string | undefined => (v === undefined || v.trim() === "" ? undefined : v);

/** Parse configuration from environment variables. Throws a readable error on invalid values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = ConfigSchema.safeParse({
    host: empty(env.HOST),
    port: empty(env.PORT),
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    openaiModel: empty(env.OPENAI_MODEL),
    maxFileMb: empty(env.MAX_FILE_MB),
    maxFiles: empty(env.MAX_FILES),
    maxDocChars: empty(env.MAX_DOC_CHARS),
    corsOrigin: empty(env.CORS_ORIGIN),
    dbPath: empty(env.DB_PATH),
    tessdataDir: empty(env.TESSDATA_DIR),
    webDistDir: env.WEB_DIST_DIR,
    ocrTimeoutMs: empty(env.OCR_TIMEOUT_MS),
    aiTimeoutMs: empty(env.AI_TIMEOUT_MS),
    analysisTimeoutMs: empty(env.ANALYSIS_TIMEOUT_MS),
    aiConcurrency: empty(env.AI_CONCURRENCY),
    analysisRateLimitPerMinute: empty(env.ANALYSIS_RATE_LIMIT),
    uploadRateLimitPerMinute: empty(env.UPLOAD_RATE_LIMIT),
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${issues}`);
  }
  return parsed.data;
}

/** Defaults for tests: in-memory friendly, generous limits. */
export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return { ...ConfigSchema.parse({}), dbPath: ":memory:", analysisRateLimitPerMinute: 1000, uploadRateLimitPerMinute: 1000, webDistDir: "", ...overrides };
}
