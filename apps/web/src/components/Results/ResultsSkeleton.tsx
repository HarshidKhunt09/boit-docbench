const META = [56, 72, 40, 88];
const TABS = [64, 96, 84, 80, 72];
const ROWS = [72, 60, 66, 52];

/** Placeholder with the same frame as the results card: header, tabs, stat tiles and finding rows. */
export function ResultsSkeleton() {
  return (
    <div className="card results-skeleton" aria-hidden>
      <div className="results-skeleton__head">
        <div className="results-skeleton__title">
          <span className="sk" style={{ width: "48%", height: 16 }} />
          <span className="results-skeleton__meta">
            {META.map((w, i) => (
              <span key={i} className="sk" style={{ width: w }} />
            ))}
          </span>
        </div>
        <span className="results-skeleton__actions">
          <span className="sk results-skeleton__btn" style={{ width: 80 }} />
          <span className="sk results-skeleton__btn" style={{ width: 72 }} />
        </span>
      </div>
      <div className="results-skeleton__tabs">
        {TABS.map((w, i) => (
          <span key={i} className={`results-skeleton__tab${i === 0 ? " is-on" : ""}`}>
            <span className="sk" style={{ width: w }} />
          </span>
        ))}
      </div>
      <div className="results-skeleton__panel">
        <div className="results-skeleton__stats">
          {[0, 1, 2].map((i) => (
            <div key={i} className="results-skeleton__stat">
              <span className="sk" style={{ width: 72 }} />
              <span className="sk" style={{ width: 40, height: 24 }} />
              <span className="sk" style={{ width: "80%" }} />
            </div>
          ))}
        </div>
        <div className="results-skeleton__rows">
          {ROWS.map((w, i) => (
            <div key={i} className="results-skeleton__row">
              <span className="results-skeleton__dot" />
              <span className="sk" style={{ width: `${w}%` }} />
              <span className="sk results-skeleton__tag" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
