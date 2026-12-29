import React, { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { card } from '../../components/ui';
import { adminHref } from '../../hooks/useHashRoute';
import { NGUON } from '../../lib/nguonTraLoi';
import { procedureData, useCached } from '../../lib/procedureData';
import { buildSlip, displayName, missingInfo } from '../../lib/procedures';
import { supabase } from '../../lib/supabase';
import { LoadState, PageHeader } from './adminUi';
import { Column, ColumnChart, RankedBars } from './charts';
import { explainError } from './explainError';
import { useRole } from './role';

interface Period {
  label: string;
  days: number;
  /** Gộp mấy ngày thành một cột */
  columnDays: number;
  labelEvery: number;
}

const PERIODS: Period[] = [
  { label: '7 ngày', days: 7, columnDays: 1, labelEvery: 1 },
  { label: '30 ngày', days: 30, columnDays: 1, labelEvery: 7 },
  { label: '3 tháng', days: 91, columnDays: 7, labelEvery: 3 },
];
const TOP_PROCEDURES = 6;
const RECENT_QUESTIONS = 5;

/** Số câu cùng ngày, cùng nguồn, cùng đánh giá. Supabase đếm sẵn (hàm thong_ke_nhat_ky) nên vai trò không được đọc nhật ký vẫn xem được số liệu. */
interface LogGroup {
  ngay: string; // vd 2026-12-27
  nguon: string | null;
  danh_gia: string | null;
  so: number;
}

interface RecentQuestion {
  id: number;
  created_at: string;
  cau_hoi: string;
}

interface Report {
  period: Period;
  since: Date;
  groups: LogGroup[];
  sessions: number;
  /** Nguyên văn câu hỏi, chỉ có khi người xem là quản trị viên */
  recent: { unhelpful: RecentQuestion[]; fromInternet: RecentQuestion[] } | null;
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const formatDay = (date: Date) => date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const formatDayMonth = (date: Date) => formatDay(date).slice(0, 5);

const total = (groups: LogGroup[]) => groups.reduce((sum, { so }) => sum + so, 0);

async function loadCounts(since: Date): Promise<{ nhom: LogGroup[]; so_phien: number }> {
  const { data, error } = await supabase.rpc('thong_ke_nhat_ky', { tu: since.toISOString(), bo_qua: NGUON.chaoHoi });
  if (error) throw error;
  return data;
}

async function loadRecent(column: string, value: string, since: Date): Promise<RecentQuestion[]> {
  const { data, error } = await supabase
    .from('nhat_ky_chat')
    .select('id, created_at, cau_hoi')
    .eq(column, value)
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
    .limit(RECENT_QUESTIONS);
  if (error) throw error;
  return data;
}

async function loadReport(period: Period, canReadLogs: boolean): Promise<Report> {
  const since = addDays(new Date(), 1 - period.days); // tính cả hôm nay
  const [counts, unhelpful, fromInternet] = await Promise.all([
    loadCounts(since),
    canReadLogs ? loadRecent('danh_gia', 'Dislike', since) : [],
    canReadLogs ? loadRecent('nguon_du_lieu', NGUON.internet, since) : [],
  ]);
  return { period, since, groups: counts.nhom, sessions: counts.so_phien, recent: canReadLogs ? { unhelpful, fromInternet } : null };
}

function toColumns({ period, since }: Report, questions: LogGroup[]): Column[] {
  const { days, columnDays } = period;
  const counts = new Array<number>(days / columnDays).fill(0);
  for (const { ngay, so } of questions) {
    const day = Math.round((new Date(`${ngay}T00:00`).getTime() - since.getTime()) / 86_400_000);
    const index = Math.floor(day / columnDays);
    if (index in counts) counts[index] += so;
  }
  return counts.map((value, index) => {
    const start = addDays(since, index * columnDays);
    if (columnDays > 1) {
      return { value, label: formatDayMonth(start), fullLabel: `${formatDayMonth(start)} đến ${formatDay(addDays(start, columnDays - 1))}` };
    }
    return {
      value,
      label: days <= 7 ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][start.getDay()] : formatDayMonth(start),
      fullLabel: `${start.toLocaleDateString('vi-VN', { weekday: 'long' })}, ${formatDay(start)}`,
    };
  });
}

function countProcedures(groups: LogGroup[]) {
  const counts = new Map<string, number>();
  for (const { nguon, so } of groups) if (nguon) counts.set(nguon, (counts.get(nguon) ?? 0) + so);
  for (const label of Object.values(NGUON)) counts.delete(label); // còn lại là tên thủ tục
  return Array.from(counts, ([name, value]) => ({ name: displayName(name), value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, TOP_PROCEDURES);
}

const Tile: React.FC<{ label: string; value: string | number; detail: React.ReactNode; isEmpty?: boolean }> = ({ label, value, detail, isEmpty }) => (
  <div className={`${card} p-4`}>
    <p className="font-medium leading-snug">{label}</p>
    <p className={isEmpty ? 'mt-2 text-lg text-ink-soft' : 'mt-1 text-3xl font-bold'}>{value}</p>
    <p className="mt-1 text-sm text-ink-soft">{detail}</p>
  </div>
);

const linkClass = 'font-medium text-admin-700 underline underline-offset-4';

interface QuestionListProps {
  title: string;
  description: string;
  emptyText: string;
  questions: RecentQuestion[];
  total: number;
  href: string;
}

const QuestionList: React.FC<QuestionListProps> = ({ title, description, emptyText, questions, total, href }) => (
  <section className={`${card} p-4 sm:p-5`}>
    <h2 className="font-semibold">{title}</h2>
    {total === 0 ? (
      <p className="mt-1 text-ink-soft">{emptyText}</p>
    ) : (
      <>
        <p className="mt-1 text-ink-soft">{description}</p>
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {questions.map((question) => (
            <li key={question.id} className="py-2.5">
              <p className="line-clamp-2 wrap-anywhere">{question.cau_hoi}</p>
              <p className="text-sm text-ink-soft">{formatDay(new Date(question.created_at))}</p>
            </li>
          ))}
        </ul>
        <a href={href} className={`${linkClass} inline-flex items-center min-h-11`}>Xem cả {total} câu trong Nhật ký</a>
      </>
    )}
  </section>
);

const ReportView: React.FC<{ report: Report }> = ({ report }) => {
  const { period, groups, sessions, recent } = report;
  const questions = groups.filter(({ nguon }) => nguon !== NGUON.chaoHoi);
  const questionCount = total(questions);
  const countSource = (source: string | null) => total(questions.filter(({ nguon }) => nguon === source));

  const internet = countSource(NGUON.internet);
  const callbacks = countSource(NGUON.goiLai);
  const unknown = countSource(null); // nhật ký cũ chưa ghi nguồn
  const answered = questionCount - unknown - callbacks - countSource(NGUON.nhayCam);

  const helpful = total(groups.filter(({ danh_gia }) => danh_gia === 'Like'));
  const unhelpful = total(groups.filter(({ danh_gia }) => danh_gia === 'Dislike'));
  const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Câu hỏi của người dân" value={questionCount.toLocaleString('vi-VN')} detail={`từ ${sessions.toLocaleString('vi-VN')} cuộc trò chuyện`} />
        <Tile
          label="Trả lời bằng dữ liệu của Trung tâm"
          isEmpty={answered === 0}
          value={answered ? percent(answered - internet, answered) : 'Chưa có số liệu'}
          detail={
            <>
              {answered > 0 && `${internet} trong ${answered} câu phải tra Internet. `}
              {unknown > 0 && `${unknown} câu cũ chưa ghi nguồn.`}
            </>
          }
        />
        <Tile
          label="Câu trả lời có ích"
          isEmpty={helpful + unhelpful === 0}
          value={helpful + unhelpful ? percent(helpful, helpful + unhelpful) : 'Chưa có đánh giá'}
          detail={helpful + unhelpful ? `${helpful} trong ${helpful + unhelpful} lượt đánh giá` : 'Người dân bấm Có hoặc Chưa dưới câu trả lời'}
        />
        <Tile
          label="Yêu cầu gọi lại"
          value={callbacks}
          detail={callbacks && recent ? <a href={adminHref('nhat-ky/goi-lai')} className={linkClass}>Xem trong Nhật ký</a> : 'Số điện thoại được gửi qua nhóm Telegram'}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <ColumnChart
          title={period.columnDays > 1 ? 'Số câu hỏi mỗi tuần' : 'Số câu hỏi mỗi ngày'}
          unit="câu hỏi"
          columns={toColumns(report, questions)}
          labelEvery={period.labelEvery}
        />
        <RankedBars title="Thủ tục được hỏi nhiều nhất" rows={countProcedures(groups)} emptyText="Chưa có câu hỏi nào về thủ tục trong khoảng thời gian này." />
      </div>

      {recent && (
        <div className="grid gap-4 lg:grid-cols-2">
          <QuestionList
            title="Câu hỏi phải tra Internet"
            description="Trung tâm chưa có dữ liệu cho những câu này. Thêm thủ tục hoặc từ khóa để trợ lý trả lời chắc hơn."
            emptyText="Không có câu nào phải tra Internet."
            questions={recent.fromInternet}
            total={internet}
            href={adminHref('nhat-ky/tra-internet')}
          />
          <QuestionList
            title="Câu trả lời chưa giúp được"
            description="Người dân đã bấm Chưa dưới những câu trả lời này."
            emptyText="Không có câu nào bị báo là chưa giúp được."
            questions={recent.unhelpful}
            total={unhelpful}
            href={adminHref('nhat-ky/chua-giup-duoc')}
          />
        </div>
      )}
    </div>
  );
};

/** Nhắc cán bộ bổ sung những thủ tục mà phiếu hướng dẫn còn thiếu mục. */
const IncompleteProcedures: React.FC = () => {
  const { canEdit } = useRole();
  const { data } = useCached(procedureData);
  const incomplete = data?.procedures.filter((row) => missingInfo(buildSlip(row, [])).length > 0).length;
  if (!data || !incomplete) return null;
  return (
    <p className="mb-5 flex items-start gap-3 rounded-xl border border-gold bg-gold/15 px-4 py-3">
      <TriangleAlert className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        {incomplete} trong {data.procedures.length} thủ tục chưa ghi đủ nơi nộp, lệ phí, thời gian giải quyết hoặc giấy tờ.{' '}
        <a href={adminHref('thu-tuc/can-bo-sung')} className="font-semibold underline underline-offset-4">{canEdit ? 'Xem và bổ sung' : 'Xem danh sách'}</a>
      </span>
    </p>
  );
};

export const DashboardAdmin: React.FC = () => {
  const { isAdmin } = useRole();
  const [period, setPeriod] = useState(PERIODS[1]);
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setError(null);
    loadReport(period, isAdmin).then(
      (result) => isCurrent && setReport(result),
      (problem) => isCurrent && setError(explainError(problem))
    );
    return () => {
      isCurrent = false;
    };
  }, [period, attempt, isAdmin]);

  return (
    <>
      <PageHeader title="Tổng quan" description="Người dân đang hỏi gì, trợ lý trả lời tới đâu và chỗ nào cần bổ sung." />
      <IncompleteProcedures />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
        <div role="group" aria-label="Khoảng thời gian" className="inline-flex rounded-lg border border-admin-500 bg-white overflow-hidden">
          {PERIODS.map((item) => (
            <button
              key={item.days}
              type="button"
              aria-pressed={item === period}
              onClick={() => setPeriod(item)}
              className="min-h-11 px-4 font-medium border-l border-admin-500 first:border-l-0 -outline-offset-2 hover:bg-admin-50 aria-pressed:bg-admin-700 aria-pressed:text-white aria-pressed:[--focus-ring:#fff]"
            >
              {item.label}
            </button>
          ))}
        </div>
        {report && !error && <p className="text-sm text-ink-soft">Từ {formatDay(report.since)} đến hôm nay</p>}
      </div>

      {error || !report ? (
        <LoadState error={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <div aria-busy={report.period !== period} className={report.period !== period ? 'opacity-50' : undefined}>
          <ReportView report={report} />
        </div>
      )}
    </>
  );
};
