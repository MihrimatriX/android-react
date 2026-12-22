// Static build for GitHub Pages: the app plus src/static/sw.ts, which stands in for src/server.ts.
import tailwind from "bun-plugin-tailwind";
import { rm } from "node:fs/promises";

const outdir = "dist";
await rm(outdir, { recursive: true, force: true });
const builds = await Promise.all([
  Bun.build({ entrypoints: ["src/index.html"], outdir, minify: true, plugins: [tailwind], define: { WEBDROID_STATIC: "true" } }),
  Bun.build({ entrypoints: ["src/static/sw.ts"], outdir, naming: "sw.js", minify: true }),
]);
for (const build of builds) if (!build.success) throw new AggregateError(build.logs, "pages build failed");

// The site lives under /<repo>/, and link previews only load absolute picture addresses.
const [owner = "", repo = ""] = (process.env.GITHUB_REPOSITORY ?? "MihrimatriX/android-react").split("/");
const page = Bun.file(`${outdir}/index.html`);
await Bun.write(
  `${outdir}/index.html`,
  (await page.text()).replaceAll('content="/og.jpg"', `content="https://${owner.toLowerCase()}.github.io/${repo}/og.jpg"`),
);
await Bun.write(`${outdir}/og.jpg`, Bun.file("src/og.jpg"));

console.log(`pages → ${outdir}/ (${builds.flatMap(build => build.outputs).length + 1} files)`);
