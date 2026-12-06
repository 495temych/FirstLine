/* FirstLine's architecture, drawn with React Flow, after FinLens's ArchFlow:
   zones of pieces, a request followed hop by hop with its path lit and the
   rest dimmed, and a piece picked for what it does and where its code is. A
   switch shows Azure, the prototype or the demo, so they can't be confused. The
   graph is a picture; the list of pieces under it is what a keyboard or
   screen reader uses. */
import { useEffect, useMemo, useState } from "react";
import {
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  RiCodeBoxLine,
  RiDatabase2Line,
  RiFileCopy2Line,
  RiFingerprintLine,
  RiFlowChart,
  RiGlobalLine,
  RiKey2Line,
  RiLineChartLine,
  RiPlayFill,
  RiRouterLine,
  RiSearchLine,
  RiServerLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiSparkling2Line,
  RiStopFill,
  RiToolsLine,
} from "@remixicon/react";
import {
  BUILDS,
  HOP_MS,
  type Architecture as Arch,
  type Build,
  type PieceIcon,
} from "./architectureData";
import { DEMO } from "./demo";
import { Pills } from "./Pills";
import { useNarrow } from "./useNarrow";

const ICONS: Record<PieceIcon, typeof RiGlobalLine> = {
  browser: RiGlobalLine,
  api: RiServerLine,
  graph: RiFlowChart,
  rules: RiShieldCheckLine,
  tools: RiToolsLine,
  search: RiSearchLine,
  store: RiDatabase2Line,
  trace: RiLineChartLine,
  model: RiSparkling2Line,
  files: RiFileCopy2Line,
  identity: RiFingerprintLine,
  key: RiKey2Line,
  gateway: RiRouterLine,
  guard: RiShieldKeyholeLine,
};

const BUILD_LABELS: Record<Build, string> = {
  azure: "Azure, planned",
  prototype: "Prototype, live",
  demo: "Demo, recorded",
};
const PIECE = { w: 200, h: 64, gap: 12, top: 40, pad: 12 };
const ZONE_GAP = 48;

// React Flow's node data must be plain records, which interfaces aren't.
/* eslint-disable @typescript-eslint/consistent-type-definitions */
type ZoneData = { label: string; where: string };
type PieceData = {
  vertical: boolean;
  name: string;
  role: string;
  icon: PieceIcon;
  lit: boolean;
  dim: boolean;
  picked: boolean;
};
/* eslint-enable @typescript-eslint/consistent-type-definitions */

function ZoneNode({ data }: NodeProps<Node<ZoneData, "zone">>) {
  return (
    <div className="arch-zone">
      <span className="arch-zone-label">{data.label}</span>
      <span className="arch-zone-where">{data.where}</span>
    </div>
  );
}

function PieceNode({ data }: NodeProps<Node<PieceData, "piece">>) {
  const Icon = ICONS[data.icon];
  const state = [
    "arch-piece",
    data.lit ? "lit" : "",
    data.dim ? "dim" : "",
    data.picked ? "picked" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={state}>
      <Handle
        type="target"
        position={data.vertical ? Position.Top : Position.Left}
        isConnectable={false}
      />
      <Icon className="arch-icon" />
      <span className="arch-text">
        <span className="arch-name">{data.name}</span>
        <span className="arch-role">{data.role}</span>
      </span>
      <Handle
        type="source"
        position={data.vertical ? Position.Bottom : Position.Right}
        isConnectable={false}
      />
    </div>
  );
}

const nodeTypes = { zone: ZoneNode, piece: PieceNode };

/** Zones side by side, or one under another on a phone, each piece in a
 * column inside its zone. Also returns how tall the drawing is. */
function layout(
  arch: Arch,
  lit: { pieces: string[]; links: string[] } | undefined,
  picked: string | undefined,
  vertical: boolean,
): { nodes: Node[]; edges: Edge[]; height: number } {
  const nodes: Node[] = [];
  let down = 0;
  arch.zones.forEach((zone, i) => {
    const inside = arch.pieces.filter((p) => p.zone === zone.id);
    const height =
      PIECE.top + inside.length * (PIECE.h + PIECE.gap) + PIECE.pad;
    nodes.push({
      id: `zone-${zone.id}`,
      type: "zone",
      position: vertical
        ? { x: 0, y: down }
        : { x: i * (PIECE.w + PIECE.pad * 2 + ZONE_GAP), y: 0 },
      width: PIECE.w + PIECE.pad * 2,
      height,
      data: { label: zone.label, where: zone.where },
      zIndex: -1,
    });
    inside.forEach((piece, j) => {
      nodes.push({
        id: piece.id,
        type: "piece",
        parentId: `zone-${zone.id}`,
        extent: "parent",
        position: { x: PIECE.pad, y: PIECE.top + j * (PIECE.h + PIECE.gap) },
        width: PIECE.w,
        height: PIECE.h,
        data: {
          vertical,
          name: piece.name,
          role: piece.role,
          icon: piece.icon,
          lit: lit?.pieces.includes(piece.id) ?? false,
          dim: lit ? !lit.pieces.includes(piece.id) : false,
          picked: piece.id === picked,
        },
      });
    });
    down += height + ZONE_GAP / 2;
  });
  const edges: Edge[] = arch.links.map((link) => {
    const on = lit?.links.includes(link.id) ?? false;
    let className = "arch-edge";
    if (lit) className += on ? " lit" : " dim";
    return {
      id: link.id,
      source: link.from,
      target: link.to,
      label: link.label,
      type: "smoothstep",
      animated: on,
      className,
      markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12 },
    };
  });
  return { nodes, edges, height: down };
}

/** Steps through a build's hops, one every HOP_MS, then stops. */
function useHops(count: number) {
  const [hop, setHop] = useState<number>();
  useEffect(() => {
    if (hop === undefined) return;
    const timer = setTimeout(() => {
      setHop(hop + 1 < count ? hop + 1 : undefined);
    }, HOP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [hop, count]);
  return [hop, setHop] as const;
}

/** The Architecture tab: where FirstLine runs, in each of its builds. The demo
 * opens on itself, so a visitor sees first what they're clicking. */
export function Architecture() {
  const [build, setBuild] = useState<Build>(DEMO ? "demo" : "azure");
  const arch = BUILDS[build];
  const [hop, setHop] = useHops(arch.hops.length);
  const [picked, setPicked] = useState<string>();
  const step = hop === undefined ? undefined : arch.hops.at(hop);
  const vertical = useNarrow();
  const { nodes, edges, height } = useMemo(
    () => layout(arch, step, picked, vertical),
    [arch, step, picked, vertical],
  );
  const piece = arch.pieces.find((p) => p.id === picked);
  const follow = build === "demo" ? "Follow the demo" : "Follow a request";

  return (
    <section className="how-goal arch" aria-labelledby="architecture">
      <h2 id="architecture">
        One agent, three places to run it: the client&apos;s Azure, the
        prototype, and a free demo that replays it.
      </h2>
      <Pills
        legend="Build"
        options={["azure", "prototype", "demo"] as const}
        value={build}
        label={(b) => BUILD_LABELS[b]}
        onChange={(next) => {
          setBuild(next);
          setHop(undefined);
          setPicked(undefined);
        }}
      />
      <p className="arch-summary">{arch.summary}</p>
      <div className="arch-play">
        <button
          type="button"
          onClick={() => {
            setPicked(undefined);
            setHop(hop === undefined ? 0 : undefined);
          }}
        >
          {hop === undefined ? (
            <RiPlayFill aria-hidden="true" />
          ) : (
            <RiStopFill aria-hidden="true" />
          )}
          {hop === undefined ? follow : "Stop"}
        </button>
        <p className="arch-hop" aria-live="polite">
          {step && hop !== undefined
            ? `${(hop + 1).toString()} of ${arch.hops.length.toString()}. ${step.text}`
            : ""}
        </p>
      </div>
      <div
        className="arch-flow"
        aria-hidden="true"
        // Down the page, the drawing is as tall as it needs, at full size.
        style={vertical ? { height: `${height.toString()}px` } : undefined}
      >
        <ReactFlow
          key={`${build}-${vertical ? "down" : "across"}`}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.04, maxZoom: 1, minZoom: 0.3 }}
          minZoom={0.3}
          onNodeClick={(_, node) => {
            if (node.type !== "piece") return;
            setHop(undefined);
            setPicked(node.id === picked ? undefined : node.id);
          }}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          panOnDrag={false}
          panOnScroll={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        />
      </div>
      <ul className="arch-pieces" aria-label="Pieces">
        {arch.pieces.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-pressed={p.id === picked}
              onClick={() => {
                setHop(undefined);
                setPicked(p.id === picked ? undefined : p.id);
              }}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
      {piece && (
        <div className="arch-detail">
          <p className="arch-detail-name">{piece.name}</p>
          <p>{piece.role}.</p>
          <p className="quiet">
            <RiCodeBoxLine aria-hidden="true" /> <code>{piece.code}</code>
          </p>
        </div>
      )}
    </section>
  );
}
