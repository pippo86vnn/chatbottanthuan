import React from 'react';
import { homeNews, NewsItem } from '../../components/NewsList';
import { neutralTag, TextField } from './adminUi';
import { CrudPage, orNull, requireLink, requireText, Row } from './CrudPage';

type News = NewsItem & Row;

const EMPTY = { tieu_de: '', link_ngoai: '', ngay_dang: '', noi_dung: '', hien_thi_ticker: true };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const formatDate = (value?: string | null) => (value ? value.slice(0, 10).split('-').reverse().join('/') : 'Chưa có ngày');

export const NewsAdmin: React.FC = () => (
  <CrudPage<News, typeof EMPTY>
    table="tin_tuc"
    title="Thông báo"
    description="Trang chủ hiện 3 thông báo mới nhất trong số các tin được bật."
    noun="thông báo"
    sort={(a, b) => (b.ngay_dang ?? '').localeCompare(a.ngay_dang ?? '') || b.id - a.id}
    nameOf={(row) => row.tieu_de || 'Thông báo chưa có tiêu đề'}
    searchText={(row) => `${row.tieu_de ?? ''} ${row.noi_dung ?? ''}`}
    renderRow={(row, rows) => (
      <>
        <p className="font-medium wrap-anywhere">{row.tieu_de}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
          <span className="tabular-nums mr-1">{formatDate(row.ngay_dang)}</span>
          {homeNews(rows).includes(row) && <span className="inline-flex rounded-md border border-green-200 bg-green-50 px-2 py-0.5 text-done">Đang hiện trên trang chủ</span>}
          {row.hien_thi_ticker === false && <span className={neutralTag}>Đã tắt</span>}
          {row.link_ngoai && (
            <a href={row.link_ngoai} target="_blank" rel="noopener noreferrer" className="font-medium text-admin-700 underline underline-offset-4">Mở liên kết</a>
          )}
        </p>
      </>
    )}
    emptyValues={{ ...EMPTY, ngay_dang: today() }}
    toValues={(row) => ({
      tieu_de: row.tieu_de ?? '',
      link_ngoai: row.link_ngoai ?? '',
      ngay_dang: row.ngay_dang?.slice(0, 10) ?? '',
      noi_dung: row.noi_dung ?? '',
      hien_thi_ticker: row.hien_thi_ticker !== false,
    })}
    toPayload={(values) => ({
      tieu_de: requireText(values.tieu_de, 'tiêu đề'),
      link_ngoai: values.link_ngoai.trim() ? requireLink(values.link_ngoai, 'liên kết') : null,
      ngay_dang: orNull(values.ngay_dang),
      noi_dung: orNull(values.noi_dung),
      hien_thi_ticker: values.hien_thi_ticker,
    })}
    renderFields={(values, change) => (
      <div className="space-y-5">
        <TextField label="Tiêu đề" required rows={2} hint="Viết thường, chỉ viết hoa chữ đầu và tên riêng cho dễ đọc" value={values.tieu_de} onChange={(tieu_de) => change({ tieu_de })} />
        <TextField label="Liên kết" type="url" hint="Bài viết đầy đủ trên trang của Trung tâm hoặc Facebook" placeholder="https://" value={values.link_ngoai} onChange={(link_ngoai) => change({ link_ngoai })} />
        <TextField label="Ngày đăng" type="date" value={values.ngay_dang} onChange={(ngay_dang) => change({ ngay_dang })} className="sm:max-w-56" />
        <TextField label="Nội dung" hint="Không bắt buộc" rows={3} value={values.noi_dung} onChange={(noi_dung) => change({ noi_dung })} />
        <label className="flex items-center gap-3 min-h-11 cursor-pointer font-medium">
          <input type="checkbox" checked={values.hien_thi_ticker} onChange={(e) => change({ hien_thi_ticker: e.target.checked })} className="w-6 h-6 accent-admin-700" />
          Hiện trên trang chủ
        </label>
      </div>
    )}
  />
);
