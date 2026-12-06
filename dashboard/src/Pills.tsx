import { useIndicator } from "./motion/useIndicator";

/** A row of buttons that pick one option, with a legend. The chosen pill's
 * tint slides to the next one picked. */
export function Pills<T extends string>(
  props: Readonly<{
    legend: string;
    options: readonly T[];
    value: T;
    label: (option: T) => string;
    onChange: (value: T) => void;
  }>,
) {
  const row = useIndicator<HTMLDivElement>(
    'button[aria-pressed="true"]',
    props.value,
  );
  return (
    <fieldset className="pills">
      <legend>{props.legend}</legend>
      <div className="pills-row" ref={row}>
        <span className="pill-indicator" aria-hidden="true" />
        {props.options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={props.value === option}
            onClick={() => {
              props.onChange(option);
            }}
          >
            {props.label(option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
