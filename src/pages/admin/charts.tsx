import React, { useState } from 'react';
import { card } from '../../components/ui';

export interface Column {
  label: string;
  /** Tên đầy đủ, hiện khi rê chuột và trong bảng */
  fullLabel: string;
  value: number;
}

/** Các vạch chia tròn số (1, 2, 5, 10, 20, 50...), khoảng bốn vạch. */
function roundTicks(max: number): number[] {
  const rough = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(Math.max(max, 4) / step) + 1 }, (_, i) => i * step);
}

interface ColumnChartProps {
  title: string;
  unit: string;
  columns: Column[];
  /** Ghi nhãn cách mấy cột một lần, tính từ cột cuối */
  labelEvery: number;
}

/** Biểu đồ cột một dãy số. Xem từng cột bằng chuột, chạm, phím mũi tên hoặc mở bảng bên dưới. */
export const ColumnChart: React.FC<ColumnChartProps> = ({ title, unit, columns, labelEvery }) => {
  const [active, setActive] = useState<number | null>(null);
  const ticks = roundTicks(Math.max(...columns.map((column) => column.value)));
  const top = ticks[ticks.length - 1];
  const last = columns.length - 1;
  const activeColumn = active === null ? undefined : columns[active];

  return (
    <figure className={`${card} p-4 sm:p-5`}>
      <figcaption className="font-semibold">{title}</figcaption>

      <div
        role="group"
        tabIndex={0}
        aria-label={`Biểu đồ: ${title}. Bấm phím mũi tên trái, phải để xem từng cột.`}
        onFocus={(e) => e.target.matches(':focus-visible') && setActive(last)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          setActive((index) => Math.min(last, Math.max(0, (index ?? last) + step)));
        }}
        className="relative mt-6 mb-7 ml-8 h-48 rounded-sm"
      >
        {ticks.map((tick) => (
          <div key={tick} aria-hidden="true" className={`absolute inset-x-0 border-t ${tick ? 'border-line' : 'border-slate-400'}`} style={{ bottom: `${(tick / top) * 100}%` }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-ink-soft tabular-nums">{tick}</span>
          </div>
        ))}

        <div className="absolute inset-0 flex gap-0.5" aria-hidden="true">
          {columns.map((column, index) => (
            <div
              key={column.fullLabel}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
              className="relative flex-1 min-w-0 flex items-end justify-center"
            >
              <span
                className={`w-full max-w-6 rounded-t ${index === active ? 'bg-admin-400' : 'bg-admin-600'}`}
                style={{ height: `${(column.value / top) * 100}%` }}
              />
              {(last - index) % labelEvery === 0 && (
                <span
                  className={`absolute top-full left-1/2 -translate-x-1/2 mt-2 text-xs text-ink-soft whitespace-nowrap ${
                    // Điện thoại: nhãn ngày/tháng chỉ hiện một nửa cho khỏi dính nhau
                    labelEvery > 1 && ((last - index) / labelEvery) % 2 === 1 ? 'max-sm:hidden' : ''
                  }`}
                >
                  {column.label}
                </span>
              )}
            </div>
          ))}
        </div>

        {activeColumn && (
          <div
            aria-hidden="true"
            className="absolute z-10 -translate-x-1/2 pointer-events-none rounded-lg bg-ink text-white px-3 py-1.5 text-sm leading-snug whitespace-nowrap"
            style={{
              left: `clamp(5.5rem, ${((active! + 0.5) / columns.length) * 100}%, calc(100% - 5.5rem))`,
              bottom: `calc(${(activeColumn.value / top) * 100}% + 0.5rem)`,
            }}
          >
            <strong className="block text-base">{activeColumn.value} {unit}</strong>
            {activeColumn.fullLabel}
          </div>
        )}
        <p className="sr-only" aria-live="polite">{activeColumn && `${activeColumn.fullLabel}: ${activeColumn.value} ${unit}`}</p>
      </div>

      <details>
        <summary className="inline-flex items-center min-h-11 cursor-pointer text-sm font-medium text-admin-700 underline underline-offset-4">Xem dạng bảng</summary>
        <table className="w-full max-w-md text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-soft">
              <th scope="col" className="py-1.5 font-medium">Thời gian</th>
              <th scope="col" className="py-1.5 font-medium text-right">Số {unit}</th>
            </tr>
          </thead>
          <tbody>
            {[...columns].reverse().map((column) => (
              <tr key={column.fullLabel} className="border-b border-line">
                <td className="py-1.5">{column.fullLabel}</td>
                <td className="py-1.5 text-right tabular-nums">{column.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
};

/** Xếp hạng bằng thanh ngang, số ghi ngay đầu thanh. */
export const RankedBars: React.FC<{ title: string; rows: { name: string; value: number }[]; emptyText: string }> = ({ title, rows, emptyText }) => {
  const max = Math.max(...rows.map((row) => row.value));
  return (
    <figure className={`${card} p-4 sm:p-5`}>
      <figcaption className="font-semibold">{title}</figcaption>
      {rows.length === 0 && <p className="mt-3 text-ink-soft">{emptyText}</p>}
      <ol className="mt-4 space-y-3.5">
        {rows.map(({ name, value }) => (
          <li key={name}>
            <p className="line-clamp-2 leading-snug wrap-anywhere">{name}</p>
            <p className="mt-1.5 flex items-center gap-2 text-sm font-semibold tabular-nums">
              <span aria-hidden="true" className="h-3 rounded-r bg-admin-600" style={{ width: `calc((100% - 3rem) * ${value / max})` }} />
              {value} <span className="sr-only">câu hỏi</span>
            </p>
          </li>
        ))}
      </ol>
    </figure>
  );
};
