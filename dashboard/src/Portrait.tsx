/* Drawn portraits of the story's people, after FinLens's: flat shapes, a hint
   of a face and no more, so they read as roles, not as real people. FirstLine
   itself is its mark. Decorative: the name always sits beside them. */
import { useId } from "react";
import type { Actor } from "./story";

type Hair = "long" | "short" | "bun" | "curly";

interface Look {
  skin: string;
  hair: Hair;
  hairColor: string;
  shirt: string;
  collar: string;
  glasses?: boolean;
  beard?: boolean;
}

const LOOKS: Record<Exclude<Actor, "firstline">, Look> = {
  mia: {
    skin: "#e9c2a0",
    hair: "long",
    hairColor: "#4a2f22",
    shirt: "#2f6fdf",
    collar: "#dbe7ff",
  },
  lars: {
    skin: "#f1d2b8",
    hair: "short",
    hairColor: "#c79a55",
    shirt: "#3b3a4a",
    collar: "#8f7ef0",
    beard: true,
  },
  petra: {
    skin: "#d7a988",
    hair: "bun",
    hairColor: "#2b2220",
    shirt: "#5b4bd6",
    collar: "#ffffff",
    glasses: true,
  },
  jonas: {
    skin: "#a9765c",
    hair: "curly",
    hairColor: "#1d1714",
    shirt: "#1f6f5c",
    collar: "#c9f0e2",
    glasses: true,
  },
};

function HairBack({ look }: Readonly<{ look: Look }>) {
  if (look.hair === "long") {
    return (
      <path
        d="M19 30c0-10 6-17 13-17s13 7 13 17v16H19z"
        fill={look.hairColor}
      />
    );
  }
  if (look.hair === "bun") {
    return <circle cx="32" cy="12" r="5.5" fill={look.hairColor} />;
  }
  return null;
}

function HairFront({ look }: Readonly<{ look: Look }>) {
  const fill = look.hairColor;
  switch (look.hair) {
    case "long":
      return (
        <path
          d="M21 29c1-7 5-11 11-11s10 4 11 11c-4-1-8-4-10-7-2 3-7 6-12 7z"
          fill={fill}
        />
      );
    case "short":
      return (
        <path
          d="M21 27c0-7 5-11 11-11s11 4 11 11c-2-3-5-5-11-5s-9 2-11 5z"
          fill={fill}
        />
      );
    case "bun":
      return (
        <path
          d="M21 28c0-7 5-12 11-12s11 5 11 12c-3-4-7-6-11-6s-8 2-11 6z"
          fill={fill}
        />
      );
    case "curly":
      return (
        <g fill={fill}>
          {[22, 26.5, 31, 35.5, 40].map((x, i) => (
            <circle key={x} cx={x} cy={i % 2 ? 18.5 : 20.5} r="4.6" />
          ))}
        </g>
      );
  }
}

function Eyes({ glasses }: Readonly<{ glasses?: boolean }>) {
  if (glasses) {
    return (
      <g fill="none" stroke="#242424" strokeWidth="1.4">
        <circle cx="27.5" cy="29.5" r="3.4" />
        <circle cx="36.5" cy="29.5" r="3.4" />
        <path d="M30.9 29.5h2.2" />
      </g>
    );
  }
  return (
    <g fill="#242424">
      <circle cx="27.8" cy="29.5" r="1.2" />
      <circle cx="36.2" cy="29.5" r="1.2" />
    </g>
  );
}

/** FirstLine itself, for the steps the agent takes. */
export function FirstLineMark({ size = 40 }: Readonly<{ size?: number }>) {
  return (
    <svg
      className="portrait"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="32" fill="var(--accent)" />
      <text
        x="32"
        y="39"
        textAnchor="middle"
        fontSize="20"
        fontWeight="700"
        fill="#ffffff"
      >
        FL
      </text>
    </svg>
  );
}

export function Portrait({
  who,
  size = 40,
}: Readonly<{ who: Actor; size?: number }>) {
  const clip = useId();
  if (who === "firstline") return <FirstLineMark size={size} />;
  const look = LOOKS[who];
  return (
    <svg
      className="portrait"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clip}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="32" fill="var(--portrait-bg)" />
      <g clipPath={`url(#${clip})`}>
        <HairBack look={look} />
        <path d="M10 64c0-13 10-21 22-21s22 8 22 21z" fill={look.shirt} />
        <path d="M27 43l5 7 5-7z" fill={look.collar} />
        <rect x="28" y="36" width="8" height="8" rx="3" fill={look.skin} />
        <ellipse cx="32" cy="29" rx="10.5" ry="12" fill={look.skin} />
        {look.beard && (
          <path
            d="M22.5 31c1 7 5 10 9.5 10s8.5-3 9.5-10c-2 3-5 4-9.5 4s-7.5-1-9.5-4z"
            fill={look.hairColor}
            opacity="0.85"
          />
        )}
        <HairFront look={look} />
        <Eyes glasses={look.glasses} />
      </g>
    </svg>
  );
}
