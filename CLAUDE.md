# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dự án

Chatbot "Trợ lý AI hành chính công" của **Trung tâm Phục vụ hành chính công phường Tân Thuận** (TP.HCM). Dự án được khởi tạo từ Google AI Studio (xem `README.md`, `metadata.json`). Thư mục `skills/` là thư viện prompt không liên quan đến ứng dụng; đừng sửa nó khi làm việc trên chatbot.

## Lệnh

```powershell
npm install
npm run dev      # tsx server.ts: Express + Vite middleware, cổng 3000, có HMR (tắt bằng DISABLE_HMR=true)
npm run lint     # tsc --noEmit: đây là bước kiểm tra duy nhất, dự án không có test
npm run build    # vite build -> dist/ và esbuild server.ts -> dist/server.cjs
npm start        # node dist/server.cjs (cần NODE_ENV=production để phục vụ dist/ thay vì Vite)
```

Biến môi trường đọc từ `.env.local` rồi `.env`: `GEMINI_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (bắt buộc ở server sau khi áp dụng RLS, vì chỉ server ghi `nhat_ky_chat`), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `APP_URL` (dùng khi kiểm tra Origin cho WebSocket), `PORT`.

Thử server mà không đụng tới Gemini/Supabase/Telegram thật: để trống `TELEGRAM_BOT_TOKEN`, trỏ `VITE_SUPABASE_URL` vào địa chỉ không tồn tại, và đặt `GOOGLE_GEMINI_BASE_URL` (SDK `@google/genai` đọc biến này) vào một máy chủ giả trả 429 hoặc chậm để thử nhánh hết hạn mức/timeout.

`check-supabase.ts` (bị gitignore) và `test-gas.js` là script kiểm tra chạy tay, không thuộc ứng dụng.

## Kiến trúc

Một tiến trình Node duy nhất (`server.ts`) vừa phục vụ API vừa phục vụ SPA React (`src/`). Không có router: `App.tsx` chuyển giữa tab `chat` và `admin` bằng state.

**Luồng chat chữ, RAG chạy ở server:**
1. `ChatAssistant.tsx` `handleSend` nén ảnh (nếu có) rồi gửi `POST /api/chat` với `{ messages, image?, session_id }`. Client **không** gửi context; server bỏ qua mọi trường `context`.
2. `parseChatInput()` kiểm tra kiểu và độ dài, giữ 10 lượt lịch sử gần nhất.
3. Server lần lượt: (a) có SĐT (`findPhoneNumber`) hoặc câu xin gọi lại rõ ràng thì gửi Telegram `CONTACT` và trả lời cố định (chỉ chữ "liên hệ" thì không tính); (b) có từ khóa nhạy cảm thì gửi Telegram `SECURITY` và đưa hotline; (c) `buildProcedureContext()` chấm điểm từ khóa trên `thu_tuc` + `bieu_mau` (cache 2 phút trong bộ nhớ, tối đa 12 thủ tục). Có kết quả thì gọi Gemini với prompt nội bộ. Nếu model trả `CHUA_CO_DU_LIEU_NOI_BO` hoặc câu từ chối, hoặc không có kết quả, thì (d) gọi Gemini với `googleSearch` và gắn 1 nguồn (ưu tiên `.gov.vn`/`thuvienphapluat.vn`), đồng thời gửi Telegram `FALLBACK`.
4. Mọi câu trả lời đi qua `cleanAdminUnits()` để thay "quận/huyện" thành "phường/xã".
5. `saveChatLog()` ghi `nhat_ky_chat` (đã che SĐT/CCCD/email; `nguon_du_lieu` là tên thủ tục khớp nhất, "Tra cứu Internet", "Yêu cầu gọi lại" hoặc "Nội dung nhạy cảm") và trả `logId` kèm câu trả lời. `/api/rate-chat` cập nhật đánh giá theo `logId` + `session_id`.
6. Lỗi Gemini: mỗi lần thử timeout 20 giây, thử lại 1 lần với 429/500/503, toàn bộ câu hỏi bị chặn ở 35 giây (`CHAT_DEADLINE_MS`). Hết hạn mức/quá tải/timeout trả 503 kèm câu "quá tải, gọi hotline"; lỗi khác trả 500. Cảnh báo Telegram `ERROR` được gộp theo loại lỗi, tối đa 1 tin/5 phút (`src/lib/telegram.ts`).

**Luồng thoại trực tiếp (Gemini Live):**
`useLiveVoice.ts` xin vé `POST /api/voice/session` rồi mở WebSocket `/ws/live-voice?token=...`. Server làm proxy tới Gemini `BidiGenerateContent` bằng API key phía server. Server thay mọi bản tin `setup` từ client bằng `AUTHORITATIVE_LIVE_SETUP` (model, system prompt, tool), giới hạn 5 phút mỗi cuộc gọi, ngắt sau 60 giây không có dữ liệu, 1 cuộc gọi mỗi IP, 10 cuộc gọi toàn hệ thống. Tool `tra_cuu_thu_tuc` được **thực thi ở trình duyệt** trên bảng `thu_tuc` đã tải sẵn; không khớp thì gọi `/api/voice-search` (Gemini + Google Search). Vé, bộ đếm IP và rate limit đều nằm trong bộ nhớ tiến trình.

**Nút micro trong khung chat** (`useVoiceChat.ts`) dùng Web Speech API của trình duyệt (`vi-VN`) để đọc thành chữ rồi gửi như chat thường. TTS phía server đã tắt (`getTTS` trả về chuỗi rỗng).

**Dữ liệu (Supabase):** `thu_tuc`, `bieu_mau` (một bảng chứa cả biểu mẫu `ten_bieu_mau/link_tai` lẫn video `tieu_de_video/link_video`, nối với thủ tục qua `ma_thu_tuc`), `faq`, `tin_tuc`, `nhat_ky_chat`, `quan_tri_vien`. Phân quyền nằm trong `supabase/migrations/20261206_phan_quyen_quan_tri.sql` (chạy tay trong SQL Editor): bảng nội dung ai cũng đọc, chỉ quản trị viên ghi; `nhat_ky_chat` chỉ quản trị viên đọc/sửa/xóa, server ghi bằng service role key. Trang admin ghi thẳng vào Supabase từ trình duyệt bằng anon key + phiên Supabase Auth; `AdminPanel.tsx` gọi RPC `la_quan_tri_vien()` và đăng xuất tài khoản không có trong `quan_tri_vien` (đây chỉ là lớp giao diện, RLS mới là lớp bảo vệ thật).

**Telegram** (`src/lib/telegram.ts`) chỉ chạy phía server (đọc `process.env`); đừng import nó vào code client. Nó tự che dữ liệu cá nhân trong câu hỏi và escape HTML.

## Người dùng cuối

- **Người dân và doanh nghiệp** tra cứu thủ tục, phần lớn dùng điện thoại, nhiều người lớn tuổi và ít quen công nghệ. Có thể còn chạy trên màn hình kiosk tại Trung tâm (đó là lý do có `Screensaver.tsx` sau 2 phút không thao tác). Giao diện, câu trả lời và thông báo lỗi đều bằng tiếng Việt, ngắn, dễ đọc trên màn hình nhỏ.
- **Cán bộ Trung tâm** dùng trang Quản trị để cập nhật thủ tục/FAQ/biểu mẫu/tin tức và xem nhật ký chat.
- **Cán bộ trực / kỹ thuật viên** nhận cảnh báo qua nhóm Telegram (yêu cầu gọi lại, nội dung nhạy cảm, thiếu dữ liệu, lỗi hệ thống).

## Dữ liệu cá nhân

Coi những dữ liệu sau là dữ liệu cá nhân (theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân) và không đưa vào log console, Telegram hay prompt nhiều hơn mức cần thiết. Trước khi lưu nhật ký hoặc gửi bên thứ ba, che bằng `maskPersonalData()` (`src/lib/pii.ts`); giao diện chat có dòng nhắc người dân không nhập số CCCD/số tài khoản:
- Nội dung câu hỏi của người dân (`nhat_ky_chat.cau_hoi`): thường chứa họ tên, SĐT, số CCCD, địa chỉ, hoàn cảnh gia đình (khai tử, ly hôn, nhận con...).
- Ảnh người dân tải lên (thường là ảnh CCCD, giấy tờ): gửi thẳng cho Gemini, không lưu ở server.
- Âm thanh giọng nói trong Live Voice (chuyển tiếp tới Google).
- SĐT bị bắt bởi regex rồi gửi lên Telegram (`CONTACT`).
- Địa chỉ IP (bộ đếm Live Voice, rate limit), `session_id`.
- Email/tài khoản cán bộ quản trị (Supabase Auth).

## Giới hạn chi phí

- **Dùng Gemini API trả phí** (không phải free tier), nên tính tiền theo token và theo lượt Google Search grounding. Mọi thay đổi phải giữ hoặc giảm số lần gọi Gemini cho mỗi câu hỏi. Hiện tại một câu hỏi có thể tốn 2 lần gọi (lần nội bộ bị từ chối rồi lần Google Search), cộng 1 lần thử lại khi gặp 429/5xx. Tránh thêm lần gọi phụ (phân loại ý định, tóm tắt, TTS...) nếu không thật sự cần.
- Giữ prompt và `context` gọn: lịch sử hội thoại và số thủ tục đưa vào context ảnh hưởng trực tiếp đến chi phí. Hủy request bằng `abortSignal` vẫn bị tính phí phần Google đã xử lý.
- Giữ các giới hạn chống lạm dụng hiện có (rate limit 15 request/phút/IP cho chat, 30/phút cho đánh giá, 5 phút/cuộc gọi Live, 10 cuộc gọi đồng thời) trừ khi được yêu cầu nới.
- Supabase vẫn ở mức miễn phí: tránh query tải cả bảng lặp lại không cần thiết.

## Quy ước code hiện có

- **Nội dung trả lời của bot (bắt buộc, nằm trong mọi prompt):** gọi đúng tên "Trung tâm Phục vụ hành chính công phường Tân Thuận", không dùng "UBND phường"; không dùng "quận/huyện" (đã bỏ cấp quận/huyện) và giữ `cleanAdminUnits()` làm lớp sửa sau; xưng "tôi", gọi "Quý bà con"/"Anh/Chị"; tối đa 3 ý; link Markdown ngắn `[Tên](URL)`, không dán URL thô. Hotline (028) 38.72.80.32 và Zalo OA `https://zalo.me/175974918738385425` đang được ghi cứng ở nhiều nơi (prompt server, prompt client, component).
- Các quy tắc prompt bị lặp ở nhiều chỗ: 2 prompt trong `/api/chat`, prompt `/api/voice-search`, `AUTHORITATIVE_LIVE_SETUP` trong `server.ts` và bản sao trong `useLiveVoice.ts`. Khi đổi quy tắc phải đổi đồng bộ; bản trên server là bản có hiệu lực cho Live Voice.
- Mọi lời gọi Gemini nằm ở server; API key không bao giờ đưa xuống client.
- Chú thích, chuỗi giao diện, thông báo lỗi viết bằng tiếng Việt. Tên cột DB là snake_case tiếng Việt không dấu (`ten_thu_tuc`, `ma_thu_tuc`, `cach_thuc_nop`, `tu_khoa_tim_kiem`, `cau_hoi`, `danh_gia`).
- React function component dạng `export const Ten: React.FC = () => ...` (named export; riêng `App` là default). Hook để trong `src/hooks/`, client Supabase dùng chung `src/lib/supabase.ts`. Dữ liệu Supabase phần lớn để kiểu `any`.
- Tailwind v4, thiết kế mobile-first với breakpoint `sm:`/`md:`; màu thương hiệu là thang `admin-50…950` khai báo trong `src/index.css` (`@theme`).
- Import có thể kèm đuôi `.tsx` (`allowImportingTsExtensions`); alias `@/` trỏ về thư mục gốc.
- Commit message bằng tiếng Việt, thường có tiền tố `feat:` / `fix:` / `style:`.
