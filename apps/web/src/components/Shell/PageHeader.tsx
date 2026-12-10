import { Fragment, type ReactNode } from "react";

/** Page title row: 24px title, a quiet meta line, and the page's one primary action on the right. */
export function PageHeader({ title, meta, action }: { title: string; meta: readonly ReactNode[]; action?: ReactNode }) {
  return (
    <header className="page-head">
      <h1 className="page-head__title">{title}</h1>
      <p className="page-head__meta">
        {meta.map((m, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <span className="page-head__sep" aria-hidden>
                ·
              </span>
            )}
            <span className="num">{m}</span>
          </Fragment>
        ))}
      </p>
      {action && <div className="page-head__action">{action}</div>}
    </header>
  );
}
