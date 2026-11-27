'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { formatCompactCurrency, formatCurrency, formatNumber } from '@/utils/format';

const HEIGHT = 260;
const PADDING = { top: 16, right: 12, bottom: 30, left: 56 };
const LINE_COLOR = '#3b82f6';

function niceStep(rawStep) {
  if (rawStep <= 0) {
    return 1;
  }

  const exponent = Math.floor(Math.log10(rawStep));
  const fraction = rawStep / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}

function buildTicks(maxValue, isInteger) {
  const safeMax = maxValue > 0 ? maxValue : isInteger ? 4 : 100;
  let step = niceStep(safeMax / 4);

  if (isInteger) {
    step = Math.max(1, Math.ceil(step));
  }

  const top = Math.ceil(safeMax / step) * step;
  const ticks = [];

  for (let value = 0; value <= top + step / 2; value += step) {
    ticks.push(value);
  }

  return { ticks, top };
}

/** Curva monotona (Fritsch-Carlson): suave sem ultrapassar os pontos reais. */
function buildMonotonePath(points) {
  if (points.length === 0) {
    return '';
  }

  if (points.length === 1) {
    return `M${points[0].x},${points[0].y}`;
  }

  const count = points.length;
  const deltas = [];
  const slopes = [];

  for (let index = 0; index < count - 1; index += 1) {
    const dx = points[index + 1].x - points[index].x;
    deltas.push((points[index + 1].y - points[index].y) / dx);
  }

  slopes.push(deltas[0]);

  for (let index = 1; index < count - 1; index += 1) {
    slopes.push(deltas[index - 1] * deltas[index] <= 0 ? 0 : (deltas[index - 1] + deltas[index]) / 2);
  }

  slopes.push(deltas[count - 2]);

  for (let index = 0; index < count - 1; index += 1) {
    if (deltas[index] === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      continue;
    }

    const alpha = slopes[index] / deltas[index];
    const beta = slopes[index + 1] / deltas[index];
    const magnitude = alpha * alpha + beta * beta;

    if (magnitude > 9) {
      const tau = 3 / Math.sqrt(magnitude);
      slopes[index] = tau * alpha * deltas[index];
      slopes[index + 1] = tau * beta * deltas[index];
    }
  }

  let path = `M${points[0].x},${points[0].y}`;

  for (let index = 0; index < count - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const dx = (next.x - current.x) / 3;
    path += ` C${current.x + dx},${current.y + slopes[index] * dx} ${next.x - dx},${next.y - slopes[index + 1] * dx} ${next.x},${next.y}`;
  }

  return path;
}

function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;

    if (!element) {
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

/**
 * Grafico de linha minimalista e interativo (referencia: spell.sh/docs/chart).
 * `data`: [{ key, label, fullLabel, value }]
 */
export function SalesChart({ data, metric = 'revenue', ariaLabel }) {
  const gradientId = useId().replace(/:/g, '');
  const [containerRef, width] = useElementWidth();
  const [activeIndex, setActiveIndex] = useState(null);
  const isCurrency = metric === 'revenue';
  const formatValue = (value) => (isCurrency ? formatCurrency(value) : `${formatNumber(value)} un.`);

  const geometry = useMemo(() => {
    if (!width || data.length === 0) {
      return null;
    }

    const innerWidth = Math.max(1, width - PADDING.left - PADDING.right);
    const innerHeight = HEIGHT - PADDING.top - PADDING.bottom;
    const maxValue = Math.max(...data.map((item) => item.value), 0);
    const { ticks, top } = buildTicks(maxValue, !isCurrency);
    const stepX = data.length > 1 ? innerWidth / (data.length - 1) : 0;

    const points = data.map((item, index) => ({
      x: PADDING.left + (data.length > 1 ? index * stepX : innerWidth / 2),
      y: PADDING.top + innerHeight - (top > 0 ? (item.value / top) * innerHeight : 0),
    }));

    const linePath = buildMonotonePath(points);
    const baseline = PADDING.top + innerHeight;
    const areaPath = points.length
      ? `${linePath} L${points[points.length - 1].x},${baseline} L${points[0].x},${baseline} Z`
      : '';

    const maxLabels = Math.max(2, Math.floor(innerWidth / 64));
    const labelEvery = Math.max(1, Math.ceil(data.length / maxLabels));

    return { innerHeight, ticks, top, points, linePath, areaPath, baseline, labelEvery };
  }, [data, isCurrency, width]);

  const currentIndex = activeIndex ?? data.length - 1;
  const activePoint = geometry?.points[currentIndex];
  const activeItem = data[currentIndex];
  const dataSignature = `${metric}-${data.map((item) => `${item.key}:${item.value}`).join('|')}`;

  function handlePointerMove(event) {
    if (!geometry) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    let nearestIndex = 0;
    let nearestDistance = Infinity;

    geometry.points.forEach((point, index) => {
      const distance = Math.abs(point.x - x);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });

    setActiveIndex(nearestIndex);
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setActiveIndex(Math.min(data.length - 1, currentIndex + 1));
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setActiveIndex(Math.max(0, currentIndex - 1));
    }
  }

  const tooltipLeft = activePoint ? Math.min(Math.max(activePoint.x, 80), Math.max(80, width - 80)) : 0;

  return (
    <div ref={containerRef} className="relative w-full select-none" style={{ height: HEIGHT }}>
      {geometry ? (
        <>
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            onKeyDown={handleKeyDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setActiveIndex(null)}
            className="block touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={LINE_COLOR} stopOpacity="0.22" />
                <stop offset="100%" stopColor={LINE_COLOR} stopOpacity="0" />
              </linearGradient>
            </defs>

            {geometry.ticks.map((tick) => {
              const y = PADDING.top + geometry.innerHeight - (geometry.top > 0 ? (tick / geometry.top) * geometry.innerHeight : 0);

              return (
                <g key={tick}>
                  <line
                    x1={PADDING.left}
                    x2={width - PADDING.right}
                    y1={y}
                    y2={y}
                    stroke="#252b38"
                    strokeDasharray={tick === 0 ? undefined : '2 4'}
                    strokeWidth="1"
                  />
                  <text
                    x={PADDING.left - 10}
                    y={y}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className="fill-fg-subtle text-[11px] tabular"
                  >
                    {isCurrency ? formatCompactCurrency(tick) : formatNumber(tick)}
                  </text>
                </g>
              );
            })}

            {data.map((item, index) =>
              index % geometry.labelEvery === 0 || index === data.length - 1 ? (
                <text
                  key={item.key}
                  x={geometry.points[index].x}
                  y={HEIGHT - 8}
                  textAnchor={index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle'}
                  className={index === currentIndex ? 'fill-fg text-[11px]' : 'fill-fg-subtle text-[11px]'}
                >
                  {item.label}
                </text>
              ) : null
            )}

            <motion.path
              key={`area-${dataSignature}`}
              d={geometry.areaPath}
              fill={`url(#${gradientId})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
            <motion.path
              key={`line-${dataSignature}`}
              d={geometry.linePath}
              fill="none"
              stroke={LINE_COLOR}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.7, ease: [0.25, 0.8, 0.25, 1] }}
            />

            {activePoint ? (
              <g pointerEvents="none">
                <motion.line
                  initial={false}
                  animate={{ x1: activePoint.x, x2: activePoint.x }}
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  y1={PADDING.top}
                  y2={geometry.baseline}
                  stroke="#384152"
                  strokeWidth="1"
                />
                <motion.circle
                  initial={false}
                  animate={{ cx: activePoint.x, cy: activePoint.y }}
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  r="9"
                  fill={LINE_COLOR}
                  fillOpacity="0.18"
                />
                <motion.circle
                  initial={false}
                  animate={{ cx: activePoint.x, cy: activePoint.y }}
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  r="4"
                  fill="#0c0e12"
                  stroke={LINE_COLOR}
                  strokeWidth="2"
                />
              </g>
            ) : null}
          </svg>

          {activePoint && activeItem ? (
            <motion.div
              initial={false}
              animate={{ left: tooltipLeft, top: Math.max(0, activePoint.y - 70) }}
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-line-strong bg-elevated/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur"
              aria-hidden="true"
            >
              <p className="whitespace-nowrap text-[11px] capitalize text-fg-subtle">{activeItem.fullLabel}</p>
              <p className="tabular whitespace-nowrap text-sm font-semibold text-fg">{formatValue(activeItem.value)}</p>
            </motion.div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
