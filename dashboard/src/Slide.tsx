import type { ReactNode } from "react";
import { Num } from "./motion/Num";

/** One slide of a view's story: a kicker naming what kind of slide it is, a
 * headline that makes one claim with its number, a few figures or one visual, and
 * a basis band naming what it stands on, with its total. `docs/DEMO.md` says why. */
export function Slide({
  id,
  kicker,
  title,
  basis,
  total,
  tone,
  children,
}: Readonly<{
  id: string;
  kicker: string;
  title: ReactNode;
  basis?: ReactNode;
  total?: ReactNode;
  tone?: "dark";
  children?: ReactNode;
}>) {
  return (
    <section
      className={`slide${tone === "dark" ? " slide-dark" : ""}`}
      aria-labelledby={id}
    >
      <p className="slide-kicker">{kicker}</p>
      <h2 id={id} className="slide-title">
        {title}
      </h2>
      {children && <div className="slide-body">{children}</div>}
      {(basis ?? total) && (
        <footer className="slide-basis">
          <span>{basis}</span>
          {total && <strong>{total}</strong>}
        </footer>
      )}
    </section>
  );
}

/** A big figure with what it is under it, as a slide's few numbers. */
export function Figure({
  value,
  label,
  tone,
}: Readonly<{
  value: string;
  label: ReactNode;
  tone?: "employee" | "desk" | "cost" | "net";
}>) {
  return (
    <div className={tone ? `figure figure-${tone}` : "figure"}>
      <strong>
        <Num value={value} />
      </strong>
      <span>{label}</span>
    </div>
  );
}

export function Figures({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="figures">{children}</div>;
}
