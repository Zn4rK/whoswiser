import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "vite";
import { APP_NAME, SITE_ORIGIN } from "../../packages/shared/src/config";
import { GuidePage } from "./src/guide";
import { DEFAULT_LANGUAGE } from "./src/language";
import { LanguageContext } from "./src/locale";
import { guideInfo, guideLink, guides, type Guide } from "./src/site";

/** Store listings and help links remain readable in both languages with JavaScript disabled. */
export function publicGuides(brand: URL, languageEntry: URL): Plugin {
  let languageScript: string;
  return {
    name: "public-guides",
    apply: "build",
    enforce: "post",
    buildStart() {
      languageScript = this.emitFile({
        type: "chunk", id: fileURLToPath(languageEntry),
      });
    },
    generateBundle(_, bundle) {
      const entry = Object.values(bundle).find(item => item.type === "chunk" && item.isEntry && item.viteMetadata?.importedCss.size);
      const styles = entry?.type === "chunk" ? entry.viteMetadata?.importedCss : undefined;
      if (!styles?.size) this.error("Missing site styles for the public guides");
      const art = (name: string) => "/" + this.getFileName(this.emitFile({
        type: "asset", name, source: readFileSync(new URL(name, brand)),
      }));
      const logo = art("wordmark.svg");
      const owl = art("owl.webp");
      const languages = ["sv", "en"] as const;
      for (const guide of Object.keys(guides) as Guide[]) {
        for (const language of languages) {
          const { title, description } = guideInfo(language, guide);
          const path = guideLink(language, guide);
          const canonical = SITE_ORIGIN + path;
          const html = renderToStaticMarkup(<html lang={language}>
            <head>
              <meta charSet="utf-8"/>
              <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
              <title>{title + " · " + APP_NAME}</title>
              <meta name="description" content={description}/>
              <link rel="canonical" href={canonical}/>
              {languages.map(lang => <link key={lang} rel="alternate" hrefLang={lang} href={SITE_ORIGIN + guideLink(lang, guide)}/>)}
              <link rel="alternate" hrefLang="x-default" href={SITE_ORIGIN + guideLink(DEFAULT_LANGUAGE, guide)}/>
              <meta property="og:url" content={canonical}/>
              <meta property="og:locale" content={language === "en" ? "en_GB" : "sv_SE"}/>
              <meta property="og:title" content={title + " · " + APP_NAME}/>
              <meta property="og:description" content={description}/>
              <meta property="og:image" content={SITE_ORIGIN + "/owl.png"}/>
              <link rel="icon" href={owl}/>
              {Array.from(styles, file => <link key={file} rel="stylesheet" href={"/" + file}/>)}
              <script type="module" src={"/" + this.getFileName(languageScript)}/>
            </head>
            <body><div id="app">
              <LanguageContext value={language}>
                <GuidePage guide={guide} logo={logo} owl={owl}/>
              </LanguageContext>
            </div></body>
          </html>);
          const source = "<!doctype html>" + html;
          this.emitFile({ type: "asset", fileName: path.slice(1) + ".html", source });
          // Unprefixed app and store links also need the default language before JavaScript runs.
          if (language === DEFAULT_LANGUAGE) this.emitFile({ type: "asset", fileName: guide + ".html", source });
        }
      }
    },
  };
}
