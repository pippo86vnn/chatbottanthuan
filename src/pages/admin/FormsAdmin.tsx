import React from 'react';
import { ExternalLink } from 'lucide-react';
import { displayName, FormRow } from '../../lib/procedures';
import { TextField } from './adminUi';
import { CrudPage, orNull, requireLink, requireText, Row } from './CrudPage';
import { LinkedProcedure, ProcedureSelect } from './ProcedureSelect';

type Form = FormRow & Row;

const EMPTY = { ten_bieu_mau: '', link_tai: '', dinh_dang: '', ma_thu_tuc: '' };

export const FormsAdmin: React.FC = () => (
  <CrudPage<Form, typeof EMPTY>
    table="bieu_mau"
    title="Biểu mẫu"
    description="Mẫu đơn để người dân tải về. Gắn với thủ tục nào thì nút tải hiện ngay trong phiếu của thủ tục đó."
    noun="biểu mẫu"
    belongs={(row) => Boolean(row.link_tai) || !row.link_video} // bảng này chứa cả video
    sort={(a, b) => b.id - a.id}
    nameOf={(row) => displayName(row.ten_bieu_mau) || 'Biểu mẫu chưa có tên'}
    searchText={(row) => `${row.ten_bieu_mau ?? ''} ${row.ma_thu_tuc ?? ''} ${row.dinh_dang ?? ''}`}
    renderRow={(row) => (
      <>
        <p className="font-medium wrap-anywhere">{displayName(row.ten_bieu_mau) || 'Biểu mẫu chưa có tên'}</p>
        <p className="mt-0.5 text-sm text-ink-soft wrap-anywhere">
          {row.dinh_dang && `${row.dinh_dang} · `}
          <LinkedProcedure code={row.ma_thu_tuc} />
        </p>
        {row.link_tai && (
          <a href={row.link_tai} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-9 text-sm font-medium text-admin-700 underline underline-offset-4">
            Mở thử <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
      </>
    )}
    emptyValues={EMPTY}
    toValues={(row) => ({
      ten_bieu_mau: row.ten_bieu_mau ?? '',
      link_tai: row.link_tai ?? '',
      dinh_dang: row.dinh_dang ?? '',
      ma_thu_tuc: row.ma_thu_tuc ?? '',
    })}
    toPayload={(values) => ({
      ten_bieu_mau: requireText(values.ten_bieu_mau, 'tên biểu mẫu'),
      link_tai: requireLink(values.link_tai, 'link tải'),
      dinh_dang: orNull(values.dinh_dang),
      ma_thu_tuc: orNull(values.ma_thu_tuc),
    })}
    renderFields={(values, change) => (
      <div className="space-y-5">
        <TextField label="Tên biểu mẫu" required value={values.ten_bieu_mau} onChange={(ten_bieu_mau) => change({ ten_bieu_mau })} />
        <TextField label="Link tải" required type="url" hint="Nếu để trên Google Drive, mở quyền xem cho bất kỳ ai có đường liên kết." placeholder="https://" value={values.link_tai} onChange={(link_tai) => change({ link_tai })} />
        <TextField label="Loại tệp" suggestions={['PDF', 'Word', 'Excel']} value={values.dinh_dang} onChange={(dinh_dang) => change({ dinh_dang })} />
        <ProcedureSelect value={values.ma_thu_tuc} onChange={(ma_thu_tuc) => change({ ma_thu_tuc })} hint="Không gắn thì mẫu đơn nằm ở mục Mẫu đơn khác" />
      </div>
    )}
    partialDelete={(row) => (row.link_video ? { ten_bieu_mau: null, link_tai: null, dinh_dang: null } : null)}
  />
);
