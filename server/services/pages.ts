/* Crawler-readable HTML, rendered from the LIVE content on every request.
   AI crawlers (GPTBot, ClaudeBot, PerplexityBot...) download the HTML but
   never run JavaScript, so the bare SPA shell looks like an empty
   <div id="root"> to them. Every public page is served through here with its
   text, title and canonical written in, straight from the CMS - an edit in
   /admin shows up for crawlers within the content cache TTL, no rebuild.
   React replaces #root's children on mount, and `.js #rk-static` in
   index.html hides the block before the bundle loads, so visitors never see it. */
import type { Content, ProjectRecord } from "./content.js";

const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const list = <T>(items: T[] | undefined, fn: (x: T) => string): string =>
  items?.length ? `<ul>${items.map((x) => `<li>${fn(x)}</li>`).join("")}</ul>` : "";
const paras = (items?: string[]): string => (items ?? []).map((p) => `<p>${esc(p)}</p>`).join("");
const link = (href: string, text: string): string => `<a href="${esc(href)}">${esc(text)}</a>`;

const ordered = <T extends { order?: number }>(xs: T[] = []): T[] =>
  [...xs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const nav = `<nav>${link("/", "Home")} · ${link("/#projects", "Projects")} · ${link("/connect", "Contact")}</nav>`;

function contactBlock(c: Content): string {
  const me = c.profile;
  return `<section><h2>Contact</h2><ul>
<li>Email: ${link(`mailto:${me.email}`, me.email)}</li>
<li>Phone / WhatsApp: ${link(`tel:${me.phone_raw}`, me.phone)}</li>
<li>Location: ${esc(me.location)}</li>
${Object.entries(me.socials ?? {}).map(([k, v]) => `<li>${esc(k)}: ${link(v, v)}</li>`).join("")}
</ul></section>`;
}

function homeBody(c: Content): string {
  const me = c.profile;
  return `<header><h1>${esc(me.name)}</h1><p>${esc(me.role)}, ${esc(me.location)}. "${esc(me.slogan)}"</p></header>
${nav}
<section><h2>About</h2>${paras(me.about)}
${me.focus?.length ? `<p>Focus: ${esc(me.focus.join(", "))}.</p>` : ""}${list(me.badges, esc)}</section>
<section id="projects"><h2>Projects (${c.projects.length})</h2>${list(ordered(c.projects), (p) =>
    `${link(`/projects/${p.id}`, p.title)} (${esc(p.year)}, ${esc(p.status)}) - ${esc(p.tagline)}. Tech: ${esc(p.tech.join(", "))}`,
  )}</section>
<section><h2>Achievements</h2>${list(ordered(c.achievements), (a) =>
    `${esc(a.date || a.year)} - ${esc(a.event)}: ${esc(a.title)}. ${esc(a.detail)} (${esc(a.result)})`,
  )}</section>
<section><h2>Journey</h2>${list(ordered(c.experience), (j) => `${esc(j.year)} - ${esc(j.title)}: ${esc(j.note)}`)}</section>
${me.featured_in?.length ? `<section><h2>Featured in</h2>${list(me.featured_in, (f) => link(f.url, f.name))}</section>` : ""}
${contactBlock(c)}`;
}

function projectBody(c: Content, p: ProjectRecord): string {
  const cs = p.caseStudy;
  const sec = (title: string, items?: string[]) => (items?.length ? `<h3>${title}</h3>${paras(items)}` : "");
  return `${nav}
<article><h1>${esc(p.title)}</h1><p>${esc(p.tagline)}</p>
<p>${esc(p.category)} · ${esc(p.year)} · ${esc(p.status)} · by ${esc(c.profile.name)}</p>
<p>${esc(p.description)}</p>
${p.highlights?.length ? `<h2>Highlights</h2>${list(p.highlights, esc)}` : ""}
<p>Tech: ${esc(p.tech.join(", "))}</p>
${cs ? `<h2>Case study</h2>${sec("Problem", cs.problem)}${sec("Solution", cs.solution)}${sec("Architecture", cs.architecture)}
${cs.stack?.length ? `<p>Stack: ${esc(cs.stack.join(", "))}</p>` : ""}
${cs.challenges?.length ? `<h3>Challenges</h3>${list(cs.challenges, (x) => `${esc(x.problem)} Fix: ${esc(x.fix)}`)}` : ""}
${sec("Impact", cs.impact)}${sec("Lessons", cs.lessons)}` : ""}
${Object.entries(p.links ?? {}).filter(([, v]) => v).map(([k, v]) => `<p>${esc(k)}: ${link(v!, v!)}</p>`).join("")}
</article>
${contactBlock(c)}`;
}

interface PageMeta {
  title: string;
  description: string;
  body: string;
}

function pageFor(c: Content, path: string): PageMeta | null {
  const me = c.profile;
  if (path === "/") return { title: "", description: "", body: homeBody(c) }; // keep the shell's own home meta
  if (path === "/connect") {
    return {
      title: `Contact ${me.name}`,
      description: `Reach ${me.name} (${me.role}, ${me.location}) by email, phone, WhatsApp or social media.`,
      body: `<h1>Contact ${esc(me.name)}</h1>${nav}${contactBlock(c)}`,
    };
  }
  const id = /^\/projects\/([^/]+)$/.exec(path)?.[1];
  const p = id && c.projects.find((x) => x.id === decodeURIComponent(id));
  if (p) {
    return { title: `${p.title}: ${p.tagline} | ${me.name}`, description: p.description.slice(0, 300), body: projectBody(c, p) };
  }
  return null;
}

/** The built SPA shell with the page's text, title and canonical filled in.
    Unknown paths (/admin, /terminal, 404s) get the untouched shell. */
export function renderPage(shell: string, c: Content, path: string, base: string): string {
  const page = pageFor(c, path);
  if (!page) return shell;
  const abs = base + (path === "/" ? "/" : path);
  let html = shell
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${abs}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${abs}$2`)
    .replace('<div id="root"></div>', `<div id="root"><div id="rk-static">${page.body}</div></div>`);
  if (page.title) {
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
      .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${esc(page.description)}$2`)
      .replace(/(<meta\s+(?:property="og|name="twitter):title"\s+content=")[^"]*(")/g, `$1${esc(page.title)}$2`)
      .replace(/(<meta\s+(?:property="og|name="twitter):description"\s+content=")[^"]*(")/g, `$1${esc(page.description)}$2`);
  }
  return html;
}

export function renderLlmsTxt(c: Content, base: string): string {
  const me = c.profile;
  return `# ${me.name}

> ${me.role} from ${me.location}. ${me.slogan}.

${(me.about ?? []).join("\n\n")}

Contact: ${[me.email, me.phone, ...Object.values(me.socials ?? {})].join(" · ")}

## Projects

${ordered(c.projects).map((p) => `- [${p.title}](${base}/projects/${p.id}): ${p.tagline} (${p.year}, ${p.status}; ${p.tech.join(", ")})`).join("\n")}

## Achievements

${ordered(c.achievements).map((a) => `- ${a.date || a.year} ${a.event}: ${a.title} (${a.result})`).join("\n")}
`;
}

export function renderSitemap(c: Content, base: string): string {
  const urls = [
    { loc: "/", priority: "1.0", changefreq: "weekly" },
    { loc: "/connect", priority: "0.9", changefreq: "weekly" },
    ...c.projects.map((p) => ({ loc: `/projects/${encodeURIComponent(p.id)}`, priority: "0.8", changefreq: "monthly" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${esc(base + u.loc)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join("\n")}
</urlset>
`;
}
