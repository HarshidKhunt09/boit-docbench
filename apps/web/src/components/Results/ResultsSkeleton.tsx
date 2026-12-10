export function ResultsSkeleton() {
  return (
    <div className="card results-skeleton" aria-hidden>
      <span className="sk sk--eyebrow" />
      <span className="sk sk--title" />
      <span className="sk sk--meta" />
      <div className="sk-tabs">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="sk sk--tab" />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="sk-card">
          <span className="sk sk--line" style={{ width: `${55 - i * 8}%` }} />
          <span className="sk sk--line" style={{ width: `${85 - i * 5}%` }} />
          <span className="sk sk--chips" />
        </div>
      ))}
    </div>
  );
}
