import type { Request, Response } from "express";
import { storage } from "../services/storage.js";
import { renderLlmsTxt, renderPage, renderSitemap, statusFor } from "../services/pages.js";

const SITE = (process.env.VITE_SITE_URL ?? "https://www.ronitbaniyagupta.com.np").replace(/\/$/, "");

/* The built SPA shell. On Vercel the build renames dist/index.html to
   shell.html (so "/" isn't served statically and reaches this function);
   the function bundle can't read dist/, so fetch it from the same
   deployment once per instance. */
const shells = new Map<string, Promise<string>>();

function loadShell(origin: string): Promise<string> {
  let p = shells.get(origin);
  if (!p) {
    p = fetch(`${origin}/shell.html`, { signal: AbortSignal.timeout(5000) }).then(async (r) => {
      if (!r.ok) throw new Error(`shell ${r.status} from ${origin}`);
      return r.text();
    });
    p.catch(() => shells.delete(origin)); // retry next request instead of caching the failure
    shells.set(origin, p);
  }
  return p;
}

/** GET any public page - the SPA shell with that page's text pre-filled from live content. */
export async function getPage(req: Request, res: Response): Promise<void> {
  // one URL per page: /projects/x/ -> /projects/x (otherwise it's a duplicate of the canonical).
  // Leading slashes collapsed so "//evil.com/" can't become an off-site redirect.
  if (req.path.length > 1 && req.path.endsWith("/")) {
    const q = req.originalUrl.indexOf("?");
    res.redirect(301, (req.path.replace(/^\/+/, "/").replace(/\/+$/, "") || "/") + (q >= 0 ? req.originalUrl.slice(q) : ""));
    return;
  }
  const own = `${req.protocol}://${req.get("host")}`;
  const shell = await loadShell(own).catch(() => loadShell(SITE));
  const content = await storage.getContent();
  res.status(statusFor(content, req.path)).type("html").send(renderPage(shell, content, req.path, SITE));
}

/** GET /llms.txt - plain-text site summary for LLMs, from live content. */
export async function getLlmsTxt(_req: Request, res: Response): Promise<void> {
  res.type("text/plain").send(renderLlmsTxt(await storage.getContent(), SITE));
}

/** GET /sitemap.xml - every project in the CMS, so new ones get crawled. */
export async function getSitemap(_req: Request, res: Response): Promise<void> {
  res.type("application/xml").send(renderSitemap(await storage.getContent(), SITE));
}
