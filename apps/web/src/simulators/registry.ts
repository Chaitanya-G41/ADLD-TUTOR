import type { SimulatorMeta } from './types';

// Every simulators/<name>/index.tsx that exports `simulator` is picked up here.
const modules = import.meta.glob<{ simulator?: SimulatorMeta }>('./*/index.tsx', { eager: true });

const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

function collect(): SimulatorMeta[] {
  const found: SimulatorMeta[] = [];
  const seen = new Set<string>();
  for (const [path, module] of Object.entries(modules)) {
    const sim = module.simulator;
    if (!sim) {
      console.error(`${path} does not export "simulator", so it is not in the lab.`);
      continue;
    }
    if (!ID_PATTERN.test(sim.id)) {
      console.error(`${path}: id "${sim.id}" must be lowercase letters, digits and hyphens.`);
      continue;
    }
    if (seen.has(sim.id)) {
      console.error(`${path}: duplicate simulator id "${sim.id}".`);
      continue;
    }
    seen.add(sim.id);
    found.push(sim);
  }
  return found.sort((a, b) => a.unit - b.unit || a.title.localeCompare(b.title));
}

export const simulators: SimulatorMeta[] = collect();

export function findSimulator(id: string | undefined): SimulatorMeta | undefined {
  return simulators.find((sim) => sim.id === id);
}
