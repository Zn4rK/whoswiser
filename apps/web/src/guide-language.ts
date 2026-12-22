import { pageLanguage } from "./language";
import { guideLink, guidePath } from "./site";

// These pages are pre-rendered. Only the language switch needs a browser.
const language = pageLanguage();
const guide = guidePath(location.pathname);
if (guide && document.documentElement.lang !== language) {
  location.replace(guideLink(language, guide) + "?lang=" + language + location.hash);
}
