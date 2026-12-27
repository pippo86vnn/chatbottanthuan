import { procedureData } from './procedureData';
import { buildSlip, rankProcedures, Slip } from './procedures';

// Công cụ tra_cuu_thu_tuc của trợ lý trong mọi cuộc trò chuyện trực tiếp: chạy ngay trên trình duyệt, không có thì mới nhờ server tra Google.

const MAX_RESULTS = 5;
const MIN_COVERAGE = 0.5;

/** formNote: lời dặn trợ lý khi thủ tục này điền đơn được trên máy, rỗng là không */
const describe = (slip: Slip, formNote: string): string =>
  [
    `Tên: ${slip.name}`,
    slip.documents.length > 0 && `Giấy tờ cần chuẩn bị: ${slip.documents.map((doc, i) => `(${i + 1}) ${doc}`).join('; ')}`,
    slip.submit && `Nơi nộp: ${slip.submit}`,
    slip.duration && `Thời gian giải quyết: ${slip.duration}`,
    slip.fee && `Lệ phí: ${slip.fee}`,
    slip.notes.length > 0 && `Ghi chú: ${slip.notes.join('; ')}`,
    formNote && `Điền đơn trên máy: có. ${formNote}`,
  ].filter(Boolean).join('\n');

/** Trả lời bằng chữ cho trợ lý nói lại. onFound: thủ tục khớp nhất, để hiện phiếu hướng dẫn. */
export async function lookUpProcedure(keyword: string, formNote: (slip: Slip) => string, onFound?: (slip: Slip) => void): Promise<string> {
  const data = await procedureData.get().catch(() => null);
  const matches = data ? rankProcedures(data.procedures, keyword).filter((match) => match.coverage >= MIN_COVERAGE) : [];
  if (matches.length > 0) {
    const slips = matches.slice(0, MAX_RESULTS).map((match) => buildSlip(match.row, data!.forms));
    onFound?.(slips[0]);
    return slips.map((slip) => describe(slip, formNote(slip))).join('\n---\n');
  }

  // Trung tâm chưa có dữ liệu: server tra Google
  try {
    const response = await fetch('/api/voice-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword }),
    });
    const result = await response.json();
    if (result.reply) return result.reply;
  } catch (error) {
    console.warn('Lỗi tra cứu Internet khi trò chuyện:', error);
  }
  return 'Không tìm thấy thủ tục nào khớp với từ khoá này.';
}
