"use client";

import { LineChart, Maximize2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  buildPlotGeometry,
  formatPlotNumber,
  PLOT_VIEWBOX_HEIGHT,
  PLOT_VIEWBOX_PADDING,
  PLOT_VIEWBOX_WIDTH,
  projectTick,
  type PlotGeometry,
} from "@/lib/math/plot-geometry";
import type { PlotSpec } from "@/lib/math/plot-spec";
import { samplePlot } from "@/lib/math/plot-sampling";

type ChartState = { ok: true; geometry: PlotGeometry } | { ok: false; geometry: null };

const KIND_LABELS: Record<PlotSpec["kind"], string> = {
  cartesian: "Cartesian",
  parametric: "Parametric",
  polar: "Polar",
  scatter: "Scatter",
};

function plotTitle(plot: PlotSpec): string {
  if (plot.title) return plot.title;

  switch (plot.kind) {
    case "cartesian":
      return `y = ${plot.expression}`;
    case "parametric":
      return `(${plot.xExpression}, ${plot.yExpression})`;
    case "polar":
      return `r = ${plot.expression}`;
    case "scatter":
      return `(${plot.xExpression}, ${plot.yExpression}) points`;
  }
}

function plotSummary(plot: PlotSpec): string {
  const variable = plot.kind === "cartesian" ? "x" : plot.kind === "polar" ? "θ" : "t";
  return `${KIND_LABELS[plot.kind]} · ${variable} ∈ [${formatPlotNumber(plot.range.min)}, ${formatPlotNumber(plot.range.max)}] · ${plot.samples} samples`;
}

function PlotChart({ plot, geometry }: { plot: PlotSpec; geometry: PlotGeometry }) {
  const rawId = useId();
  const clipId = `plot-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const title = plotTitle(plot);
  const innerWidth = PLOT_VIEWBOX_WIDTH - PLOT_VIEWBOX_PADDING * 2;
  const innerHeight = PLOT_VIEWBOX_HEIGHT - PLOT_VIEWBOX_PADDING * 2;

  return (
    <svg
      aria-label={`${title}. ${plotSummary(plot)}.`}
      className="text-muted-foreground h-auto w-full"
      role="img"
      viewBox={`0 0 ${PLOT_VIEWBOX_WIDTH} ${PLOT_VIEWBOX_HEIGHT}`}
    >
      <title>{title}</title>
      <defs>
        <clipPath id={clipId}>
          <rect
            height={innerHeight}
            width={innerWidth}
            x={PLOT_VIEWBOX_PADDING}
            y={PLOT_VIEWBOX_PADDING}
          />
        </clipPath>
      </defs>

      <g aria-hidden className="stroke-border" strokeWidth={1}>
        {geometry.xTicks.map((tick) => {
          const x = projectTick("x", tick, geometry.viewport);
          return (
            <line
              key={`x-grid-${tick}`}
              vectorEffect="non-scaling-stroke"
              x1={x}
              x2={x}
              y1={PLOT_VIEWBOX_PADDING}
              y2={PLOT_VIEWBOX_HEIGHT - PLOT_VIEWBOX_PADDING}
            />
          );
        })}
        {geometry.yTicks.map((tick) => {
          const y = projectTick("y", tick, geometry.viewport);
          return (
            <line
              key={`y-grid-${tick}`}
              vectorEffect="non-scaling-stroke"
              x1={PLOT_VIEWBOX_PADDING}
              x2={PLOT_VIEWBOX_WIDTH - PLOT_VIEWBOX_PADDING}
              y1={y}
              y2={y}
            />
          );
        })}
      </g>

      <g aria-hidden className="stroke-muted-foreground" strokeWidth={1}>
        {geometry.yAxisX !== null ? (
          <line
            vectorEffect="non-scaling-stroke"
            x1={geometry.yAxisX}
            x2={geometry.yAxisX}
            y1={PLOT_VIEWBOX_PADDING}
            y2={PLOT_VIEWBOX_HEIGHT - PLOT_VIEWBOX_PADDING}
          />
        ) : null}
        {geometry.xAxisY !== null ? (
          <line
            vectorEffect="non-scaling-stroke"
            x1={PLOT_VIEWBOX_PADDING}
            x2={PLOT_VIEWBOX_WIDTH - PLOT_VIEWBOX_PADDING}
            y1={geometry.xAxisY}
            y2={geometry.xAxisY}
          />
        ) : null}
      </g>

      <g clipPath={`url(#${clipId})`}>
        {geometry.paths.map((path, index) => (
          <path
            className="stroke-accent"
            d={path}
            fill="none"
            key={`path-${index}`}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {geometry.markers.map((marker, index) => (
          <circle
            className="fill-accent"
            cx={marker.cx}
            cy={marker.cy}
            key={`marker-${index}`}
            r={3}
          />
        ))}
      </g>

      <g aria-hidden className="fill-muted-foreground text-[10px]">
        {geometry.xTicks.map((tick) => {
          const x = projectTick("x", tick, geometry.viewport);
          return (
            <text
              key={`x-label-${tick}`}
              textAnchor="middle"
              x={x}
              y={PLOT_VIEWBOX_HEIGHT - PLOT_VIEWBOX_PADDING + 15}
            >
              {formatPlotNumber(tick)}
            </text>
          );
        })}
        {geometry.yTicks.map((tick) => {
          const y = projectTick("y", tick, geometry.viewport);
          return (
            <text
              dominantBaseline="middle"
              key={`y-label-${tick}`}
              textAnchor="end"
              x={PLOT_VIEWBOX_PADDING - 7}
              y={y}
            >
              {formatPlotNumber(tick)}
            </text>
          );
        })}
      </g>
    </svg>
  );
}

/**
 * Theme-aware plot card. The chart is sampled from the stored specification on
 * the client, so it re-renders at any size and never depends on a screenshot or
 * the original model response.
 */
export function PlotCard({ plot }: { plot: PlotSpec }) {
  const containerRef = useRef<HTMLElement>(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (shouldRender) return;

    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setShouldRender(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldRender]);

  const chart = useMemo<ChartState | null>(() => {
    if (!shouldRender) return null;
    try {
      return { ok: true, geometry: buildPlotGeometry(plot, samplePlot(plot)) };
    } catch {
      return { ok: false, geometry: null };
    }
  }, [plot, shouldRender]);

  const title = plotTitle(plot);
  const summary = plotSummary(plot);

  return (
    <figure className="border-border bg-card overflow-hidden rounded-xl border" ref={containerRef}>
      <figcaption className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            <LineChart aria-hidden className="text-accent size-4 shrink-0" />
            <span className="truncate">{title}</span>
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">{summary}</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button
              aria-label="Expand plot"
              className="size-7 shrink-0"
              size="icon"
              variant="ghost"
            >
              <Maximize2 className="size-4" />
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle className="break-words">{title}</DialogTitle>
              <DialogDescription>{summary}</DialogDescription>
            </DialogHeader>
            {chart?.ok ? (
              <PlotChart geometry={chart.geometry} plot={plot} />
            ) : chart ? (
              <p className="text-muted-foreground py-10 text-center text-sm">
                This plot could not be rendered.
              </p>
            ) : (
              <p className="text-muted-foreground py-10 text-center text-sm">Rendering plot…</p>
            )}
          </DialogContent>
        </Dialog>
      </figcaption>

      <div className="border-border/60 border-t p-2 sm:p-3">
        {chart?.ok ? (
          <PlotChart geometry={chart.geometry} plot={plot} />
        ) : chart ? (
          <p className="text-muted-foreground px-2 py-8 text-center text-sm">
            This plot could not be rendered.
          </p>
        ) : (
          <div
            aria-hidden
            className="text-muted-foreground flex aspect-[8/5] items-center justify-center text-xs"
          >
            Plot
          </div>
        )}
      </div>
    </figure>
  );
}
