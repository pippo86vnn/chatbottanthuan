# Danh mục dự án — `D:\dvctanthuan`

> Lập ngày 2026-12-06. Chỉ đọc mã nguồn, không chỉnh sửa gì.
> "Lần sửa gần nhất" lấy theo commit git. Nếu file chưa commit hoặc bị git bỏ qua thì lấy ngày sửa file.

Thư mục này là **một repo git duy nhất** (`main`, 25 commit, từ 2026-08-14 đến 2026-10-26). Trong đó có **1 ứng dụng chính**, **1 thư viện prompt/skill đi kèm** và **vài script tiện ích lẻ**.
Không tìm thấy dự án Apps Script (`.gs`, `appsscript.json`, `.clasp.json`), n8n (workflow JSON), notebook hay dự án Python độc lập nào.

## Bảng tổng hợp

| # | Dự án | Mục đích | Công nghệ | File chính | Mức độ hoàn thiện | Lần sửa gần nhất |
|---|---|---|---|---|---|---|
| 1 | **Chatbot Cổng DVC phường Tân Thuận** (`chatbottanthuan`) | Trợ lý AI hỏi đáp thủ tục hành chính cho người dân. Hỗ trợ chat chữ, ảnh và thoại trực tiếp. Có FAQ, tin tức, biểu mẫu và trang quản trị cho cán bộ. Gửi cảnh báo qua Telegram khi người dân xin liên hệ, khi có nội dung nhạy cảm hoặc khi thiếu dữ liệu. | TypeScript, React 19, Vite 6, Tailwind 4, Express, WebSocket (`ws`), Google Gemini (`@google/genai`, chat + Live Voice + Google Search), Supabase (DB + Auth), Telegram Bot API. Khởi tạo từ Google AI Studio. | `server.ts`, `src/App.tsx`, `src/components/ChatAssistant.tsx`, `src/components/FaqList.tsx`, `src/hooks/useLiveVoice.ts`, `src/pages/AdminPanel.tsx`, `src/pages/admin/*`, `src/config.ts` | **Khoảng 85–90%: chạy được, đang hoàn thiện.** Các tính năng chính đã đủ. Phần bảo mật Live Voice đang làm dở, chưa commit (xem ghi chú). | Commit: **2026-10-26** (`18ba5ae`). File chưa commit: `server.ts` 2026-10-27, `useLiveVoice.ts` 2026-11-09 |
| 2 | **Thư viện skill "Agency"** (`skills/`) | Bộ 270 prompt vai trò chuyên gia (`agency-*/SKILL.md`) dùng cho Antigravity/Gemini, chia 8 nhóm lớn kèm nhóm con. Có script tự phân loại thư mục. Không liên quan trực tiếp đến chatbot. | Markdown (SKILL.md có frontmatter). Script phân loại viết bằng Python và Node.js. | `skills/README.md`, `skills/organize_skills_v2.py` (bản dùng thật), `skills/organize_skills.py`, `skills/organize_skills.js` (bản cũ, 1 lớp), `skills/undo_skills.py` (hoàn tác) | **Hoàn chỉnh, dùng như tài nguyên tham khảo.** Đã phân loại xong 2 lớp. Các script ghi cứng đường dẫn `D:\supabasedvc\skills`, nên chạy ở thư mục hiện tại sẽ không đúng. | Commit: **2026-08-25** (`ca24871`). Script sửa lần cuối 2026-08-19 |
| 3 | **Script tiện ích lẻ** | Các script kiểm tra một lần: `check-supabase.ts` tìm các dòng còn chữ "Tân Mỹ" trong các bảng Supabase (rà soát sau sáp nhập địa giới); `test-gas.js` gọi thử API Google Apps Script (`GAS_API_URL`) để lấy danh sách thủ tục; `braces.txt` là log tạm. | TypeScript (`tsx`, `@supabase/supabase-js`), Node.js `fetch` | `check-supabase.ts`, `test-gas.js`, `braces.txt` | **Script dùng một lần, không phải sản phẩm.** `check-supabase.ts` bị `.gitignore` bỏ qua nên không có trong repo. `braces.txt` gần như rỗng, có thể xóa. | `check-supabase.ts`: 2026-10-26 (file, chưa commit). `test-gas.js`: 2026-08-14 (`3e20cd6`). `braces.txt`: 2026-10-26 (`54d689b`) |

## Chi tiết dự án 1: Chatbot Cổng DVC phường Tân Thuận

**Máy chủ (`server.ts`)**
- `POST /api/chat`: bắt yêu cầu liên hệ và từ khóa nhạy cảm trước. Các câu còn lại gửi cho Gemini kèm dữ liệu nội bộ (có nhận ảnh). Khi thiếu dữ liệu thì tìm trên Google, kèm 1 nguồn, và trả âm thanh đọc câu trả lời (TTS).
- `POST /api/voice-search`: tìm kiếm cho chế độ thoại.
- `POST /api/log-chat`, `POST /api/rate-chat`: ghi nhật ký và đánh giá vào bảng `nhat_ky_chat`.
- `POST /api/voice/session` kèm WebSocket proxy: trình duyệt xin vé tạm (60 giây) rồi kết nối qua máy chủ tới Gemini Live, để không lộ API key. Có kiểm tra Origin và giới hạn số kết nối.
- Có giới hạn tần suất truy cập (rate limit). Dùng Vite middleware khi chạy dev, phục vụ thư mục `dist/` khi chạy production.

**Giao diện người dân**: khung chat, danh sách FAQ (cột bên hoặc ngăn kéo trên điện thoại), cửa sổ thoại trực tiếp, dòng tin chạy, màn hình chờ, nút Zalo OA.

**Trang quản trị** (đăng nhập bằng Supabase Auth): Dashboard, Thủ tục, Biểu mẫu, FAQ, Tin tức, Video, Dữ liệu huấn luyện, Nhật ký chat.

**Bảng Supabase**: `thu_tuc`, `bieu_mau`, `faq`, `tin_tuc`, `nhat_ky_chat`.

**Biến môi trường**: `GEMINI_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `APP_URL`.

**Lệnh**: `npm run dev`, `npm run build` (tạo `dist/server.cjs`), `npm start`, `npm run lint` (`tsc --noEmit`).

### Những điểm chưa hoàn thiện
1. **Thay đổi chưa commit** trong `server.ts` (khoảng +260 dòng: vé phiên thoại, giới hạn cuộc gọi đồng thời, `trust proxy`, cấu hình Live do máy chủ quyết định) và trong `src/hooks/useLiveVoice.ts`.
2. **Lỗi lùi trong thay đổi chưa commit:** `const PORT = process.env.PORT || 3000` bị đổi lại thành `const PORT = 3000`, làm mất bản sửa của commit `18ba5ae`. Khi triển khai lên nền tảng tự cấp cổng, máy chủ sẽ lắng nghe sai cổng.
3. `src/components/VoiceAssistant.tsx` chỉ còn dòng `// deleted`. Đây là file thừa, nên xóa hẳn.
4. `README.md` vẫn là mẫu mặc định của AI Studio, chưa mô tả dự án thật.
5. Chưa có kiểm thử tự động. Thư mục `dist/` đang trống, tức là chưa build bản production trên máy này.
