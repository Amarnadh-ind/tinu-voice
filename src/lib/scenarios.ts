// The three situations come from goals TinyPal already offers in its app.
// Each one gives Tinu the context a parent would otherwise have to explain
// out loud while holding a crying child.

export type ScenarioId = "tantrum-tv" | "bedtime" | "eating" | "open";

export interface Scenario {
  id: ScenarioId;
  title: string;
  goal: string;
  situation: string;
  // What Tinu should assume is happening when the call opens.
  context: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "tantrum-tv",
    title: "Meltdown when the TV goes off",
    goal: "Manage Tantrums",
    situation: "Screaming, maybe on the floor, right now.",
    context:
      "The parent just switched off the TV or tablet and the child is having a tantrum about it, likely right now.",
  },
  {
    id: "bedtime",
    title: "Keeps getting out of bed",
    goal: "Promote Better Sleep",
    situation: "Late at night, everyone is tired.",
    context:
      "It is late at night. The child keeps getting out of bed or calling for the parent and will not settle.",
  },
  {
    id: "eating",
    title: "Won't eat on their own",
    goal: "Encourage Independent Eating",
    situation: "Mealtime standoff at the table.",
    context:
      "It is mealtime. The child refuses to feed themselves and wants the parent to feed them, or is refusing the food.",
  },
  {
    id: "open",
    title: "Something else",
    goal: "Open question",
    situation: "Tell Tinu what's going on.",
    context: "The parent has not said what is happening yet. Ask them, briefly.",
  },
];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export interface ChildProfile {
  name: string;
  age: number;
}

export const DEFAULT_CHILD: ChildProfile = { name: "Sam", age: 4 };

export function cleanChild(input: unknown): ChildProfile {
  const raw = (input ?? {}) as Partial<ChildProfile>;
  const name =
    typeof raw.name === "string"
      ? raw.name.replace(/[^\p{L}\s'-]/gu, "").trim().slice(0, 20)
      : "";
  const age = Number(raw.age);
  return {
    name: name || DEFAULT_CHILD.name,
    age: Number.isInteger(age) && age >= 1 && age <= 12 ? age : DEFAULT_CHILD.age,
  };
}

// How long Gemini waits after you stop talking before it decides your turn
// is over. This is the main knob for perceived latency in realtime mode.
export type VadSetting = "default" | "500" | "300";
export const VAD_OPTIONS: { id: VadSetting; label: string }[] = [
  { id: "default", label: "Gemini's default (about 800 ms)" },
  { id: "500", label: "500 ms" },
  { id: "300", label: "300 ms" },
];

export function cleanVad(v: unknown): VadSetting {
  return v === "500" || v === "300" ? v : "default";
}
