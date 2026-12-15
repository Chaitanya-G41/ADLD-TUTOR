import { findSimulator } from '../../simulators/registry';
import type { SimulatorMeta } from '../../simulators/types';
import type { SyllabusTopic } from '../../types/domain';

export const MAP_WORLD_WIDTH = 1480;
export const MAP_WORLD_HEIGHT = 680;

export interface UnitNodePosition {
  x: number;
  y: number;
  labelPlacement: 'top' | 'bottom';
}

/**
 * Spatial coordinates for the 5 CS234AI units along the overworld road.
 * Kept separate from content/seed/syllabus.json so syllabus IDs, titles,
 * hours, and reading pointers remain the single source of truth.
 */
export const UNIT_POSITIONS: Readonly<Record<number, UnitNodePosition>> = {
  1: { x: 200, y: 440, labelPlacement: 'bottom' },
  2: { x: 470, y: 235, labelPlacement: 'top' },
  3: { x: 740, y: 455, labelPlacement: 'bottom' },
  4: { x: 1010, y: 235, labelPlacement: 'top' },
  5: { x: 1280, y: 425, labelPlacement: 'bottom' },
};

/**
 * Smooth SVG cubic-Bezier road threading through Units 1 -> 5.
 */
export const OVERWORLD_ROAD_PATH =
  'M 70 495 C 125 485, 160 458, 200 440 ' +
  'C 305 392, 365 268, 470 235 ' +
  'C 575 202, 635 422, 740 455 ' +
  'C 845 488, 905 268, 1010 235 ' +
  'C 1115 202, 1185 390, 1280 425 ' +
  'C 1345 448, 1390 442, 1430 426';

export interface OffsetPoint {
  dx: number;
  dy: number;
}

/**
 * Computes radial cluster offsets around a unit hub so 5 or 6 topic nodes
 * branch evenly without overlapping one another or the central unit marker.
 */
export function getTopicClusterOffsets(topicCount: number): OffsetPoint[] {
  if (topicCount <= 0) return [];
  const rx = 158;
  const ry = 128;
  const startAngleDeg = -90;
  return Array.from({ length: topicCount }, (_, index) => {
    const angleRad = ((startAngleDeg + (360 / topicCount) * index) * Math.PI) / 180;
    return {
      dx: Math.round(Math.cos(angleRad) * rx),
      dy: Math.round(Math.sin(angleRad) * ry),
    };
  });
}

/**
 * Topics whose syllabus.json simulatorId does not genuinely cover the topic's
 * core subject matter are excluded so we never link a topic to an unrelated bench.
 *
 * Verified exclusions from content/seed/syllabus.json:
 * - U4-ORG-PERF ("Functional units and performance"): cpu stepper does not cover performance analysis.
 * - U5-CONTROL ("Hardwired and microprogrammed control"): cpu stepper does not model control unit design or microcode.
 */
const EXCLUDED_SIMULATOR_TOPICS = new Set<string>([
  'U4-ORG-PERF',
  'U5-CONTROL',
]);

export function getVerifiedSimulatorForTopic(
  topic: SyllabusTopic,
): SimulatorMeta | undefined {
  if (!topic.simulatorId) return undefined;
  if (EXCLUDED_SIMULATOR_TOPICS.has(topic.id)) return undefined;
  return findSimulator(topic.simulatorId);
}
