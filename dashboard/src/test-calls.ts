/** The loop's calls on the VPN ticket the queue tests follow. */
import type { QueueCall } from "./api";

export const vpnCalls: QueueCall[] = [
  {
    id: "s1",
    turn: 1,
    tool: "lookup_requester",
    input: {},
    result: "Finance, Zurich; device LT-ABERG.",
    ok: true,
    time_sec: 0.6,
  },
  {
    id: "s2",
    turn: 2,
    tool: "record_decision",
    input: { path: "AUTO_FIX" },
    result: "Auto-fix: reset_vpn_profile",
    ok: true,
    time_sec: 0.9,
  },
];
