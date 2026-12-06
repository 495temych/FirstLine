import type { AnchorHTMLAttributes } from "react";

/** BoardUI is written for Next.js; on Vite its links are plain anchors. */
export default function Link({
  children,
  ...props
}: Readonly<AnchorHTMLAttributes<HTMLAnchorElement>>) {
  return <a {...props}>{children}</a>;
}
