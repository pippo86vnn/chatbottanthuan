import React from 'react';
import { ExternalLink } from 'lucide-react';
import { getYouTubeId } from '../../components/VideoDialog';
import { displayName, FormRow } from '../../lib/procedures';
import { TextField } from './adminUi';
import { CrudPage, orNull, requireLink, requireText, Row } from './CrudPage';
import { LinkedProcedure, ProcedureSelect } from './ProcedureSelect';

type VideoRow = FormRow & Row;

const EMPTY = { tieu_de_video: '', link_video: '', ma_thu_tuc: '' };
const nameOf = (row: VideoRow) => displayName(row.tieu_de_video || row.ten_bieu_mau) || 'Video chưa có tên';

const Thumbnail: React.FC<{ url: string }> = ({ url }) => {
  const youtubeId = getYouTubeId(url);
  if (!youtubeId) return null;
  return <img src={`https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-32 aspect-video rounded-md object-cover bg-slate-200 shrink-0" />;
};

export const VideosAdmin: React.FC = () => (
  <CrudPage<VideoRow, typeof EMPTY>
    table="bieu_mau" // biểu mẫu và video dùng chung một bảng
    title="Video hướng dẫn"
    description="Hiện ở cuối mục Thủ tục. Gắn với thủ tục nào thì có thêm nút xem ngay trong phiếu của thủ tục đó."
    noun="video"
    belongs={(row) => Boolean(row.link_video)}
    sort={(a, b) => b.id - a.id}
    nameOf={nameOf}
    searchText={(row) => `${row.tieu_de_video ?? ''} ${row.ma_thu_tuc ?? ''}`}
    renderRow={(row) => (
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <Thumbnail url={row.link_video!} />
        <div className="flex-1 min-w-48">
          <p className="font-medium wrap-anywhere">{nameOf(row)}</p>
          <p className="mt-0.5 text-sm text-ink-soft wrap-anywhere"><LinkedProcedure code={row.ma_thu_tuc} /></p>
          <a href={row.link_video!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-9 text-sm font-medium text-admin-700 underline underline-offset-4">
            Mở thử <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    )}
    emptyValues={EMPTY}
    toValues={(row) => ({ tieu_de_video: row.tieu_de_video ?? '', link_video: row.link_video ?? '', ma_thu_tuc: row.ma_thu_tuc ?? '' })}
    toPayload={(values) => ({
      tieu_de_video: requireText(values.tieu_de_video, 'tên video'),
      link_video: requireLink(values.link_video, 'link video'),
      ma_thu_tuc: orNull(values.ma_thu_tuc),
    })}
    renderFields={(values, change) => (
      <div className="space-y-5">
        <TextField label="Tên video" required value={values.tieu_de_video} onChange={(tieu_de_video) => change({ tieu_de_video })} />
        <TextField label="Link video" required type="url" hint="Link YouTube thì người dân xem ngay trong trang. Kiểm tra ảnh bên dưới có đúng video cần gắn không." placeholder="https://www.youtube.com/watch?v=" value={values.link_video} onChange={(link_video) => change({ link_video })} />
        <Thumbnail url={values.link_video} />
        <ProcedureSelect value={values.ma_thu_tuc} onChange={(ma_thu_tuc) => change({ ma_thu_tuc })} hint="Không gắn thì video chỉ nằm ở cuối mục Thủ tục" />
      </div>
    )}
    partialDelete={(row) => (row.link_tai ? { tieu_de_video: null, link_video: null } : null)}
  />
);
