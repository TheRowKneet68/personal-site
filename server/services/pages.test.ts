import assert from "node:assert/strict";
import test from "node:test";

import { EMBEDDED_DATA } from "../data.embedded.js";
import { normalizeFromFile } from "./content.js";
import { renderPage, renderSitemap } from "./pages.js";

const shell = `<!doctype html><html><head><title>Home</title>
<meta name="description" content="home desc" />
<link rel="canonical" href="https://x/" />
</head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`;
const content = normalizeFromFile(EMBEDDED_DATA as Parameters<typeof normalizeFromFile>[0]);
const base = "https://example.com";

test("project pages carry their own title, canonical and text for crawlers", () => {
  const p = content.projects[0]!;
  const html = renderPage(shell, content, `/projects/${p.id}`, base);
  assert.match(html, new RegExp(`<link rel="canonical" href="${base}/projects/${p.id}"`));
  assert.ok(html.includes(`<div id="root"><div id="rk-static">`));
  assert.ok(html.includes("<h1>" + p.title.replace(/&/g, "&amp;")));
  assert.ok(html.includes('src="/assets/app.js"'), "SPA bundle must still load");
});

test("content is escaped, unknown paths get the plain shell, sitemap lists every project", () => {
  const evil = { ...content, projects: [{ ...content.projects[0]!, id: "x", title: "<script>alert(1)</script>" }] };
  assert.ok(!renderPage(shell, evil, "/projects/x", base).includes("<script>alert"));
  assert.equal(renderPage(shell, content, "/admin", base), shell);
  const xml = renderSitemap(content, base);
  assert.equal((xml.match(/<url>/g) ?? []).length, content.projects.length + 2);
});
