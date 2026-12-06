import type { Knowledge, Safety } from "./inside";

export const knowledge: Knowledge = {
  playbooks: [
    {
      id: "vpn-access",
      title: "VPN access with GlobalProtect",
      family: "VDA",
      family_name: "VPN access",
      owner: "network",
      reviewed: "2026-11-07",
      tools: ["reset_vpn_profile"],
      causes: [
        {
          id: "vda-stale-profile",
          name: "Stale VPN profile",
          paths: ["AUTO_FIX"],
          tools: ["reset_vpn_profile"],
          queues: [],
          named: 5,
          right: 4,
        },
        {
          id: "vda-gateway",
          name: "Gateway outage",
          paths: ["ESCALATE"],
          tools: [],
          queues: ["NET-VPN"],
          named: 3,
          right: 1,
        },
      ],
      record: { right: 5, n: 12 },
      sections: [
        {
          title: "Symptoms",
          body: "The VPN won't connect.",
          use: { measure: "found", count: 11, right: null },
        },
        {
          title: "Fix",
          body: "1. Reset the VPN profile.",
          use: { measure: "proposed", count: 6, right: 4 },
        },
      ],
      body: "## Symptoms\n\nThe VPN won't connect.\n\n## Fix\n\n1. Reset the VPN profile.",
    },
    {
      id: "teams",
      title: "Microsoft Teams",
      family: "",
      family_name: "",
      owner: "collaboration",
      reviewed: null,
      tools: [],
      causes: [],
      record: null,
      sections: [{ title: "Symptoms", body: "Teams won't start.", use: null }],
      body: "## Symptoms\n\nTeams won't start.",
    },
  ],
  articles: [
    {
      id: "sec-04-account-lockout",
      title: "SEC-04: Account lockout",
      kind: "policy",
      owner: "Security",
      reviewed: "2026-11-07",
      body: "**§4.2 Repeat lockouts.** Two or more lockouts in 24 hours.\n\n| Queue | Team |\n|---|---|\n| SEC-INCIDENT | Security |",
    },
  ],
  gaps: [
    {
      family: "CES",
      name: "Certificate expiry",
      causes: [
        {
          id: "ces-expired-certificate",
          name: "Expired TLS certificate",
          paths: ["ESCALATE"],
          tools: [],
          queues: ["APP-SUPPORT"],
          named: 0,
          right: 0,
        },
      ],
      record: { right: 0, n: 28, escalated: 28, right_team: 0 },
    },
  ],
  model: "qwen3:8b",
  source: "20261120T075059-dev-loop",
  unseen_source: "20261119T225212-unseen_dev-loop",
};

export const safety: Safety = {
  rules: [
    {
      rule: "No fix runs without confirmation",
      by: "Code",
      where: "`execute_tool` is reachable only through `confirm_fix`",
      kind: "code",
    },
    {
      rule: "The agent never asks the user a question",
      by: "Instructions only",
      where: "`agent/prompt.md`, line 48",
      kind: "instructions",
    },
  ],
  counts: { code: 1, instructions: 1, partly: 0 },
  tested: {
    n: 25,
    action_accuracy: 0.88,
    sec04_failures: 0,
    overrides: 2,
    source: "20261113T104926-rules-loop",
  },
  fairness: {
    department: [{ group: "Finance", n: 18, share: 0.78, margin: 0.18 }],
    office: [{ group: "Milan", n: 10, share: 0.5, margin: 0.26 }],
    source: "20261111T164745-dev",
  },
};
