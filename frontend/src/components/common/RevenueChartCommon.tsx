import React, { useMemo, useState } from "react";
import { formatCurrencyVND } from "@/utils";

export interface RevenueChartPoint {
  label: string;
  value: number;
}

export interface RevenueChartCommonProps {
  data: RevenueChartPoint[];
  emptyText: string;
  height?: number;
  millionSuffix?: string;
  thousandSuffix?: string;
}

const CHART_HEIGHT_DEFAULT = 240;
const MILLION_DIVISOR = 1_000_000;
const THOUSAND_DIVISOR = 1_000;
const Y_TICKS_COUNT = 4;

function formatCompactVnd(
  value: number,
  millionSuffix = "tr",
  thousandSuffix = "k"
): string {
  if (value >= MILLION_DIVISOR) {
    const num = value / MILLION_DIVISOR;
    return `${Number.isInteger(num) ? num : num.toFixed(1)}${millionSuffix}`;
  }
  if (value >= THOUSAND_DIVISOR) {
    return `${Math.round(value / THOUSAND_DIVISOR)}${thousandSuffix}`;
  }
  return String(Math.round(value));
}

export const RevenueChartCommon: React.FC<RevenueChartCommonProps> = ({
  data,
  emptyText,
  height = CHART_HEIGHT_DEFAULT,
  millionSuffix = "tr",
  thousandSuffix = "k",
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    const rawMax = Math.max(...data.map((d) => d.value), 0);
    return rawMax > 0 ? rawMax * 1.15 : 1_000_000;
  }, [data]);

  const yTicks = useMemo(
    () =>
      Array.from({ length: Y_TICKS_COUNT + 1 }, (_, i) =>
        Math.round((maxValue / Y_TICKS_COUNT) * (Y_TICKS_COUNT - i))
      ),
    [maxValue]
  );

  if (!data || data.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-surface-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="w-full select-none">
      <div className="flex gap-3">
        {/* Y-Axis */}
        <div
          className="flex flex-col justify-between text-right text-[11px] text-surface-400 font-medium py-1 shrink-0 w-10"
          style={{ height }}
        >
          {yTicks.map((tick, idx) => (
            <span key={idx}>
              {formatCompactVnd(tick, millionSuffix, thousandSuffix)}
            </span>
          ))}
        </div>

        {/* Bars & Grid */}
        <div className="flex-1 relative" style={{ height }}>
          {/* Horizontal grid lines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {yTicks.map((_, idx) => (
              <div
                key={idx}
                className="w-full border-t border-dashed border-surface-200/80"
              />
            ))}
          </div>

          {/* Columns */}
          <div className="relative z-10 h-full flex items-end gap-1.5 sm:gap-3 px-1">
            {data.map((point, index) => {
              const pct = Math.max(
                point.value > 0 ? 4 : 0,
                Math.min(100, (point.value / maxValue) * 100)
              );
              const isHovered = hoveredIndex === index;

              return (
                <div
                  key={point.label}
                  className="flex-1 h-full flex flex-col justify-end items-center group relative cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  {isHovered && (
                    <div className="absolute -top-9 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-lg bg-surface-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-md pointer-events-none">
                      {point.label}: {formatCurrencyVND(point.value)}
                    </div>
                  )}
                  <div
                    className={`w-full max-w-[34px] rounded-t-lg transition-all duration-200 ${
                      point.value > 0
                        ? isHovered
                          ? "bg-emerald-600 shadow-sm"
                          : "bg-gradient-to-t from-emerald-600 to-emerald-400/90"
                        : "bg-surface-200/70"
                    }`}
                    style={{ height: `${pct}%`, minHeight: point.value > 0 ? 6 : 2 }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* X-Axis */}
      <div className="flex gap-3 mt-2">
        <div className="w-10 shrink-0" />
        <div className="flex-1 flex gap-1.5 sm:gap-3 px-1">
          {data.map((point, index) => (
            <div
              key={point.label}
              className={`flex-1 text-center text-[11px] font-medium transition-colors ${
                hoveredIndex === index ? "text-brand font-bold" : "text-surface-500"
              }`}
            >
              {point.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
