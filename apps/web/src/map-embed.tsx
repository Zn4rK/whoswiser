import { createRoot } from "react-dom/client";
import { QuizMap, type QuizMapProps } from "./quiz-map";
import type { MapPoint } from "@whoswiser/shared";

type Bridge = { postMessage: (json: string) => void };
type Embed = Window & {
  QuizMap?: Bridge;
  webkit?: { messageHandlers?: { quizMap?: Bridge } };
  setQuizMap?: (props: Omit<QuizMapProps, "onPin" | "language">) => void;
};

const page: Embed = window;
const language = new URLSearchParams(location.search).get("lang") === "sv" ? "sv" : "en";
document.documentElement.lang = language;
const root = createRoot(document.getElementById("map")!);
function pin(point: MapPoint) {
  const bridge = page.QuizMap ?? page.webkit?.messageHandlers?.quizMap;
  bridge?.postMessage(JSON.stringify(point));
}

// The native host supplies only public geometry and its own draft. This page
// never receives player names, room ids, account tokens or the question text.
page.setQuizMap = props => root.render(<QuizMap {...props} language={language} onPin={pin} />);
