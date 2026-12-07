import type { SimulatorSnapshot } from '../types/domain';

const SNAPSHOT_KEY = 'adld_active_simulator_snapshot_v1';

export function getActiveSnapshot(): SimulatorSnapshot | null {
  const raw = sessionStorage.getItem(SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SimulatorSnapshot;
  } catch {
    return null;
  }
}

export function setActiveSnapshot(snapshot: SimulatorSnapshot | null): void {
  if (!snapshot) {
    sessionStorage.removeItem(SNAPSHOT_KEY);
    return;
  }
  sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

/**
 * Reads visible state from a mounted .sim-host container without modifying Inika's simulator code.
 */
export function captureSnapshotFromDom(params: {
  simulatorId: string;
  simulatorTitle: string;
  topicId?: string;
  route: string;
  container: HTMLElement | null;
}): SimulatorSnapshot {
  const { simulatorId, simulatorTitle, topicId, route, container } = params;
  const controls: Record<string, string> = {};
  if (container) {
    container.querySelectorAll('label').forEach((label) => {
      const select = label.querySelector('select');
      const input = label.querySelector('input');
      const key = (label.childNodes[0]?.textContent ?? '').trim();
      if (!key) return;
      if (select) controls[key] = select.value;
      else if (input) controls[key] = input.value;
    });
  }

  const liveText =
    container?.querySelector('[aria-live]')?.textContent?.trim() ??
    container?.querySelector('.bench p')?.textContent?.trim() ??
    'Captured simulator view';

  const stepCountText =
    container?.querySelector('.stepbar-count')?.textContent?.trim() ?? '';

  const snapshot: SimulatorSnapshot = {
    id: `snap-${Date.now()}`,
    simulatorId,
    simulatorTitle,
    topicId,
    capturedAt: new Date().toISOString(),
    route,
    stateSummary: [liveText, stepCountText].filter(Boolean).join(' · '),
    payload: {
      simulatorId,
      controls,
      liveState: liveText,
      step: stepCountText || undefined,
    },
  };

  setActiveSnapshot(snapshot);
  return snapshot;
}
