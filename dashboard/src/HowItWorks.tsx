import { useState } from "react";
import {
  type Example,
  type Line,
  type Overview,
  type RoutePath,
  type StationInfo,
} from "./api";
import { pathLabels } from "./format";

const ARRIVE = "arrive";
const ARRIVAL: StationInfo = {
  name: "A ticket arrives",
  does: "A request comes in from the service desk or the Assistant: a title, a description and who sent it.",
  cannot: "Nothing has been decided yet.",
  code: "start_triage in backend/main.py, load_batch in backend/queue_board.py",
  gate: false,
};

interface Selected {
  node: string;
  path: RoutePath;
}

function Stop(
  props: Readonly<{
    node: string;
    info: StationInfo;
    path: RoutePath;
    selected: Selected;
    onSelect: (selected: Selected) => void;
  }>,
) {
  const pressed =
    props.selected.node === props.node && props.selected.path === props.path;
  return (
    <li className={props.info.gate ? "map-stop gate" : "map-stop"}>
      <button
        type="button"
        aria-pressed={pressed}
        onClick={() => {
          props.onSelect({ node: props.node, path: props.path });
        }}
      >
        <span className="map-dot" aria-hidden="true" />
        <span>{props.info.name}</span>
        {props.info.gate && (
          <span className="sr-only"> (a person decides)</span>
        )}
      </button>
    </li>
  );
}

function RouteMap(
  props: Readonly<{
    overview: Overview;
    selected: Selected;
    onSelect: (selected: Selected) => void;
  }>,
) {
  const { overview, selected } = props;
  const stop = (node: string, path: RoutePath, info?: StationInfo) => (
    <Stop
      key={`${path}-${node}`}
      node={node}
      info={info ?? overview.stations[node]}
      path={path}
      selected={selected}
      onSelect={props.onSelect}
    />
  );
  const trunkPath = selected.path;
  return (
    <div className="map" aria-label="The route a ticket takes">
      <ol className="map-trunk">
        {stop(ARRIVE, trunkPath, ARRIVAL)}
        {overview.trunk.map((node) => stop(node, trunkPath))}
      </ol>
      <ul className="map-lines">
        {overview.lines.map((line: Line) => (
          <li
            key={line.path}
            className={`map-line path-${line.path}`}
            data-active={line.path === selected.path}
          >
            <h3 className="map-line-name">{line.label}</h3>
            <p className="map-means">{line.means}</p>
            <ol className="map-stops">
              {line.stations.map((node) => stop(node, line.path))}
              <li className="map-end">Done</li>
            </ol>
            {line.otherwise.length > 0 && (
              <>
                <p className="map-otherwise-when">{line.otherwise_when}</p>
                <ol className="map-stops otherwise">
                  {line.otherwise.map((node) => stop(node, line.path))}
                  <li className="map-end">Done</li>
                </ol>
              </>
            )}
            {line.otherwise.length === 0 && line.otherwise_when && (
              <p className="map-otherwise-when">{line.otherwise_when}.</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the example ticket shows at this station, if anything. */
function seenHere(node: string, example: Example, path: RoutePath) {
  switch (node) {
    case ARRIVE:
      return `"${example.title}", a ${example.family.toLowerCase()} ticket.`;
    case "retrieve":
      return example.retrieved.length
        ? `It matched ${example.retrieved.join(" and ")}.`
        : "Nothing matched well enough, so no playbook was used.";
    case "triage":
      return `It found the likely cause, ${example.cause.toLowerCase()}, and chose ${pathLabels[path].toLowerCase()}.`;
    case "confirm_fix":
    case "execute_tool":
      return example.tool ? `The fix is ${example.tool}.` : null;
    case "confirm_ticket":
    case "create_ticket":
      return example.queue ? `The ticket goes to ${example.queue}.` : null;
    case "self_serve_wait":
      return example.retrieved.length
        ? `The steps come from ${example.retrieved[0]}.`
        : null;
    default:
      return null;
  }
}

function StationPanel(
  props: Readonly<{ overview: Overview; selected: Selected }>,
) {
  const { node, path } = props.selected;
  const info = node === ARRIVE ? ARRIVAL : props.overview.stations[node];
  const example = props.overview.examples[path];
  const seen = example ? seenHere(node, example, path) : null;
  return (
    <aside className="map-panel" aria-live="polite" aria-label="Station">
      <h3>{info.name}</h3>
      {info.gate && <p className="gate-note">A person decides here.</p>}
      <dl>
        <div>
          <dt>What happens</dt>
          <dd>{info.does}</dd>
        </div>
        <div>
          <dt>What it can't do</dt>
          <dd>{info.cannot}</dd>
        </div>
        {example && seen && (
          <div>
            <dt>In a real ticket</dt>
            <dd>
              {seen} <code>{example.id}</code>
            </dd>
          </div>
        )}
        {node === "enforce" && (
          <div>
            <dt>The rules, in the order they run</dt>
            <dd>
              <ul className="rule-list">
                {props.overview.rules.map((rule) => (
                  <li key={rule.name}>
                    <strong>{rule.name}</strong>: {rule.does}{" "}
                    <code>{rule.code}</code>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        <div>
          <dt>Where in the code</dt>
          <dd>
            <code>{info.code}</code>
          </dd>
        </div>
      </dl>
    </aside>
  );
}

function Follow(
  props: Readonly<{
    overview: Overview;
    path: RoutePath;
    onChange: (path: RoutePath) => void;
  }>,
) {
  return (
    <fieldset className="follow">
      <legend>Follow a ticket that took this path</legend>
      {props.overview.lines.map((line) => (
        <label key={line.path} className={`path-${line.path}`}>
          <input
            type="radio"
            name="follow"
            checked={props.path === line.path}
            onChange={() => {
              props.onChange(line.path);
            }}
          />
          {line.label}
        </label>
      ))}
      {!props.overview.examples[props.path] && (
        <p className="quiet">
          The latest development run has no correctly handled ticket on this
          path, so there's no example to follow.
        </p>
      )}
    </fieldset>
  );
}

/** The same station on the new path, or "Decide" if that path doesn't pass it. */
function stillOnRoute(
  overview: Overview,
  node: string,
  path: RoutePath,
  decide: string,
) {
  const line = overview.lines.find((l) => l.path === path);
  const route = [
    ARRIVE,
    ...overview.trunk,
    ...(line?.stations ?? []),
    ...(line?.otherwise ?? []),
  ];
  return route.includes(node) ? node : decide;
}

/** The route a request takes: the loop investigates before it decides, one call
 * decides at once. Pick a station to see what
 * happens there, what it can't do and where it lives in the code. */
export function Route({
  overview: base,
  loop,
}: Readonly<{ overview: Overview; loop: boolean }>) {
  const decide = loop ? "investigate" : "triage";
  const overview: Overview = {
    ...base,
    trunk: base.trunk.map((node) => (node === "triage" ? decide : node)),
  };
  const [selected, setSelected] = useState<Selected>({
    node: decide,
    path: "AUTO_FIX",
  });
  const node =
    overview.trunk.includes(selected.node) || selected.node === ARRIVE
      ? selected.node
      : stillOnRoute(overview, selected.node, selected.path, decide);
  const shown = { ...selected, node };
  return (
    <div className="how-route">
      <Follow
        overview={overview}
        path={shown.path}
        onChange={(path) => {
          setSelected({
            node: stillOnRoute(overview, shown.node, path, decide),
            path,
          });
        }}
      />
      <div className="map-layout">
        <RouteMap overview={overview} selected={shown} onSelect={setSelected} />
        <StationPanel overview={overview} selected={shown} />
      </div>
    </div>
  );
}
