import { splitUnbreakable } from "../../lib/text";

/** Prose where file names and FY labels never break at their hyphens. */
export function Prose({ text }: { text: string }) {
  return (
    <>
      {splitUnbreakable(text).map((p, i) =>
        p.keep ? (
          <span key={i} className="nowrap fname">
            {p.text}
          </span>
        ) : (
          p.text
        ),
      )}
    </>
  );
}
