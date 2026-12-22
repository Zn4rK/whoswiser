import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "vite";
import { APP_NAME, SITE_ORIGIN } from "../../packages/shared/src/config";
import { GuidePage } from "./src/guide";
import { guides, type Guide } from "./src/site";

/** Store listings and help links remain readable with JavaScript disabled. */
export function publicGuides(brand: URL): Plugin {
  return {
    name: "public-guides",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const entry = Object.values(bundle).find(item => item.type === "chunk" && item.isEntry);
      const styles = entry?.type === "chunk" ? entry.viteMetadata?.importedCss : undefined;
      if (!styles?.size) this.error("Missing site styles for the public guides");
      const art = (name: string) => "/" + this.getFileName(this.emitFile({
        type: "asset", name, source: readFileSync(new URL(name, brand)),
      }));
      const logo = art("wordmark.svg");
      const owl = art("owl.webp");
      for (const guide of Object.keys(guides) as Guide[]) {
        const { title, description } = guides[guide];
        const canonical = SITE_ORIGIN + "/" + guide;
        const html = renderToStaticMarkup(<html lang="sv">
          <head>
            <meta charSet="utf-8"/>
            <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
            <title>{title + " · " + APP_NAME}</title>
            <meta name="description" content={description}/>
            <link rel="canonical" href={canonical}/>
            <meta property="og:url" content={canonical}/>
            <meta property="og:title" content={title + " · " + APP_NAME}/>
            <meta property="og:description" content={description}/>
            <meta property="og:image" content={SITE_ORIGIN + "/owl.png"}/>
            <link rel="icon" href={owl}/>
            {Array.from(styles, file => <link key={file} rel="stylesheet" href={"/" + file}/>)}
          </head>
          <body><div id="app">
            <GuidePage guide={guide} logo={logo} owl={owl}/>
          </div></body>
        </html>);
        this.emitFile({ type: "asset", fileName: guide + ".html", source: "<!doctype html>" + html });
      }
    },
  };
}
