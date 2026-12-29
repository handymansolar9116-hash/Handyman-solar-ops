import { ENTITIES, SOUTHERN_STATES } from "./constants";
import type {
  EntityId,
  LeadIntent,
  MalaysianState,
  RoutingMatch,
  RoutingRule,
  Segment,
  SimulateLeadInput,
} from "./types";

export const DEFAULT_ROUTING_RULES: RoutingRule[] = [
  {
    id: "rule_om_training",
    name: "O&M, servicing, and training → Dr. Solar",
    description:
      "Operations, maintenance, servicing, and academy enquiries are owned by Dr. Solar across Peninsular Malaysia.",
    enabled: true,
    priority: 10,
    targetEntityId: "drsolar",
    segments: ["O&M", "Training Academy"],
    states: [],
    intents: ["om", "training"],
    keywords: ["o&m", "maintenance", "servicing", "cleaning", "training", "academy"],
  },
  {
    id: "rule_commercial",
    name: "Commercial, industrial, and EPCC → Handyman Group",
    description:
      "Commercial, industrial, BIPV, solar farm, and EPCC enquiries are owned by Handyman Group.",
    enabled: true,
    priority: 20,
    targetEntityId: "handyman",
    segments: ["Commercial", "EPCC", "Solar Farm"],
    states: [],
    intents: ["sales", "epcc", "solar_farm"],
    keywords: ["commercial", "industrial", "factory", "epcc", "bipv", "solar farm"],
  },
  {
    id: "rule_epcc_farm",
    name: "EPCC and solar farm → Handyman Group",
    description:
      "Utility-scale, solar farm, and EPCC work for investors is delivered by the parent company.",
    enabled: true,
    priority: 20,
    targetEntityId: "handyman",
    segments: ["EPCC", "Solar Farm"],
    states: [],
    intents: ["epcc", "solar_farm"],
    keywords: ["epcc", "solar farm", "utility", "investor"],
  },
  {
    id: "rule_south_install",
    name: "Southern Malaysia installation → Genesis Solar",
    description:
      "Installation jobs in Johor, Melaka, and Negeri Sembilan are handed to Genesis Solar Energy.",
    enabled: true,
    priority: 30,
    targetEntityId: "genesis",
    segments: [],
    states: ["Johor", "Melaka", "Negeri Sembilan"],
    intents: ["installation"],
    keywords: ["install", "installation", "southern"],
  },
  {
    id: "rule_central_north_install",
    name: "Central / northern installation → Handyman Group",
    description:
      "Installation jobs outside the southern states are executed by Handyman Group.",
    enabled: true,
    priority: 40,
    targetEntityId: "handyman",
    segments: [],
    states: [],
    intents: ["installation"],
    keywords: ["install", "installation"],
  },
  {
    id: "rule_sales",
    name: "Residential solar sales → MagGen Energy",
    description:
      "New residential sales leads are owned by the MagGen Energy sales team.",
    enabled: true,
    priority: 50,
    targetEntityId: "maggen",
    segments: ["Residential"],
    states: [],
    intents: ["sales"],
    keywords: ["quote", "quotation", "residential", "commercial", "sales"],
  },
];

function matchesList<T>(ruleValues: T[], value: T): boolean {
  return ruleValues.length === 0 || ruleValues.includes(value);
}

function keywordHit(rule: RoutingRule, notes: string): boolean {
  if (rule.keywords.length === 0) return true;
  const haystack = notes.toLowerCase();
  if (!haystack.trim()) return true;
  return rule.keywords.some((keyword) => haystack.includes(keyword.toLowerCase()));
}

export function routeLead(
  input: SimulateLeadInput,
  rules: RoutingRule[],
): RoutingMatch {
  const notes = `${input.notes ?? ""} ${input.customerName}`.trim();
  const ordered = [...rules]
    .filter((rule) => rule.enabled)
    .sort((a, b) => a.priority - b.priority);

  for (const rule of ordered) {
    const segmentOk = matchesList(rule.segments, input.segment);
    const stateOk = matchesList(rule.states, input.state);
    const intentOk = matchesList(rule.intents, input.intent);
    const keywordsOk =
      rule.keywords.length === 0 ||
      keywordHit(rule, notes) ||
      rule.intents.includes(input.intent) ||
      rule.segments.includes(input.segment);

    if (segmentOk && stateOk && intentOk && keywordsOk) {
      return {
        entityId: rule.targetEntityId,
        ruleId: rule.id,
        ruleName: rule.name,
        reason: `${rule.name}. ${rule.description}`,
      };
    }
  }

  return fallbackRoute(input.segment, input.state, input.intent);
}

export function fallbackRoute(
  segment: Segment,
  state: MalaysianState,
  intent: LeadIntent,
): RoutingMatch {
  if (segment === "O&M" || segment === "Training Academy" || intent === "om" || intent === "training") {
    return {
      entityId: "drsolar",
      ruleId: null,
      ruleName: "Fallback: Dr. Solar",
      reason: "O&M and training default to Dr. Solar.",
    };
  }
  if (
    segment === "Commercial" ||
    segment === "EPCC" ||
    segment === "Solar Farm" ||
    intent === "epcc" ||
    intent === "solar_farm"
  ) {
    return {
      entityId: "handyman",
      ruleId: null,
      ruleName: "Fallback: Handyman Group",
      reason: "Commercial, EPCC, and solar farm work defaults to Handyman Group.",
    };
  }
  if (intent === "installation") {
    const south = SOUTHERN_STATES.includes(state);
    return {
      entityId: south ? "genesis" : "handyman",
      ruleId: null,
      ruleName: south ? "Fallback: Genesis Solar" : "Fallback: Handyman Group",
      reason: south
        ? "Southern installation defaults to Genesis Solar."
        : "Central and northern installation defaults to Handyman Group.",
    };
  }
  return {
    entityId: "maggen",
    ruleId: null,
    ruleName: "Fallback: MagGen Energy",
    reason: "B2B and B2C sales default to MagGen Energy.",
  };
}

export function installerForState(state: MalaysianState): EntityId {
  return SOUTHERN_STATES.includes(state) ? "genesis" : "handyman";
}

export function entityLabel(entityId: EntityId): string {
  return ENTITIES[entityId].legalName;
}
