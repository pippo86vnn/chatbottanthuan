import React from 'react';
import { procedureData, useCached } from '../../lib/procedureData';
import { displayName, procedureField, ProcedureRow } from '../../lib/procedures';
import { Field, inputClass } from './adminUi';

/** Chọn thủ tục từ danh sách, để không gắn nhầm vào một mã không có thật. */
export const ProcedureSelect: React.FC<{ value: string; onChange: (code: string) => void; hint: string }> = ({ value, onChange, hint }) => {
  const { data, hasFailed } = useCached(procedureData);
  const groups = new Map<string, ProcedureRow[]>();
  for (const row of data?.procedures ?? []) groups.set(procedureField(row), [...(groups.get(procedureField(row)) ?? []), row]);

  return (
    <Field label="Thuộc thủ tục" hint={hasFailed ? 'Chưa tải được danh sách thủ tục. Đóng cửa sổ này rồi mở lại.' : hint}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">Không gắn với thủ tục nào</option>
        {value && !data?.procedures.some((row) => row.ma_thu_tuc === value) && <option value={value}>{value}</option>}
        {Array.from(groups).sort(([a], [b]) => a.localeCompare(b, 'vi')).map(([field, rows]) => (
          <optgroup key={field} label={field}>
            {rows
              .sort((a, b) => a.ten_thu_tuc.localeCompare(b.ten_thu_tuc, 'vi'))
              .map((row) => (
                <option key={row.ma_thu_tuc} value={row.ma_thu_tuc}>{displayName(row.ten_thu_tuc).slice(0, 90)} ({row.ma_thu_tuc})</option>
              ))}
          </optgroup>
        ))}
      </select>
    </Field>
  );
};

/** Tên thủ tục mà biểu mẫu hoặc video đang gắn vào */
export const LinkedProcedure: React.FC<{ code?: string | null }> = ({ code }) => {
  const { data } = useCached(procedureData);
  if (!code) return <>Không gắn với thủ tục nào</>;
  const row = data?.procedures.find((item) => item.ma_thu_tuc === code);
  return <>{row ? displayName(row.ten_thu_tuc) : code}</>;
};
