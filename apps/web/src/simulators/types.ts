import type { ComponentType } from 'react';

/**
 * What a simulator folder exports (as `simulator`) from its index.tsx.
 * Adding a folder under src/simulators/ is enough to put it in the lab: the
 * registry finds it automatically and no shared file needs editing.
 */
export interface SimulatorMeta {
  /** URL slug, lowercase letters, digits and hyphens. Becomes /lab/<id>. */
  id: string;
  title: string;
  /** Syllabus unit, 1 to 5. */
  unit: 1 | 2 | 3 | 4 | 5;
  /** One plain sentence shown on the lab page. */
  summary: string;
  /** Lab manual experiment numbers this simulator supports, if any. */
  experiments?: number[];
  component: ComponentType;
}
