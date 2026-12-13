import assert from "node:assert/strict";
import test from "node:test";

import { EMBEDDED_DATA } from "../data.embedded.js";
import { normalizeFromFile } from "./content.js";
import { renderLlmsTxt, renderPage, renderSitemap, statusFor } from "./pages.js";

const shell = `<!doctype html><html><head><title>Home</title>
<meta name="description" content="home desc" />
<meta name="robots" content="index, follow" />
<link rel="canonical" href="https://x/" />
<script type="application/ld+json">{"old":true}</script>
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
  const admin = renderPage(shell, content, "/admin", base);
  assert.match(admin, /content="noindex, nofollow"/);
  assert.ok(!admin.includes("canonical") && !admin.includes("ld+json"), "private pages carry no canonical or structured data");
  const xml = renderSitemap(content, base);
  assert.equal((xml.match(/<url>/g) ?? []).length, content.projects.length + 2);
});

test("structured data is one valid graph, built from live content", () => {
  const p = content.projects[0]!;
  for (const path of ["/", "/connect", `/projects/${p.id}`]) {
    const html = renderPage(shell, content, path, base);
    const blocks = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g) ?? [];
    assert.equal(blocks.length, 1, `${path}: exactly one JSON-LD block (the stale one replaced)`);
    const ld = JSON.parse(blocks[0]!.replace(/^<script[^>]*>|<\/script>$/g, ""));
    const person = ld["@graph"].find((n: { "@type": string }) => n["@type"] === "Person");
    assert.equal(person.name, content.profile.name);
    assert.ok(person.sameAs.every((u: string) => u.startsWith("https://")));
    assert.equal(person.subjectOf.length, (content.profile.featured_in ?? []).length);
  }
  const proj = renderPage(shell, content, `/projects/${p.id}`, base);
  assert.ok(proj.includes('"BreadcrumbList"') && proj.includes(`"name":${JSON.stringify(p.title)}`));
});

test("real pages are 200, private screens 200, everything else 404", () => {
  assert.equal(statusFor(content, "/"), 200);
  assert.equal(statusFor(content, `/projects/${content.projects[0]!.id}`), 200);
  assert.equal(statusFor(content, "/admin"), 200);
  assert.equal(statusFor(content, "/projects/does-not-exist"), 404);
  assert.equal(statusFor(content, "/random"), 404);
});

test("llms.txt carries facts, profiles and press from content", () => {
  const txt = renderLlmsTxt(content, base);
  assert.ok(txt.startsWith(`# ${content.profile.name}`));
  for (const f of content.profile.featured_in ?? []) assert.ok(txt.includes(f.url));
  assert.ok(txt.includes("## Key facts") && txt.includes("## Media coverage"));
});
