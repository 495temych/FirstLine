import { Num } from "./motion/Num";

/** A labelled range input, with what it means in a line under it if needed. */
export function Slider({
  id,
  label,
  value,
  shown,
  range,
  hint,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  value: number;
  shown: string;
  range: [number, number, number];
  hint?: string;
  onChange: (value: number) => void;
}>) {
  const [min, max, step] = range;
  return (
    <div className="slider">
      <label htmlFor={id}>
        {label}{" "}
        <output htmlFor={id}>
          <Num value={shown} />
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
      {hint && (
        <small id={`${id}-hint`} className="slider-hint">
          {hint}
        </small>
      )}
    </div>
  );
}
