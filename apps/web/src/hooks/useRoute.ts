import { useCallback, useEffect, useState } from "react";

export type Route = "case" | "history";

function parse(hash: string): Route {
  return hash.replace(/^#\/?/, "") === "history" ? "history" : "case";
}

/** Two in-app pages on hash routes (#/case, #/history), so reload and back/forward work without a router. */
export function useRoute(): [Route, (next: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = useCallback((next: Route) => {
    if (parse(window.location.hash) !== next || !window.location.hash) window.location.hash = `/${next}`;
    setRoute(next);
  }, []);
  return [route, go];
}
