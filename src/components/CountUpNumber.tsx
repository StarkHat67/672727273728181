import React, { useEffect, useState } from 'react';

interface CountUpNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  durationMs?: number;
  animationsEnabled?: boolean;
  className?: string;
}

export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  durationMs = 550,
  animationsEnabled = true,
  className = '',
}) => {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!animationsEnabled) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const from = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, animationsEnabled]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('pt-BR');

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface MiniBarChartProps {
  values: number[];
  maxVal?: number;
  accentColor: string;
  labels?: string[];
  height?: number;
  animationsEnabled?: boolean;
}

export const MiniBarChart: React.FC<MiniBarChartProps> = ({
  values,
  maxVal,
  accentColor,
  labels,
  height = 42,
  animationsEnabled = true,
}) => {
  const [mounted, setMounted] = useState(!animationsEnabled);
  useEffect(() => {
    if (!animationsEnabled) {
      setMounted(true);
      return;
    }
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, [values.length, animationsEnabled]);

  const ceiling = maxVal ?? Math.max(1, ...values);

  if (values.length === 0) {
    return (
      <div
        className="w-full flex items-end gap-1.5 opacity-35"
        style={{ height }}
      >
        {[20, 40, 25, 55, 35, 60].map((v, i) => (
          <div key={i} className="flex-1 rounded-t-sm bg-white/15" style={{ height: `${v}%` }} />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex items-end gap-1" style={{ height }}>
      {values.map((v, i) => {
        const pct = Math.max(10, Math.min(100, (v / ceiling) * 100));
        return (
          <div
            key={i}
            className="flex-1 h-full flex flex-col justify-end group relative"
            title={labels?.[i] ? `${labels[i]}: ${v}` : `${v}`}
          >
            <div
              className="w-full rounded-t-[4px] transition-all duration-500 ease-out"
              style={{
                height: mounted ? `${pct}%` : '6%',
                backgroundColor: v > 0 ? accentColor : 'rgba(255,255,255,0.12)',
                opacity: v > 0 ? 0.85 : 0.4,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
