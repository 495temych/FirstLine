/** What a view shows while its data loads: the shape of the slides to come, so
 * the page doesn't jump when they arrive. Working shows it, as the brand asks;
 * the pulse stops under reduced motion. The pattern follows transitions.dev's
 * "skeleton loader and reveal". */
export function Loading({
  label,
  slides = 2,
}: Readonly<{ label: string; slides?: number }>) {
  return (
    <div className="deck" role="status" aria-label={label}>
      {Array.from({ length: slides }, (_, i) => (
        <div key={i} className="slide skeleton" aria-hidden="true">
          <span className="skeleton-line skeleton-kicker" />
          <span className="skeleton-line skeleton-title" />
          <span className="skeleton-line skeleton-title short" />
          <span className="skeleton-block" />
        </div>
      ))}
    </div>
  );
}
