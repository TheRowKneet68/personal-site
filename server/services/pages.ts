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

/* Facts the CMS has no field for. Each one is stated by Ronit himself (site
   journey, LinkedIn); change them here if they change. Everything else in the
   structured data comes from live content. */
const FACTS = {
  alternateNames: ["Ronit Baniya"],
  college: { name: "Pokhara Engineering College", url: "https://www.pec.edu.np/" },
  university: { name: "Pokhara University" },
  company: { name: "Suraksha Ghar", slogan: "Built For Those Who Don't Compromise" },
  club: { name: "Computer Association of Pokhara Engineering College (CAPEC)" },
  /** profiles that aren't in the admin's social links */
  extraProfiles: ["https://www.instagram.com/ronibaniya/"],
};

/** Placements worth listing as awards (not "Participant", "Presented"...). */
const AWARD = /\b(1st|first|winner|runner|choice|consolation|award|place|position)\b/i;

const absUrl = (u: string | undefined, base: string): string | undefined =>
  !u ? undefined : /^https?:\/\//.test(u) ? u : `${base}${u.startsWith("/") ? "" : "/"}${u}`;

function sameAs(c: Content): string[] {
  const me = c.profile;
  const links = (me.social_links ?? []).filter((l) => l.enabled).map((l) => l.url);
  const all = [...(links.length ? links : Object.values(me.socials ?? {})), ...FACTS.extraProfiles];
  return [...new Set(all.filter((u) => /^https:\/\//.test(u)))];
}

function awards(c: Content): string[] {
  return ordered(c.achievements)
    .filter((a) => AWARD.test(a.result))
    // the award is his; which project won is on the site, not repeated here
    .map((a) => `${a.result}, ${a.event || a.title}, ${a.year}`);
}

/** schema.org graph for a page: the Person on every page, plus what the page is about. */
function structuredData(c: Content, path: string, base: string, project?: ProjectRecord): object {
  const me = c.profile;
  const person = `${base}/#person`;
  const site = `${base}/#website`;
  const url = base + (path === "/" ? "/" : path);
  const portrait = (me as { portrait?: string }).portrait;
  const graph: object[] = [
    {
      "@type": "WebSite",
      "@id": site,
      url: `${base}/`,
      name: me.name,
      alternateName: me.handle,
      inLanguage: "en",
      publisher: { "@id": person },
    },
    {
      "@type": "Person",
      "@id": person,
      name: me.name,
      alternateName: [...FACTS.alternateNames, me.handle].filter(Boolean),
      jobTitle: me.role,
      description: (me.about ?? [])[0],
      url: `${base}/`,
      image: absUrl(portrait, base) ?? `${base}/images/me.jpg`,
      email: `mailto:${me.email}`,
      telephone: me.phone_raw || me.phone,
      address: { "@type": "PostalAddress", addressLocality: "Pokhara", addressRegion: "Gandaki Province", addressCountry: "NP" },
      nationality: { "@type": "Country", name: "Nepal" },
      // Diploma graduate of PEC; Bachelor student at PEC under Pokhara University
      alumniOf: [
        { "@type": "CollegeOrUniversity", name: FACTS.college.name, url: FACTS.college.url },
        { "@type": "CollegeOrUniversity", name: FACTS.university.name },
      ],
      worksFor: { "@type": "Organization", name: FACTS.company.name, slogan: FACTS.company.slogan, founder: { "@id": person } },
      memberOf: { "@type": "Organization", name: FACTS.club.name },
      knowsAbout: me.focus,
      award: awards(c),
      sameAs: sameAs(c),
      subjectOf: (me.featured_in ?? []).map((f) => ({
        "@type": "CreativeWork",
        url: f.url,
        publisher: { "@type": "Organization", name: f.name },
        about: { "@id": person },
      })),
    },
  ];
  if (project) {
    graph.push(
      {
        "@type": "CreativeWork",
        "@id": `${url}#project`,
        name: project.title,
        headline: `${project.title}: ${project.tagline}`,
        description: project.description,
        url,
        image: absUrl(project.images?.[0], base),
        dateCreated: project.started || project.year,
        keywords: project.tech.join(", "),
        genre: project.category,
        creator: { "@id": person },
        isPartOf: { "@id": site },
        ...(project.links?.github ? { codeRepository: project.links.github } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${base}/` },
          { "@type": "ListItem", position: 2, name: "Projects", item: `${base}/#projects` },
          { "@type": "ListItem", position: 3, name: project.title, item: url },
        ],
      },
    );
  } else {
    graph.push({
      "@type": path === "/connect" ? "ContactPage" : "ProfilePage",
      url,
      isPartOf: { "@id": site },
      mainEntity: { "@id": person },
    });
  }
  // round-trip drops undefined fields (a project with no image, etc.)
  return JSON.parse(JSON.stringify({ "@context": "https://schema.org", "@graph": graph }));
}

interface PageMeta {
  title: string;
  description: string;
  body: string;
  project?: ProjectRecord;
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
    return { title: `${p.title}: ${p.tagline} | ${me.name}`, description: p.description.slice(0, 300), body: projectBody(c, p), project: p };
  }
  return null;
}

/** App screens that exist but must stay out of search results. */
const PRIVATE = /^\/(admin|terminal)(\/|$)/;

/** HTTP status for a path: real pages 200, private app screens 200, anything else 404
    (the SPA still loads and shows its own not-found screen). */
export function statusFor(c: Content, path: string): number {
  return pageFor(c, path) || PRIVATE.test(path) ? 200 : 404;
}

const ldJson = (data: object): string =>
  `<script type="application/ld+json" id="rk-ld">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/** The built SPA shell with the page's text, title, canonical and structured data filled in.
    Private and unknown paths get the shell marked noindex. */
export function renderPage(shell: string, c: Content, path: string, base: string): string {
  const page = pageFor(c, path);
  if (!page) {
    return shell
      .replace(/(<meta\s+name="robots"\s+content=")[^"]*(")/, "$1noindex, nofollow$2")
      .replace(/<link rel="canonical"[^>]*>\s*/, "")
      .replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/, "");
  }
  const abs = base + (path === "/" ? "/" : path);
  const ld = ldJson(structuredData(c, path, base, page.project));
  let html = shell
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${abs}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${abs}$2`)
    .replace('<div id="root"></div>', `<div id="root"><div id="rk-static">${page.body}</div></div>`);
  html = /<script type="application\/ld\+json"/.test(html)
    ? html.replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/, () => ld)
    : html.replace("</head>", () => `${ld}\n</head>`);
  if (page.title) {
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
      .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${esc(page.description)}$2`)
      .replace(/(<meta\s+(?:property="og|name="twitter):title"\s+content=")[^"]*(")/g, `$1${esc(page.title)}$2`)
      .replace(/(<meta\s+(?:property="og|name="twitter):description"\s+content=")[^"]*(")/g, `$1${esc(page.description)}$2`);
  }
  const img = absUrl(page.project?.images?.[0], base);
  if (page.project) {
    html = html.replace(/(<meta property="og:type" content=")[^"]*(")/, "$1article$2");
    if (img) {
      html = html
        .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(img)}$2`)
        .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${esc(img)}$2`)
        .replace(/\s*<meta property="og:image:(?:width|height|alt)"[^>]*>/g, "");
    }
  }
  return html;
}

export function renderLlmsTxt(c: Content, base: string): string {
  const me = c.profile;
  const won = awards(c);
  return `# ${me.name}

> ${me.role} from ${me.location}. Also known as ${[...FACTS.alternateNames, me.handle].join(" and ")}. "${me.slogan}"

${(me.about ?? []).join("\n\n")}

## Key facts

- Full name: ${me.name}
- Based in: ${me.location}
- Education: ${(me.badges ?? []).filter((b) => /bachelor|diploma/i.test(b)).join("; ")} (${FACTS.college.name})
- Founder of ${FACTS.company.name}, his own home automation and security brand
- Member of the ${FACTS.club.name}
- Focus: ${(me.focus ?? []).join(", ")}
${(me.badges ?? []).filter((b) => !/bachelor|diploma/i.test(b)).map((b) => `- ${b}`).join("\n")}

Website: ${base}/
Contact: ${me.email} · ${me.phone}

## Profiles

${sameAs(c).map((u) => `- ${u}`).join("\n")}

## Projects

${ordered(c.projects).map((p) => `- [${p.title}](${base}/projects/${p.id}): ${p.tagline} (${p.year}, ${p.status}; ${p.tech.join(", ")})`).join("\n")}

## Awards

${won.length ? won.map((a) => `- ${a}`).join("\n") : "- None listed"}

## Achievements and activities

${ordered(c.achievements).map((a) => `- ${a.date || a.year} ${a.event}: ${a.title} (${a.result})`).join("\n")}

## Media coverage

${(me.featured_in ?? []).map((f) => `- ${f.name}: ${f.url}`).join("\n")}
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
