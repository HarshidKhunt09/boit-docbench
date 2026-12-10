export function Onboarding() {
  const steps = [
    { n: 1, title: "Add the case documents", body: "Drop PDFs, text, CSVs or scanned images on the left. Each file is read and checked; unusable files are listed with the reason." },
    { n: 2, title: "Describe the check", body: "Write what to look for, or start from an example such as comparing the application form with its supporting documents." },
    { n: 3, title: "Review cited findings", body: "Every finding links to the exact quote in its source. Click a source to see it highlighted, then copy the result as Markdown or JSON." },
  ];
  return (
    <section className="onboarding" aria-label="How DocBench works">
      <ol className="onboarding__steps">
        {steps.map((s) => (
          <li key={s.n}>
            <span className="onboarding__n num">{s.n}</span>
            <div>
              <p className="onboarding__title">{s.title}</p>
              <p className="onboarding__body">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="onboarding__note">
        A synthetic loan case (application form, trade licence, financials, bank statement scan, KYC note and a large policy) is in{" "}
        <code>test-files/valid</code>. Files that should be rejected are in <code>test-files/invalid</code>.
      </p>
    </section>
  );
}
