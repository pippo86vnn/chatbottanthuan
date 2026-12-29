import React from 'react';
import { ProcedureSlip } from '../../components/ProcedureSlip';
import { procedureData, useCached } from '../../lib/procedureData';
import {
  buildSlip, buildSubmissionText, byPriority, displayName, FormRow, missingInfo, parseSubmission,
  PROCEDURE_COLUMNS, procedureField, ProcedureRow,
} from '../../lib/procedures';
import { neutralTag, TextField, warningTag } from './adminUi';
import { CrudPage, FormError, orNull, requireText, Row, toLines } from './CrudPage';

type Procedure = ProcedureRow & Row;

// Các ô chép thẳng vào cột cùng tên. Bốn ô giấy tờ, nơi nộp, lưu ý, link mẫu đơn
// thì gộp vào cột cach_thuc_nop (xem buildSubmissionText).
const TEXT_COLUMNS = [
  'ten_thu_tuc', 'ma_thu_tuc', 'linh_vuc', 'thoi_gian_xu_ly', 'le_phi',
  'tu_khoa_tim_kiem', 'can_cu_phap_ly', 'mo_ta_ngan',
] as const;
const SUBMISSION_FIELDS = ['documents', 'submit', 'notes', 'formUrls'] as const;

type Values = Record<(typeof TEXT_COLUMNS)[number] | (typeof SUBMISSION_FIELDS)[number] | 'do_uu_tien', string>;

const EMPTY = Object.fromEntries([...TEXT_COLUMNS, ...SUBMISSION_FIELDS, 'do_uu_tien'].map((key) => [key, ''])) as Values;

function toValues(row: Procedure): Values {
  const submission = parseSubmission(row.cach_thuc_nop, row.ten_thu_tuc);
  return {
    ...(Object.fromEntries(TEXT_COLUMNS.map((column) => [column, row[column] ?? ''])) as Values),
    documents: submission.documents.join('\n'),
    submit: submission.submit,
    notes: submission.notes.join('\n'),
    formUrls: submission.formUrls.join('\n'),
    do_uu_tien: String(row.do_uu_tien ?? 0),
  };
}

function toRow(values: Values, row: Procedure | null) {
  const before = row && toValues(row);
  // Chỉ sửa lệ phí thì không động vào nội dung hồ sơ đang có
  const isSubmissionUntouched = before && SUBMISSION_FIELDS.every((field) => before[field] === values[field]);
  const name = values.ten_thu_tuc.trim();
  // Cột này chỉ dùng để tìm kiếm: thường trùng tên thủ tục, vài dòng cũ chứa thêm cách gọi khác thì giữ nguyên
  const searchName = row?.ten_thu_tuc_chuan;
  return {
    ten_thu_tuc: name,
    ten_thu_tuc_chuan: searchName && searchName !== row.ten_thu_tuc ? searchName : name,
    ma_thu_tuc: values.ma_thu_tuc.trim(),
    linh_vuc: orNull(values.linh_vuc),
    thoi_gian_xu_ly: orNull(values.thoi_gian_xu_ly),
    le_phi: orNull(values.le_phi),
    tu_khoa_tim_kiem: orNull(values.tu_khoa_tim_kiem),
    can_cu_phap_ly: orNull(values.can_cu_phap_ly),
    mo_ta_ngan: orNull(values.mo_ta_ngan),
    do_uu_tien: Number(values.do_uu_tien) || 0,
    cach_thuc_nop: isSubmissionUntouched
      ? row.cach_thuc_nop
      : orNull(buildSubmissionText({
          documents: toLines(values.documents),
          submit: values.submit,
          notes: toLines(values.notes),
          formUrls: toLines(values.formUrls),
        })),
  };
}

function toPayload(values: Values, row: Procedure | null) {
  requireText(values.ten_thu_tuc, 'tên thủ tục');
  if (!/^[\w.-]+$/.test(requireText(values.ma_thu_tuc, 'mã thủ tục'))) {
    throw new FormError('Mã thủ tục chỉ gồm chữ số và dấu chấm, ví dụ 1.001.193.');
  }
  if (toLines(values.formUrls).some((url) => !/^https?:\/\/\S+$/i.test(url))) {
    throw new FormError('Link mẫu đơn phải bắt đầu bằng https://, mỗi dòng một link.');
  }
  const priority = Number(values.do_uu_tien);
  if (!Number.isInteger(priority) || priority < 0 || priority > 100) {
    throw new FormError('Thứ tự ưu tiên là số từ 0 đến 100.');
  }
  return toRow(values, row);
}

const missingOf = (row: Procedure) => missingInfo(buildSlip(row, []));

const Fields: React.FC<{
  values: Values;
  change: (patch: Partial<Values>) => void;
  rows: Procedure[];
  row: Procedure | null;
}> = ({ values, change, rows, row }) => {
  const { data } = useCached(procedureData);
  const forms: FormRow[] = data?.forms ?? [];
  const field = (name: keyof Values) => ({ value: values[name], onChange: (value: string) => change({ [name]: value }) });

  return (
    <div className="grid gap-8 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid gap-5 grid-cols-1 sm:grid-cols-2 content-start">
        <TextField label="Tên thủ tục" required rows={2} className="sm:col-span-2" {...field('ten_thu_tuc')} />
        <TextField label="Mã thủ tục" required hint="Ví dụ 1.001.193" {...field('ma_thu_tuc')} />
        <TextField label="Lĩnh vực" hint="Chọn nhóm đang có, hoặc gõ nhóm mới" suggestions={Array.from(new Set(rows.map(procedureField)))} {...field('linh_vuc')} />
        <TextField label="Thời gian giải quyết" hint="Ví dụ 03 ngày làm việc" rows={2} {...field('thoi_gian_xu_ly')} />
        <TextField label="Lệ phí" hint="Không thu thì ghi Miễn phí" rows={2} {...field('le_phi')} />

        <TextField label="Giấy tờ cần chuẩn bị" hint="Mỗi dòng một loại giấy tờ. Người dân sẽ đánh dấu từng dòng." rows={5} className="sm:col-span-2" {...field('documents')} />
        <TextField label="Nơi nộp" hint="Ví dụ: Nộp trực tiếp tại Trung tâm, hoặc trên Cổng Dịch vụ công" rows={2} className="sm:col-span-2" {...field('submit')} />
        <TextField label="Lưu ý cho người dân" hint="Mỗi dòng một ý. Không có thì để trống." rows={2} className="sm:col-span-2" {...field('notes')} />
        <TextField label="Link mẫu đơn" hint="Mỗi dòng một link. Mẫu đơn đã thêm ở mục Biểu mẫu thì không cần nhập lại." rows={2} className="sm:col-span-2" {...field('formUrls')} />

        <TextField
          label="Từ khóa người dân hay dùng"
          hint="Cách gọi hằng ngày, cách nhau bằng dấu phẩy. Ví dụ: mở quán cà phê, buôn bán nhỏ, giấy phép kinh doanh"
          rows={2}
          className="sm:col-span-2"
          {...field('tu_khoa_tim_kiem')}
        />
        <TextField label="Căn cứ pháp lý" rows={2} className="sm:col-span-2" {...field('can_cu_phap_ly')} />
        <TextField label="Mô tả ngắn" hint="Chỉ trợ lý AI đọc, không hiện trên phiếu" rows={2} className="sm:col-span-2" {...field('mo_ta_ngan')} />
        <TextField label="Thứ tự ưu tiên" hint="0 đến 100. Sáu số cao nhất nằm ở mục Thủ tục thường gặp." type="number" {...field('do_uu_tien')} />
      </div>

      <div>
        <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-12rem)] lg:overflow-y-auto">
          <h3 className="font-semibold mb-2">Người dân sẽ thấy</h3>
          <ProcedureSlip preview slip={buildSlip({ ...toRow(values, row), ten_thu_tuc: values.ten_thu_tuc || 'Tên thủ tục' }, forms)} />
          {row?.cach_thuc_nop && (
            <details className="mt-4 text-sm text-ink-soft">
              <summary className="cursor-pointer min-h-11 flex items-center font-medium underline underline-offset-4">Xem nội dung hồ sơ đang lưu</summary>
              <p className="whitespace-pre-line wrap-anywhere">{row.cach_thuc_nop}</p>
            </details>
          )}
        </div>
      </div>
    </div>
  );
};

export const ProceduresAdmin: React.FC<{ view?: string }> = ({ view }) => (
  <CrudPage<Procedure, Values>
    table="thu_tuc"
    columns={PROCEDURE_COLUMNS}
    title="Thủ tục"
    description="Nội dung trợ lý AI dùng để trả lời, cũng là phiếu hướng dẫn hiện cho người dân."
    noun="thủ tục"
    sort={byPriority}
    nameOf={(row) => displayName(row.ten_thu_tuc)}
    searchText={(row) => `${row.ma_thu_tuc} ${row.ten_thu_tuc} ${row.tu_khoa_tim_kiem ?? ''}`}
    group={{ label: 'Lĩnh vực', of: procedureField }}
    flag={{ label: 'Cần bổ sung', test: (row) => missingOf(row).length > 0, initial: view === 'can-bo-sung' }}
    renderRow={(row) => {
      const missing = missingOf(row);
      return (
        <>
          <p className="font-medium wrap-anywhere line-clamp-3">{displayName(row.ten_thu_tuc)}</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
            <span className="tabular-nums mr-1">{row.ma_thu_tuc}</span>
            <span className={neutralTag}>{procedureField(row)}</span>
            {missing.length > 0 && <span className={warningTag}>Thiếu {missing.join(', ')}</span>}
          </p>
        </>
      );
    }}
    emptyValues={EMPTY}
    toValues={toValues}
    toPayload={toPayload}
    renderFields={(values, change, rows, row) => <Fields values={values} change={change} rows={rows} row={row} />}
    dialogWidth="max-w-6xl"
    savedHint="Trợ lý AI dùng nội dung mới sau tối đa 2 phút."
    deleteWarning="Biểu mẫu và video gắn với thủ tục này cũng bị xóa theo."
  />
);
