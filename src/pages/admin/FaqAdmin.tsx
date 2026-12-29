import React from 'react';
import { FaqRow } from '../../lib/procedureData';
import { neutralTag, TextField } from './adminUi';
import { CrudPage, orNull, requireText, Row } from './CrudPage';

type Faq = FaqRow & Row;

const EMPTY = { cau_hoi_goc: '', cau_tra_loi_can_bo: '', ma_linh_vuc: '' };

export const FaqAdmin: React.FC = () => (
  <CrudPage<Faq, typeof EMPTY>
    table="faq"
    title="Câu hỏi thường gặp"
    description="Hiện ở mục Thủ tục và khi người dân tìm kiếm. Trợ lý AI chưa dùng phần này để trả lời."
    noun="câu hỏi"
    sort={(a, b) => a.id - b.id}
    nameOf={(row) => row.cau_hoi_goc}
    searchText={(row) => `${row.cau_hoi_goc} ${row.cau_tra_loi_can_bo} ${row.ma_linh_vuc ?? ''}`}
    renderRow={(row) => (
      <>
        <p className="font-medium wrap-anywhere">{row.cau_hoi_goc}</p>
        <p className="mt-1 text-ink-soft line-clamp-2 wrap-anywhere">{row.cau_tra_loi_can_bo}</p>
        {row.ma_linh_vuc && <p className="mt-1.5"><span className={neutralTag}>{row.ma_linh_vuc}</span></p>}
      </>
    )}
    emptyValues={EMPTY}
    toValues={(row) => ({ cau_hoi_goc: row.cau_hoi_goc, cau_tra_loi_can_bo: row.cau_tra_loi_can_bo, ma_linh_vuc: row.ma_linh_vuc ?? '' })}
    toPayload={(values) => ({
      cau_hoi_goc: requireText(values.cau_hoi_goc, 'câu hỏi'),
      cau_tra_loi_can_bo: requireText(values.cau_tra_loi_can_bo, 'câu trả lời'),
      ma_linh_vuc: orNull(values.ma_linh_vuc),
    })}
    renderFields={(values, change, rows) => (
      <div className="space-y-5">
        <TextField label="Câu hỏi" required rows={2} hint="Viết như cách người dân hỏi" value={values.cau_hoi_goc} onChange={(cau_hoi_goc) => change({ cau_hoi_goc })} />
        <TextField label="Câu trả lời" required rows={6} value={values.cau_tra_loi_can_bo} onChange={(cau_tra_loi_can_bo) => change({ cau_tra_loi_can_bo })} />
        <TextField
          label="Lĩnh vực"
          suggestions={Array.from(new Set(rows.map((row) => row.ma_linh_vuc ?? '').filter(Boolean)))}
          value={values.ma_linh_vuc}
          onChange={(ma_linh_vuc) => change({ ma_linh_vuc })}
        />
      </div>
    )}
  />
);
