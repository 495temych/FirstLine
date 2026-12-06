import type { ImgHTMLAttributes } from "react";

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  alt: string;
  priority?: boolean;
};

/** BoardUI is written for Next.js; on Vite its images are plain img tags. */
export default function Image({ alt, priority, ...props }: Readonly<Props>) {
  return <img alt={alt} loading={priority ? "eager" : "lazy"} {...props} />;
}
