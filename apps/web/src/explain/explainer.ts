/**
 * Explainer registry.
 *
 * Loads every `simulators/<name>/explain.ts` module (each exports a
 * `Record<string, string>` of explanation_key -> plain sentence) and exposes
 * them keyed by simulator id so the Learn step of the topic page can render
 * simulator-agnostic, text-based explainers alongside videos and readings.
 */
import type { SimulatorMeta } from '../simulators/types';

const explainModules = import.meta.glob<{
  explain: Record<string, string>;
}>('../simulators/*/explain.ts', { eager: true });

const simulatorExplain: Record<string, Record<string, string>> = {};
for (const [path, module] of Object.entries(explainModules)) {
  // path like "../simulators/icbench/explain.ts"
  const match = path.match(/\.\.\/simulators\/([^\/]+)\/explain\.ts/);
  if (!match || !module.explain) continue;
  simulatorExplain[match[1]] = module.explain;
}

export function getSimulatorIds(): string[] {
  return Object.keys(simulatorExplain).sort();
}

export function getExplainForSimulator(simulatorId: string): Record<string, string> {
  return simulatorExplain[simulatorId] ?? {};
}

export function getExplainSentence(
  simulatorId: string,
  explanationKey: string,
): string | undefined {
  return simulatorExplain[simulatorId]?.[explanationKey];
}

export function explainForTopic(
  topic: { simulatorId?: string },
): Record<string, string> {
  if (!topic.simulatorId) return {};
  return getExplainForSimulator(topic.simulatorId);
}
