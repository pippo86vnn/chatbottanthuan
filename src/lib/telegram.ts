// Chỉ chạy phía server (đọc process.env). Không import vào code client.
import { maskPersonalData } from './pii';

export type AlertType = 'FALLBACK' | 'SECURITY' | 'CONTACT' | 'ERROR';

// Cảnh báo lỗi hệ thống chỉ gửi tối đa 1 tin cho mỗi loại lỗi trong khoảng này.
// Khi Gemini hết quota hoặc quá tải, mỗi request đều lỗi; không giới hạn thì nhóm Telegram bị spam.
const ERROR_ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const errorAlertState = new Map<string, { lastSentAt: number; suppressed: number }>();

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Gửi cảnh báo lên nhóm Telegram.
 * - userQuestion được che SĐT/CCCD/email trước khi gửi.
 * - extraInfo: với CONTACT là SĐT cần gọi lại (giữ nguyên); với ERROR là mô tả lỗi.
 * - errorKey: với ERROR, các lỗi cùng khóa được gộp theo ERROR_ALERT_COOLDOWN_MS.
 */
export function sendTelegramAlert(type: AlertType, userQuestion: string, extraInfo?: string, errorKey?: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.error("Thiếu TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID trong biến môi trường.");
    return;
  }

  let suppressedNote = '';
  if (type === 'ERROR') {
    const key = errorKey || 'khac';
    const now = Date.now();
    const state = errorAlertState.get(key);
    if (state && now - state.lastSentAt < ERROR_ALERT_COOLDOWN_MS) {
      state.suppressed += 1;
      return;
    }
    if (state && state.suppressed > 0) {
      suppressedNote = `\n🔁 <b>Đã gộp:</b> ${state.suppressed} lỗi cùng loại trong ${ERROR_ALERT_COOLDOWN_MS / 60000} phút trước.`;
    }
    errorAlertState.set(key, { lastSentAt: now, suppressed: 0 });
  }

  const question = escapeHtml(maskPersonalData(userQuestion || '').slice(0, 500));
  const extra = escapeHtml(extraInfo || '');

  let text = '';
  switch (type) {
    case 'FALLBACK':
      text = `🔴 <b>CẢNH BÁO: CHATBOT THIẾU KIẾN THỨC</b>\n👤 <b>Người dân hỏi:</b> "${question}"\n❌ <b>Tình trạng:</b> Không tìm thấy thủ tục liên quan trong RAG / AI không có dữ liệu.\n⚙️ <b>Hành động:</b> Đề nghị bổ sung thủ tục này vào Supabase.`;
      break;
    case 'SECURITY':
      text = `🚫 <b>CẢNH BÁO: TỪ KHÓA NHẠY CẢM / KHIẾU NẠI</b>\n👤 <b>Nội dung:</b> "${question}"\n⚠️ <b>Trạng thái:</b> Đã chặn trả lời tự động bằng AI.`;
      break;
    case 'CONTACT':
      text = `📞 <b>YÊU CẦU GỌI LẠI TỪ CÔNG DÂN</b>\n👤 <b>Câu hỏi gần nhất:</b> "${question}"\n📱 <b>Thông tin liên hệ (SĐT):</b> ${extra || 'Không có'}\n⚙️ <b>Hành động:</b> Đề nghị bộ phận tiếp dân liên hệ hỗ trợ.`;
      break;
    case 'ERROR':
      text = `🛠️ <b>CẢNH BÁO KỸ THUẬT: LỖI HỆ THỐNG</b>\n❌ <b>Chi tiết lỗi:</b> ${extra.slice(0, 500) || 'Không xác định'}${suppressedNote}\n⚙️ <b>Hành động:</b> Kỹ thuật viên kiểm tra API Gemini / Supabase ngay lập tức.`;
      break;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
    }),
  })
    .then(async (res) => {
      if (!res.ok) {
        console.error(`Telegram từ chối cảnh báo (${res.status}):`, await res.text());
      }
    })
    .catch((err) => {
      console.error('Lỗi khi gửi cảnh báo Telegram:', err);
    });
}
