import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { syllabus, units } from '../../content';
import { useRegisterBackOverride } from '../../navigation';
import type { SyllabusUnit } from '../../types/domain';
import {
  getTopicClusterOffsets,
  getVerifiedSimulatorForTopic,
  MAP_WORLD_HEIGHT,
  MAP_WORLD_WIDTH,
  OVERWORLD_ROAD_PATH,
  UNIT_POSITIONS,
} from './syllabusMapLayout';

type MapLevel = 1 | 2;

interface PanOffset {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function SyllabusMap({ status }: { status?: Record<string, string> }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const unitBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const topicBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selectedUnitNum = units.find(u => 'U' + u.unit === params.get('unit'))?.unit ?? null;
  const [panOffset, setPanOffset] = useState<PanOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 520 });

  const prefersReducedMotion = usePrefersReducedMotion();

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const level: MapLevel =
    selectedUnitNum === null ? 1 : 2;

  const activeUnit: SyllabusUnit | null = useMemo(
    () =>
      selectedUnitNum === null
        ? null
        : units.find((u) => u.unit === selectedUnitNum) ?? null,
    [selectedUnitNum],
  );


  // Track viewport size cleanly so camera framing stays responsive from 360px to desktop.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    update();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const focusNodeSoon = useCallback(
    (getEl: () => HTMLElement | null) => {
      const delay = prefersReducedMotion ? 0 : 120;
      window.setTimeout(() => {
        getEl()?.focus({ preventScroll: true });
      }, delay);
    },
    [prefersReducedMotion],
  );

  const stepBack = useCallback(() => {
    if (selectedUnitNum !== null) {
      const prevUnitNum = selectedUnitNum;
      setParams({});
      setPanOffset({ x: 0, y: 0 });
      focusNodeSoon(() => unitBtnRefs.current[prevUnitNum] ?? null);
    }
  }, [setParams, selectedUnitNum, focusNodeSoon]);

  const enterUnit = useCallback(
    (unit: SyllabusUnit) => {
      setParams({ unit: 'U' + unit.unit });
      setPanOffset({ x: 0, y: 0 });
      const firstTopicId = unit.topics[0]?.id;
      if (firstTopicId) {
        focusNodeSoon(() => topicBtnRefs.current[firstTopicId] ?? null);
      }
    },
    [focusNodeSoon, setParams],
  );

  const enterTopic = (id: string) => navigate('/topics/' + encodeURIComponent(id));

  const backOverride = useMemo(() => {
    if (level === 2) {
      return { label: 'Back to map', onBack: stepBack };
    }
    return null;
  }, [level, stepBack]);

  useRegisterBackOverride(backOverride);

  // Escape steps back one level when zoomed in.
  useEffect(() => {
    if (level === 1) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        stepBack();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [level, stepBack]);

  // Compute camera scale & translation.
  const camera = useMemo(() => {
    const vw = viewportSize.width;
    const vh = viewportSize.height;
    const isDesktop = vw >= 900;

    if (level === 1 || !activeUnit) {
      const fitScale = Math.min((vw - 48) / 1320, (vh - 64) / 460);
      const isNarrow = vw < 720;
      const scale = isNarrow
        ? Math.max(0.56, Math.min(fitScale, 0.72))
        : Math.max(0.58, Math.min(fitScale, 0.94));
      const focusX = isNarrow ? 320 : 740;
      const focusY = 345;
      const targetX = vw / 2;
      const targetY = vh / 2;
      const maxPanX = Math.max(240, (MAP_WORLD_WIDTH * scale) / 2);
      const maxPanY = Math.max(160, (MAP_WORLD_HEIGHT * scale) / 2);
      return {
        scale,
        tx: targetX - focusX * scale + panOffset.x,
        ty: targetY - focusY * scale + panOffset.y,
        maxPanX,
        maxPanY,
      };
    }

    const pos = UNIT_POSITIONS[activeUnit.unit] ?? { x: 740, y: 345 };
    const fitCluster = Math.min((vw - 36) / 470, (vh - 68) / 390);
    const baseScale = isDesktop
      ? Math.max(1.05, Math.min(fitCluster, 1.42))
      : Math.max(0.72, Math.min(fitCluster, 1.12));
    const scale = baseScale;

    let targetX = vw / 2;
    let targetY = vh / 2;

    return {
      scale,
      tx: targetX - pos.x * scale + panOffset.x,
      ty: targetY - pos.y * scale + panOffset.y,
      maxPanX: 320,
      maxPanY: 260,
    };
  }, [level, activeUnit, viewportSize, panOffset]);

  // Keep keyboard-focused nodes inside the visible viewport when tabbing.
  const ensureWorldPointVisible = useCallback(
    (wx: number, wy: number) => {
      const vw = viewportSize.width;
      const vh = viewportSize.height;
      const sx = camera.tx + wx * camera.scale;
      const sy = camera.ty + wy * camera.scale;
      const marginX = vw < 500 ? 78 : 110;
      const marginY = 72;

      let adjustX = 0;
      let adjustY = 0;
      if (sx < marginX) adjustX = marginX - sx;
      else if (sx > vw - marginX) adjustX = vw - marginX - sx;

      if (sy < marginY) adjustY = marginY - sy;
      else if (sy > vh - marginY) adjustY = vh - marginY - sy;

      if (adjustX !== 0 || adjustY !== 0) {
        setPanOffset((prev) => ({
          x: clamp(prev.x + adjustX, -camera.maxPanX, camera.maxPanX),
          y: clamp(prev.y + adjustY, -camera.maxPanY, camera.maxPanY),
        }));
      }
    },
    [camera, viewportSize],
  );

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('.map-drawer') || target.closest('.map-hud')) return;

    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPanX: panOffset.x,
      startPanY: panOffset.y,
      moved: false,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    if (!drag || !drag.active || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setIsDragging(true);
    }

    if (drag.moved) {
      setPanOffset({
        x: clamp(drag.startPanX + dx, -camera.maxPanX, camera.maxPanX),
        y: clamp(drag.startPanY + dy, -camera.maxPanY, camera.maxPanY),
      });
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const wasMoved = drag.moved;
    dragStateRef.current = null;
    setIsDragging(false);

    if (wasMoved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
      return;
    }

    // Clicking outside the cluster while zoomed in steps back one level.
    const target = event.target as HTMLElement;
    if (
      level > 1 &&
      !target.closest('.map-node-interactive') &&
      !target.closest('.map-drawer') &&
      !target.closest('.map-hud')
    ) {
      stepBack();
    }
  }

  function handlePointerCancel() {
    dragStateRef.current = null;
    setIsDragging(false);
  }


  return (
    <div
      className="syllabus-map-section"
      role="region"
      aria-label="Interactive CS234AI syllabus map"
    >
      <div
        ref={viewportRef}
        className={`syllabus-map-viewport level-${level} ${isDragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <p className="sr-only" aria-live="polite">
          {level === 1 && 'Subject overworld showing 5 units.'}
          {level === 2 &&
            activeUnit &&
            `Zoomed into Unit ${activeUnit.unit}: ${activeUnit.title}. ${activeUnit.topics.length} topics available.`}
        </p>

        <div className="map-hud">
          {level > 1 ? (
            <button
              type="button"
              className="secondary map-back-btn"
              onClick={stepBack}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              <span>Back to map</span>
            </button>
          ) : (
            <div className="map-legend-pill" aria-hidden="true">
              <span>{syllabus.course} Overworld · Drag to pan · Select a unit</span>
            </div>
          )}

          {level === 1 && (panOffset.x !== 0 || panOffset.y !== 0) && (
            <button
              type="button"
              className="secondary map-reset-btn"
              onClick={() => setPanOffset({ x: 0, y: 0 })}
            >
              Center map
            </button>
          )}
        </div>

        <div
          className="map-camera"
          style={{
            width: MAP_WORLD_WIDTH,
            height: MAP_WORLD_HEIGHT,
            transform: `translate3d(${camera.tx}px, ${camera.ty}px, 0) scale(${camera.scale})`,
            transition: isDragging
              ? 'none'
              : prefersReducedMotion
                ? 'none'
                : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Overworld winding road (fades out when zoomed into a unit) */}
          <svg
            className={`map-road-svg ${level > 1 ? 'is-dimmed' : ''}`}
            width={MAP_WORLD_WIDTH}
            height={MAP_WORLD_HEIGHT}
            viewBox={`0 0 ${MAP_WORLD_WIDTH} ${MAP_WORLD_HEIGHT}`}
            aria-hidden="true"
          >
            <path d={OVERWORLD_ROAD_PATH} className="map-road-casing" />
            <path d={OVERWORLD_ROAD_PATH} className="map-road-surface" />
            <path d={OVERWORLD_ROAD_PATH} className="map-road-centerline" />
          </svg>

          {/* Unit milestone nodes + local topic clusters */}
          {units.map((unit) => {
            const pos = UNIT_POSITIONS[unit.unit];
            if (!pos) return null;

            const isSelectedUnit = selectedUnitNum === unit.unit;
            const isOtherUnitDimmed = level > 1 && !isSelectedUnit;
            const topicOffsets = getTopicClusterOffsets(unit.topics.length);

            return (
              <div
                key={unit.unit}
                className={`map-unit-group ${isSelectedUnit ? 'is-active' : ''} ${
                  isOtherUnitDimmed ? 'is-dimmed' : ''
                }`}
                style={{ left: pos.x, top: pos.y }}
              >
                {/* Topic branch SVG lines + topic node buttons (revealed on Level 2/3) */}
                {isSelectedUnit && (
                  <svg
                    className="map-cluster-branches"
                    width="480"
                    height="400"
                    viewBox="-240 -200 480 400"
                    aria-hidden="true"
                  >
                    {unit.topics.map((topic, idx) => {
                      const offset = topicOffsets[idx];
                      if (!offset) return null;
                      return (
                        <line
                          key={topic.id}
                          x1={0}
                          y1={0}
                          x2={offset.dx}
                          y2={offset.dy}
                          className="map-branch-line"
                        />
                      );
                    })}
                  </svg>
                )}

                {isSelectedUnit &&
                  unit.topics.map((topic, idx) => {
                    const offset = topicOffsets[idx];
                    if (!offset) return null;
                    const sim = getVerifiedSimulatorForTopic(topic);

                    return (
                      <button
                        key={topic.id}
                        ref={(el) => {
                          topicBtnRefs.current[topic.id] = el;
                        }}
                        type="button"
                        className={`map-node-interactive map-topic-node ${sim ? 'has-sim' : ''}`}
                        style={{
                          left: offset.dx,
                          top: offset.dy,
                        }}
                        aria-label={`${topic.title}, ${topic.co} ${status?.[topic.id] ?? ''}${
                          sim ? ', simulator available' : ''
                        }`}
                        onFocus={() =>
                          ensureWorldPointVisible(pos.x + offset.dx, pos.y + offset.dy)
                        }
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          enterTopic(topic.id);
                        }}
                      >
                        <span className="map-topic-dot" aria-hidden="true">
                          {idx + 1}
                        </span>
                        <span className="map-topic-label">{topic.title}{status && <small style={{display: 'block'}}>{status[topic.id]}</small>}</span>
                      </button>
                    );
                  })}

                {/* Unit milestone node (Level 1 button, becomes hub badge in Level 2/3) */}
                <button
                  ref={(el) => {
                    unitBtnRefs.current[unit.unit] = el;
                  }}
                  type="button"
                  tabIndex={level === 1 ? 0 : -1}
                  aria-hidden={level > 1}
                  className={`map-node-interactive map-unit-node placement-${pos.labelPlacement} ${
                    isSelectedUnit ? 'is-hub' : ''
                  }`}
                  aria-label={`Unit ${unit.unit}: ${unit.title}, ${unit.co}, ${unit.topics.length} topics`}
                  onFocus={() => ensureWorldPointVisible(pos.x, pos.y)}
                  onClick={() => {
                    if (suppressClickRef.current || level > 1) return;
                    enterUnit(unit);
                  }}
                >
                  <span className="map-unit-marker" aria-hidden="true">
                    <span>U{unit.unit}</span>
                  </span>
                  <span className="map-unit-card">
                    <span className="map-unit-eyebrow">
                      UNIT {unit.unit} · {unit.co}
                    </span>
                    <strong className="map-unit-title">{unit.title}</strong>
                    <span className="map-unit-sub">
                      {unit.topics.length} topics
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
}
