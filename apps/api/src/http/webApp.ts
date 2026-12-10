import { existsSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";

/** Content Security Policy that fits the Vite build: bundled scripts, styles and fonts from this origin. */
export const CONTENT_SECURITY_POLICY = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    // React and component libraries set inline style attributes
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", "data:"],
    imgSrc: ["'self'", "data:", "blob:"],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    scriptSrcAttr: ["'none'"],
  },
};

const isApiPath = (p: string): boolean => p === "/api" || p.startsWith("/api/");

/**
 * Serve the built web app from `dir` (when it has an index.html): hashed assets with long-lived
 * caching, and index.html for any other GET that is not an API route (client-side routing).
 * Returns false when there is nothing to serve.
 */
export function serveWebApp(app: Express, dir: string): boolean {
  if (!dir) return false;
  const root = path.resolve(dir);
  const index = path.join(root, "index.html");
  if (!existsSync(index)) return false;

  app.use(
    express.static(root, {
      index: false,
      setHeaders: (res, file) => {
        const immutable = file.startsWith(path.join(root, "assets") + path.sep);
        res.setHeader("Cache-Control", immutable ? "public, max-age=31536000, immutable" : "no-cache");
      },
    }),
  );
  app.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || isApiPath(req.path) || !req.accepts("html")) {
      next();
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(index);
  });
  return true;
}
