import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { FormRow, PROCEDURE_COLUMNS, ProcedureRow } from './procedures';

export interface FaqRow {
  id?: number;
  cau_hoi_goc: string;
  cau_tra_loi_can_bo: string;
  ma_linh_vuc?: string | null;
}

export interface ProcedureData {
  procedures: ProcedureRow[];
  forms: FormRow[];
}

// Kiosk mở trang cả ngày nên dữ liệu phải tự hết hạn, cán bộ sửa xong thì vài phút sau máy thấy
const TTL_MS = 10 * 60 * 1000;

interface CachedSource<T> {
  peek: () => T | null;
  get: () => Promise<T>;
}

const clearFunctions: (() => void)[] = [];

/** Cán bộ vừa sửa dữ liệu: bỏ các bản đã nhớ để trang người dân trên cùng máy thấy ngay nội dung mới. */
export const clearCaches = () => clearFunctions.forEach((clear) => clear());

/** Nhớ kết quả tải trong TTL_MS; nhiều nơi gọi cùng lúc chỉ tải một lần; tải lỗi thì lần sau tải lại. */
export function cached<T>(load: () => Promise<T>): CachedSource<T> {
  let value: T | null = null;
  let loadedAt = 0;
  let pending: Promise<T> | null = null;
  clearFunctions.push(() => {
    value = null;
  });
  return {
    peek: () => value,
    get(): Promise<T> {
      if (value && Date.now() - loadedAt < TTL_MS) return Promise.resolve(value);
      pending ??= load()
        .then((result) => {
          value = result;
          loadedAt = Date.now();
          return result;
        })
        .catch((error) => {
          if (value) return value; // mất mạng giữa chừng: dùng tạm bản đang có
          throw error;
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    },
  };
}

export const procedureData = cached<ProcedureData>(async () => {
  const [procedures, forms] = await Promise.all([
    supabase.from('thu_tuc').select(PROCEDURE_COLUMNS),
    supabase.from('bieu_mau').select('*'),
  ]);
  if (procedures.error) throw procedures.error;
  if (forms.error) console.warn('Không tải được biểu mẫu:', forms.error.message);
  return {
    procedures: (procedures.data as unknown as ProcedureRow[]).filter((row) => row.ten_thu_tuc?.trim()),
    forms: (forms.data as FormRow[]) ?? [],
  };
});

export const faqData = cached<FaqRow[]>(async () => {
  const { data, error } = await supabase.from('faq').select('id, cau_hoi_goc, cau_tra_loi_can_bo, ma_linh_vuc').order('id');
  if (error) throw error;
  return (data as FaqRow[]).filter((row) => row.cau_hoi_goc?.trim());
});

/** Có sẵn trong bộ nhớ thì hiện ngay, quá hạn thì tải lại ngầm. */
export function useCached<T>(source: CachedSource<T>) {
  const [data, setData] = useState<T | null>(source.peek);
  const [hasFailed, setHasFailed] = useState(false);

  const reload = useCallback(() => {
    setHasFailed(false);
    source.get().then(setData, (error) => {
      console.error('Không tải được dữ liệu từ Supabase:', error);
      setHasFailed(true);
    });
  }, [source]);

  useEffect(reload, [reload]);
  return { data, hasFailed, reload };
}
