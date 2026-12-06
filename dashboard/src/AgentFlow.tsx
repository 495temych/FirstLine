/* The agent's route as a live graph, drawn with React Flow (MIT, reactflow.dev).
   The route is a fixed workflow, with the agent's loop in the middle: the
   "decide" station is the agent itself, saying what it's doing line by line,
   with its four lookups hanging below it. The edge to a tool it's calling moves,
   and a tool it used keeps its colour and a count. Each station shows what it
   found and how many of the batch's tickets are there now. The graph is a
   picture: the same route is read out as a list and in words below it. */
import { useMemo } from "react";
import { useNarrow } from "./useNarrow";
import {
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  RiHistoryLine,
  RiSearchLine,
  RiSparkling2Line,
  RiTerminalBoxLine,
  RiUserSearchLine,
} from "@remixicon/react";
import type { QueueTicket } from "./api";
import {
  logOf,
  TOOLS,
  toolsOf,
  type LogLine,
  type ToolState,
} from "./agentLoop";
import { crowdOf, stationsOf, type FlowNode } from "./flowSteps";

// React Flow's node data must be plain records, which interfaces aren't.
/* eslint-disable @typescript-eslint/consistent-type-definitions */
type StationData = {
  node: FlowNode;
  here: number;
  vertical: boolean;
  exit?: boolean;
};
type AgentData = {
  node: FlowNode;
  here: number;
  vertical: boolean;
  log: LogLine[];
};
type ToolData = {
  tool: string;
  blurb: string;
  state: ToolState;
  count: number;
  vertical: boolean;
};
/* eslint-enable @typescript-eslint/consistent-type-definitions */
type StationNode = Node<StationData, "station">;
type AgentNode = Node<AgentData, "agent">;
type ToolNode = Node<ToolData, "tool">;
type AnyNode = StationNode | AgentNode | ToolNode;

const LOG_LINES = 4; // the agent shows its latest lines, as a log does

function Here({ here }: Readonly<{ here: number }>) {
  if (here === 0) return null;
  return (
    <span className="flow-here">
      {here} {here === 1 ? "ticket" : "tickets"} here
    </span>
  );
}

function Station({ data }: NodeProps<StationNode>) {
  const { node, here, vertical, exit } = data;
  const into = vertical ? Position.Top : Position.Left;
  const out = vertical ? Position.Bottom : Position.Right;
  // The ways off the line leave by the side away from the agent's tools.
  const side = vertical ? Position.Right : Position.Top;
  const back = vertical ? Position.Left : Position.Bottom;
  return (
    <div
      className={`flow-station flow-${node.state}${exit ? " flow-off" : ""}`}
    >
      <Handle
        type="target"
        position={exit ? back : into}
        isConnectable={false}
      />
      <span className="flow-box">
        <span className="flow-label">{node.label}</span>
        {node.found && <span className="flow-found">{node.found}</span>}
      </span>
      <Here here={here} />
      {!exit && (
        <>
          <Handle
            type="source"
            position={out}
            id="next"
            isConnectable={false}
          />
          <Handle
            type="source"
            position={side}
            id="off"
            isConnectable={false}
          />
        </>
      )}
    </div>
  );
}

function Agent({ data }: NodeProps<AgentNode>) {
  const { node, here, vertical, log } = data;
  const shown = log.slice(-LOG_LINES);
  return (
    <div className={`flow-agent flow-${node.state}`}>
      <Handle
        type="target"
        position={vertical ? Position.Top : Position.Left}
        isConnectable={false}
      />
      <div className="agent-head">
        <span className="agent-mark">
          <RiSparkling2Line />
        </span>
        <span>
          <span className="agent-name">Agent</span>
          <span className="agent-meta">
            Model loop · {TOOLS.length} lookups
          </span>
        </span>
      </div>
      <ol className="agent-log">
        {shown.map((line) => (
          <li key={line.key} className={`agent-line ${line.state}`}>
            <span className="agent-dot" />
            {line.code ? <code>{line.text}</code> : <span>{line.text}</span>}
          </li>
        ))}
      </ol>
      {node.found && <p className="agent-found">{node.found}</p>}
      <Here here={here} />
      <Handle
        type="source"
        position={vertical ? Position.Bottom : Position.Right}
        id="next"
        isConnectable={false}
      />
      <Handle
        type="source"
        position={vertical ? Position.Right : Position.Bottom}
        id="tools"
        isConnectable={false}
      />
    </div>
  );
}

const TOOL_ICONS: Record<string, typeof RiSearchLine> = {
  search_kb: RiSearchLine,
  lookup_requester: RiUserSearchLine,
  find_similar_incidents: RiHistoryLine,
  run_check: RiTerminalBoxLine,
};

function Tool({ data }: NodeProps<ToolNode>) {
  const Icon = TOOL_ICONS[data.tool] ?? RiSearchLine;
  return (
    <div className={`flow-tool ${data.state}`}>
      <Handle
        type="target"
        position={data.vertical ? Position.Left : Position.Top}
        isConnectable={false}
      />
      <Icon className="tool-icon" />
      <span>
        <code className="tool-name">{data.tool}</code>
        <span className="tool-blurb">{data.blurb}</span>
      </span>
      {data.count > 0 && <span className="tool-count">×{data.count}</span>}
    </div>
  );
}

const nodeTypes = { station: Station, agent: Agent, tool: Tool };

// Where things sit: stations along the line, the agent wider and taller, its
// tools in a row under it, and the ways off the line above it.
const ACROSS = { step: 184, agent: 300, gap: 60, tool: 168, toolsY: 210 };
const DOWN = { step: 112, agent: 296, side: 210, tool: 64 };

function positions(stations: FlowNode[], vertical: boolean) {
  const at: Record<string, { x: number; y: number }> = {};
  let along = 0;
  for (const node of stations) {
    const agent = node.key === "decide";
    at[node.key] = vertical
      ? { x: 0, y: along }
      : { x: along, y: agent ? -60 : 0 };
    if (vertical) along += agent ? DOWN.agent : DOWN.step;
    else along += agent ? ACROSS.agent + ACROSS.gap : ACROSS.step;
  }
  return at;
}

function layout(
  ticket: QueueTicket,
  tickets: QueueTicket[],
  bar: number,
  vertical: boolean,
  active?: string,
): { nodes: AnyNode[]; edges: Edge[] } {
  const stations = stationsOf(ticket, bar);
  const crowd = crowdOf(tickets, bar);
  const at = positions(stations, vertical);
  const nodes: AnyNode[] = stations.map((node): AnyNode => {
    const position = at[node.key];
    const here = crowd[node.key] ?? 0;
    if (node.key === "decide") {
      const log = logOf(ticket, active);
      return {
        id: node.key,
        type: "agent",
        position,
        data: { node, here, vertical, log },
      };
    }
    return {
      id: node.key,
      type: "station",
      position,
      data: { node, here, vertical },
    };
  });
  const edges: Edge[] = stations.slice(1).map((node, i) => {
    const from = stations[i];
    return {
      id: `${from.key}-${node.key}`,
      source: from.key,
      sourceHandle: "next",
      target: node.key,
      animated: node.state === "running",
      className: from.state === "done" ? "flow-edge done" : "flow-edge",
    };
  });
  for (const node of stations) {
    if (!node.exit) continue;
    const id = node.key === "technician" ? "rejected" : `${node.key}-off`;
    const taken = node.exit.taken;
    const base = at[node.key];
    nodes.push({
      id,
      type: "station",
      position: vertical
        ? { x: DOWN.side, y: base.y }
        : { x: base.x, y: base.y - 120 },
      data: {
        node: {
          key: id,
          label: node.exit.label,
          state: taken ? "gate" : "idle",
        },
        here: crowd[id] ?? 0,
        vertical,
        exit: true,
      },
    });
    edges.push({
      id: `${node.key}-${id}`,
      source: node.key,
      sourceHandle: "off",
      target: id,
      className: taken ? "flow-edge off taken" : "flow-edge off",
    });
  }
  const agent = at.decide;
  const tools = toolsOf(ticket, active);
  const span = (TOOLS.length - 1) * ACROSS.tool;
  TOOLS.forEach(({ tool, blurb }, i) => {
    const { state, count } = tools[tool];
    nodes.push({
      id: tool,
      type: "tool",
      position: vertical
        ? { x: DOWN.side, y: agent.y + i * DOWN.tool }
        : {
            x: agent.x + ACROSS.agent / 2 - span / 2 + i * ACROSS.tool - 75,
            y: ACROSS.toolsY,
          },
      data: { tool, blurb, state, count, vertical },
    });
    edges.push({
      id: `decide-${tool}`,
      source: "decide",
      sourceHandle: "tools",
      target: tool,
      animated: state === "active",
      className: `flow-edge tool ${state}`,
    });
  });
  return { nodes, edges };
}

export function AgentFlow(
  props: Readonly<{
    ticket: QueueTicket;
    tickets: QueueTicket[];
    bar: number;
    /** The call a replay is on, whose edge moves. */
    active?: string;
  }>,
) {
  const vertical = useNarrow();
  const { ticket, tickets, bar, active } = props;
  const { nodes, edges } = useMemo(
    () => layout(ticket, tickets, bar, vertical, active),
    [ticket, tickets, bar, vertical, active],
  );
  return (
    <div
      className={vertical ? "agent-flow vertical" : "agent-flow"}
      aria-hidden="true"
    >
      {/* A new layout is fitted afresh, so it remounts when the page turns narrow. */}
      <ReactFlow
        key={vertical ? "down" : "across"}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.06, maxZoom: 1 }}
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
  );
}
