# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dự án

Chatbot "Trợ lý AI hành chính công" của **Trung tâm Phục vụ hành chính công phường Tân Thuận** (TP.HCM). Dự án được khởi tạo từ Google AI Studio (xem `README.md`, `metadata.json`). Thư mục `skills/` là thư viện prompt không liên quan đến ứng dụng; đừng sửa nó khi làm việc trên chatbot.

Repo để **công khai** trên GitHub: không commit kết quả rà soát bảo mật, mô tả lỗ hổng chưa vá, khóa API hay câu hỏi thật của người dân.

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

Một tiến trình Node duy nhất (`server.ts`) vừa phục vụ API vừa phục vụ SPA React (`src/`). Không dùng thư viện router: `App.tsx` chọn màn hình theo `location.hash` qua `useHashRoute.ts`, nhờ vậy nút Quay lại của điện thoại hoạt động và gửi được liên kết tới từng thủ tục:
- `#hoi-tro-ly` (trang chủ và hội thoại), `#lien-he`
- `#thu-tuc`, `#thu-tuc/<mã>`, `#thu-tuc/nhom/<lĩnh vực>`: tạo bằng `procedureHref()`, `fieldHref()`
- `#dien-don`, `#dien-don/<mẫu>`, `#dien-don/<mẫu>/<mã câu hỏi>` (hoặc `xem-lai`, `xong`): tạo bằng `formHref()`
- `#quan-tri/<mục>/<bộ lọc>`: tạo bằng `adminHref()`

`ChatAssistant` luôn được giữ trong trang (chỉ ẩn đi) để không mất hội thoại khi đổi mục; màn hình khác đưa câu hỏi hoặc phiếu sang qua `ChatHandle` (`ask`, `showSlip`). `AdminPanel`, `KioskMode` và `FormsPage` tải riêng bằng `lazy()`; trang Điền đơn và Quản trị bọc trong `LoadBoundary` để lúc mạng rớt hoặc vừa có bản cập nhật thì hiện lời báo, không trắng cả trang. Trang cao đúng `100dvh`, từng màn hình tự cuộn bên trong.

**`src/lib/procedures.ts` dùng chung cho server và client** nên chỉ chứa hàm thuần, không đụng tới API của trình duyệt hay Node: `rankProcedures()` tìm thủ tục, `buildSlip()` dựng Phiếu hướng dẫn, `parseSubmission()`/`buildSubmissionText()` đọc và ghi cột `cach_thuc_nop`. Cột này gộp giấy tờ, nơi nộp, lưu ý và link mẫu đơn. Trang Quản trị lưu theo mẫu có nhãn (dòng `Giấy tờ cần chuẩn bị:` rồi mỗi dòng `- ...`, tiếp theo là `Nơi nộp:`, `Lưu ý:`, `Biểu mẫu:`); dữ liệu cũ viết liền thành câu thì `splitFreeText()` tách theo dấu câu. Sửa phần tách này phải thử lại trên toàn bộ thủ tục thật, không chỉ vài dòng mẫu.

**Luồng chat chữ, RAG chạy ở server:**
1. `ChatAssistant.tsx` nén ảnh (nếu có, `lib/image.ts`) rồi gửi `POST /api/chat` với `{ messages, image?, session_id, ma_thu_tuc? }`. `ma_thu_tuc` là thủ tục của phiếu đang xem, để hỏi tiếp "lệ phí bao nhiêu?" vẫn đúng thủ tục. Client **không** gửi context; server bỏ qua mọi trường `context`.
2. `parseChatInput()` kiểm tra kiểu và độ dài, giữ 10 lượt lịch sử gần nhất.
3. Server lần lượt: (a) có SĐT (`findPhoneNumber`) hoặc câu xin gọi lại rõ ràng thì gửi Telegram `CONTACT` và trả lời cố định (chỉ chữ "liên hệ" thì không tính); (b) có từ khóa nhạy cảm thì gửi Telegram `SECURITY` và đưa hotline; (c) câu chỉ chào hỏi hoặc cảm ơn thì `smallTalkReply()` trả lời ngay, không gọi Gemini; (d) `findProcedures()` chọn tối đa 8 thủ tục khớp nhất trong `thu_tuc` + `bieu_mau` (cache 2 phút trong bộ nhớ) rồi gọi Gemini với prompt nội bộ. Câu hỏi nói về đúng một thủ tục thì model ghi `MA_THU_TUC: <mã>` ở dòng đầu; `readProcedureMarker()` tách dòng đó và server gửi kèm `slip` (Phiếu hướng dẫn), nên phần chữ chỉ cần 1 đến 3 câu. Nếu model trả `CHUA_CO_DU_LIEU_NOI_BO` hoặc câu từ chối, hoặc không có thủ tục khớp, thì (e) gọi Gemini với `googleSearch` và gắn 1 nguồn (ưu tiên `.gov.vn`/`thuvienphapluat.vn`), đồng thời gửi Telegram `FALLBACK`.
4. Mọi câu trả lời từ Gemini đi qua `cleanAdminUnits()` để thay "quận/huyện" thành "phường/xã".
5. `saveChatLog()` ghi `nhat_ky_chat` (đã che SĐT/CCCD/email) và trả `logId` kèm câu trả lời; `/api/rate-chat` cập nhật đánh giá theo `logId` + `session_id`. `nguon_du_lieu` là tên thủ tục của phiếu, hoặc một nhãn trong `src/lib/nguonTraLoi.ts`; trang Tổng quan thống kê theo đúng các nhãn này. Câu trả lời có sẵn (chào hỏi, gọi lại, nhạy cảm) không kèm `logId` nên giao diện không hỏi đánh giá.
6. Lỗi Gemini: mỗi lần thử timeout 20 giây, thử lại 1 lần với 429/500/503, toàn bộ câu hỏi bị chặn ở 35 giây (`CHAT_DEADLINE_MS`). Hết hạn mức/quá tải/timeout trả 503 kèm câu "quá tải, gọi hotline"; lỗi khác trả 500. Giao diện giữ câu hỏi lại và hiện nút Thử lại. Cảnh báo Telegram `ERROR` được gộp theo loại lỗi, tối đa 1 tin/5 phút (`src/lib/telegram.ts`).

**Luồng thoại trực tiếp (Gemini Live):**
`LiveVoiceCall.tsx` là giao diện, `lib/liveCall.ts` giữ kết nối, âm thanh, phụ đề và tra cứu. Client xin vé `POST /api/voice/session` rồi mở WebSocket `/ws/live-voice?token=...`. Server làm proxy tới Gemini `BidiGenerateContent` bằng API key phía server. Server thay mọi bản tin `setup` từ client bằng `AUTHORITATIVE_LIVE_SETUP` (model, system prompt, tool, phụ đề), giới hạn 5 phút mỗi cuộc gọi, ngắt sau 60 giây không có dữ liệu, 1 cuộc gọi mỗi IP, 10 cuộc gọi toàn hệ thống. Tool `tra_cuu_thu_tuc` được **thực thi ở trình duyệt** bằng `rankProcedures()`; không khớp thì gọi `/api/voice-search` (Gemini + Google Search). Server chủ động kết thúc thì đóng bằng mã 4000 (`PLANNED_END_CODE`) kèm lý do hiện nguyên văn cho người dân. Google đóng kiểu gì cũng chuyển thành 1011: chuyển nguyên mã 1005/1006 thì `ws` ném lỗi và làm sập cả server. Vé, bộ đếm IP và rate limit đều nằm trong bộ nhớ tiến trình.

**Đọc câu hỏi bằng giọng nói** (`useVoiceChat.ts`) đổi lời nói thành chữ rồi gửi như chat thường. Trình duyệt không hỗ trợ thì ẩn nút. Micro mở qua `lib/listener.ts` (Web Speech API, `vi-VN`), phần điền đơn cũng dùng tệp này: mỗi câu là một lượt nghe mới, điện thoại không nghe liên tục vì chữ bị lặp, và trên iPhone không cắt ngang lượt đang nghe (WebKit lỗi 321436: các lượt sau có thể điếc cả phút).

**Điền đơn giúp bà con** (`src/lib/forms/`, `src/pages/forms/`): hỏi từng câu, xem lại, rồi tạo tờ khai PDF ngay trên máy. Có năm mẫu: khai sinh, đăng ký lại khai sinh, kết hôn, xác nhận tình trạng hôn nhân, giấy phép xây dựng nhà ở riêng lẻ. Có hai cách trả lời, đổi qua lại lúc nào cũng được: **nói chuyện là cách chính, luôn đứng trước**; tự bấm và gõ là cách thứ hai.
- `index.ts` nối mẫu với mã thủ tục, dùng chung cho server và client: phiếu của thủ tục đó có nút "Điền đơn giúp tôi", và `describeProcedures()` ghi "Điền đơn trên máy: có" để chatbot mời bấm. `definitions.ts` nặng hơn, chỉ `src/pages/forms/` được import.
- Mỗi mẫu là một danh sách câu hỏi (`khaiSinh.ts`, `ketHon.ts`, `xayDung.ts`; phần hỏi về một người ở `people.ts`). `engine.ts` chọn câu tiếp theo và kiểm tra câu trả lời, `speech.ts` đổi lời nói thành chữ ghi được lên tờ khai.
- **Nói chuyện:** máy đọc câu hỏi, tự mở micro, đọc lại điều ghi được, chờ bà con nói "đúng" rồi tự sang câu sau. Lời thoại là hàm thuần trong `dialogue.ts` (hỏi một câu, hiểu câu đáp, lời sửa, lời nhờ như "đọc lại", "bỏ qua", "câu trước", "chờ chút", "tự gõ") và `dialogueSteps.ts` (quét thẻ, xem lại), nên thử được bằng Node mà không cần micro; `places.ts` ghép địa chỉ. `useTalk.ts` nối lời thoại với loa (`lib/speaker.ts`) và micro, `VoiceBar.tsx` là thanh nói chuyện dưới đáy. Loa im rồi mới mở micro, không thì máy nghe trúng tiếng của mình. Bà con nói kiểu khác mà máy chưa hiểu thì thêm vào `heard` của mục chọn, hoặc vào `COMMANDS`. Sửa phần này thì phải thử cả trên bản đóng gói: `npm run dev` gắn mỗi màn hình hai lần nên che mất lỗi máy tự cắt lời mình khi sang câu.
- **Tự bấm và gõ** (`TypedAnswer.tsx`): không tự mở micro, không tự phát tiếng. Lúc đang nói chuyện cũng dùng ô này cho câu chỉ bấm, hoặc khi bà con muốn gõ riêng một câu.
- `pdf.ts` viết đè lên mẫu gốc trong `src/assets/forms/` theo toạ độ đo tay: thay tệp mẫu thì phải đo lại từng dòng. Đơn xây dựng dựng lại nguyên văn trong `xayDungPdf.ts` vì chỗ chấm trên mẫu quá ngắn. Phông Tinos đã rút gọn, chỉ còn chữ Việt.
- Câu trả lời **không bao giờ rời máy của bà con**: `draft.ts` giữ trong `sessionStorage` (kiosk chỉ giữ trong bộ nhớ), không gửi server, Gemini, Telegram, không ghi log; địa chỉ trang chỉ chứa mã câu hỏi. Mã QR trên thẻ căn cước cũng đọc tại chỗ (`idCard.ts`). Số căn cước, số điện thoại (`card`, `phone`, `typedOnly`) chỉ bấm, không đọc thành tiếng. Họ tên, ngày sinh, địa chỉ chỉ được đọc lại khi giọng đọc nằm sẵn trên máy và không phải kiosk (`canReadBack`).
- Thêm mẫu mới: khai báo `FormDef`, thêm vào `FORM_LIST` và `FORMS`, ghi `heard` cho các mục chọn và các cờ `isPlace`, `isCode`, `isFloors`, `drop` để nghe đúng, đặt tệp mẫu vào `src/assets/forms/`, đo toạ độ cho `SHEETS`, rồi điền thử với tên và địa chỉ thật dài và soi tờ in.

**Kiosk đặt tại Trung tâm** mở trang với `?kiosk=1` (`lib/kiosk.ts`, `KioskMode.tsx`): có màn hình chờ, 90 giây không thao tác thì hỏi lại rồi xóa nội dung của người trước, liên kết ra ngoài hiện thành mã QR, không có nút chụp ảnh và không lưu gì trên máy. Mục Điền đơn chỉ hiện mã QR để làm tiếp trên điện thoại; kiosk có gắn máy in thì mở với `?kiosk=1&in=1` để điền và in tại chỗ. Phần tử mang `data-busy` (đang gọi, đang chờ trả lời, đang xem video) thì không tính là bỏ máy. Máy khác không bao giờ thấy màn hình chờ.

**Trang Quản trị** (`src/pages/admin/`): `AdminLayout.tsx` khai báo các mục. Thủ tục, Biểu mẫu, Video, Câu hỏi, Thông báo đều dựng trên `CrudPage.tsx` (danh sách, tìm, lọc, thêm, sửa, xóa); mỗi trang chỉ khai báo phần riêng. Biểu mẫu và Video dùng chung bảng `bieu_mau` nên xóa ở trang này có thể chỉ xóa các cột của trang đó (`partialDelete`). RLS chặn ghi thì Supabase không báo lỗi mà trả về 0 dòng, nên luôn phải kiểm tra số dòng trả về. Lưu hoặc xóa xong gọi `clearCaches()` để trang người dân tải lại dữ liệu. `explainError.ts` đổi lỗi Supabase thành lời cán bộ hiểu được. Biểu đồ tự vẽ trong `charts.tsx`.

**Dữ liệu (Supabase):** `thu_tuc`, `bieu_mau` (một bảng chứa cả biểu mẫu `ten_bieu_mau/link_tai` lẫn video `tieu_de_video/link_video`, nối với thủ tục qua `ma_thu_tuc`, xóa thủ tục thì xóa theo), `faq` (hiện ở mục Thủ tục, chưa đưa vào prompt), `tin_tuc`, `nhat_ky_chat`, `quan_tri_vien`. Phân quyền nằm trong `supabase/migrations/20261206_phan_quyen_quan_tri.sql` (chạy tay trong SQL Editor): bảng nội dung ai cũng đọc, chỉ quản trị viên ghi; `nhat_ky_chat` chỉ quản trị viên đọc/sửa/xóa, server ghi bằng service role key. Trang admin ghi thẳng vào Supabase từ trình duyệt bằng anon key + phiên Supabase Auth; `AdminPanel.tsx` gọi RPC `la_quan_tri_vien()` và đăng xuất tài khoản không có trong `quan_tri_vien` (đây chỉ là lớp giao diện, RLS mới là lớp bảo vệ thật).

**Telegram** (`src/lib/telegram.ts`) chỉ chạy phía server (đọc `process.env`); đừng import nó vào code client. Nó tự che dữ liệu cá nhân trong câu hỏi và escape HTML.

## Người dùng cuối

- **Người dân và doanh nghiệp** tra cứu thủ tục, phần lớn dùng điện thoại, nhiều người lớn tuổi và ít quen công nghệ. Có thể còn chạy trên màn hình kiosk tại Trung tâm (`?kiosk=1`). Giao diện, câu trả lời và thông báo lỗi đều bằng tiếng Việt, ngắn, dễ đọc trên màn hình nhỏ.
- **Cán bộ Trung tâm** dùng trang Quản trị để cập nhật thủ tục/FAQ/biểu mẫu/tin tức và xem nhật ký chat.
- **Cán bộ trực / kỹ thuật viên** nhận cảnh báo qua nhóm Telegram (yêu cầu gọi lại, nội dung nhạy cảm, thiếu dữ liệu, lỗi hệ thống).

## Dữ liệu cá nhân

Coi những dữ liệu sau là dữ liệu cá nhân (theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân) và không đưa vào log console, Telegram hay prompt nhiều hơn mức cần thiết. Trước khi lưu nhật ký hoặc gửi bên thứ ba, che bằng `maskPersonalData()` (`src/lib/pii.ts`); giao diện chat có dòng nhắc người dân không nhập số CCCD/số tài khoản:
- Nội dung câu hỏi của người dân (`nhat_ky_chat.cau_hoi`): thường chứa họ tên, SĐT, số CCCD, địa chỉ, hoàn cảnh gia đình (khai tử, ly hôn, nhận con...).
- Ảnh người dân tải lên (thường là ảnh CCCD, giấy tờ): gửi thẳng cho Gemini, không lưu ở server.
- Âm thanh giọng nói trong Live Voice (chuyển tiếp tới Google).
- Câu trả lời khi điền đơn (họ tên, số căn cước, nơi cư trú, tình trạng hôn nhân): chỉ nằm trên máy của người dân, đừng thêm bất cứ chỗ nào gửi hay ghi lại. Riêng khi trả lời bằng lời, trình duyệt nhờ dịch vụ nhận diện giọng nói của Google, Apple hoặc Microsoft; trang giới thiệu mẫu đơn đã nói rõ điều này. Đừng chuyển phần nói chuyện này sang Gemini Live: khi đó câu trả lời sẽ đi qua server.
- SĐT bị bắt bởi regex rồi gửi lên Telegram (`CONTACT`).
- Địa chỉ IP (bộ đếm Live Voice, rate limit), `session_id`.
- Email/tài khoản cán bộ quản trị (Supabase Auth).

## Giới hạn chi phí

- **Dùng Gemini API trả phí** (không phải free tier), nên tính tiền theo token và theo lượt Google Search grounding. Mọi thay đổi phải giữ hoặc giảm số lần gọi Gemini cho mỗi câu hỏi. Hiện tại một câu hỏi có thể tốn 2 lần gọi (lần nội bộ bị từ chối rồi lần Google Search), cộng 1 lần thử lại khi gặp 429/5xx; câu chào hỏi, cảm ơn và mục Điền đơn không tốn lần nào. Tránh thêm lần gọi phụ (phân loại ý định, tóm tắt, TTS...) nếu không thật sự cần.
- Giữ prompt và `context` gọn: lịch sử hội thoại và số thủ tục đưa vào context ảnh hưởng trực tiếp đến chi phí. Hủy request bằng `abortSignal` vẫn bị tính phí phần Google đã xử lý.
- Giữ các giới hạn chống lạm dụng hiện có (rate limit 15 request/phút/IP cho chat, 30/phút cho đánh giá, 5 phút/cuộc gọi Live, 10 cuộc gọi đồng thời) trừ khi được yêu cầu nới.
- Supabase vẫn ở mức miễn phí: tránh query tải cả bảng lặp lại không cần thiết.

## Quy ước code hiện có

- **Nội dung trả lời của bot (bắt buộc, nằm trong mọi prompt):** gọi đúng tên "Trung tâm Phục vụ hành chính công phường Tân Thuận", không dùng "UBND phường" (trừ mục Kính gửi trên tờ khai, phải ghi Ủy ban nhân dân phường đúng theo mẫu); không dùng "quận/huyện" (đã bỏ cấp quận/huyện) và giữ `cleanAdminUnits()` làm lớp sửa sau; xưng "tôi", gọi "Quý bà con"/"Anh/Chị"; tối đa 3 ý; link Markdown ngắn `[Tên](URL)`, không dán URL thô. Tên, địa chỉ, giờ làm việc, hotline, Zalo của Trung tâm lấy từ `src/lib/trungTam.ts`, nhưng hotline và Zalo còn ghi cứng ở nhiều câu trong `server.ts`: đổi số thì sửa cả hai nơi. Logo phường Tân Thuận là `public/logo-tan-thuan.png`, `index.html` cũng dùng tệp này làm biểu tượng thẻ trình duyệt.
- Các quy tắc prompt bị lặp ở 4 chỗ trong `server.ts`: 2 prompt trong `/api/chat`, prompt `/api/voice-search` và `AUTHORITATIVE_LIVE_SETUP`. Khi đổi quy tắc phải đổi đồng bộ.
- Mọi lời gọi Gemini nằm ở server; API key không bao giờ đưa xuống client.
- Chú thích, chuỗi giao diện, thông báo lỗi viết bằng tiếng Việt. Giao diện người dân gọi "Bà con"; trang Quản trị viết cho cán bộ nên gọi "người dân". Thông báo lỗi nói rõ phải làm gì tiếp, không chỉ báo hỏng. Tên cột DB là snake_case tiếng Việt không dấu (`ten_thu_tuc`, `ma_thu_tuc`, `cach_thuc_nop`, `tu_khoa_tim_kiem`, `cau_hoi`, `danh_gia`).
- React function component dạng `export const Ten: React.FC = () => ...` (named export; riêng `App` là default). Hook để trong `src/hooks/`, client Supabase dùng chung `src/lib/supabase.ts`. Nút, thẻ, ô danh mục, tiêu đề nhóm và hộp thoại dùng lại `src/components/ui.tsx` (`buttonPrimary`, `card`, `tile`, `sectionTitle`, `Dialog`...); riêng trang Quản trị có thêm `adminUi.tsx`.
- Tailwind v4, thiết kế mobile-first với breakpoint `sm:`/`md:`; màu lấy theo Cổng Dịch vụ công quốc gia (dichvucong.gov.vn), khai báo trong `src/index.css` (`@theme`). Thang `admin-50…950`: `500` là cam đất gốc của Cổng, chữ trắng trên nền này chỉ đạt 3,2:1 nên chỉ dùng cho mảng lớn, viền, gạch chân và chữ trắng to đậm (từ 1,17rem); `700` là nút chính, mục đang chọn và liên kết; `800` là đỏ nâu cho tên Trung tâm, chân trang, màn hình gọi. Màu nhấn `gold` luôn đi với chữ `ink`, `jade` chỉ dùng cho biểu tượng. Còn lại là `ink`, `ink-soft`, `line`, `paper` (nền xám), `alert`, `done`; xám trung tính dùng `gray-*`, không dùng `slate-*`. Đổi màu chữ hoặc nền thì đo lại độ tương phản, tối thiểu 4,5:1. Khung nền sẫm đặt `[--focus-ring:...]` màu sáng để thấy viền chọn bàn phím. Chữ nội dung từ 16px, nút bấm cao từ 44px (`min-h-11`). Nút A/A+ (`useFontScale.ts`) phóng cỡ chữ gốc tới 130%, nên kích thước phải dùng rem và phải thử ở 130% trên màn hình 320px.
- Khung cuộn nào cũng phải có `relative`: chữ `sr-only` bên trong là phần tử `absolute`, thiếu `relative` thì cả trang bị cuộn theo. Lưới trên điện thoại ghi rõ `grid-cols-1`, nếu không ô nhập dài sẽ làm tràn ngang.
- Nhiều người dân dùng điện thoại cũ: code client không dùng lookbehind trong regex hay API trình duyệt quá mới.
- Import có thể kèm đuôi `.tsx` (`allowImportingTsExtensions`); alias `@/` trỏ về thư mục gốc.
- Commit message bằng tiếng Việt, thường có tiền tố `feat:` / `fix:` / `style:`.
