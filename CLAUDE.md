# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dự án

Chatbot "Trợ lý AI Tân Thuận" của **Trung tâm Phục vụ hành chính công phường Tân Thuận** (TP.HCM). Dự án được khởi tạo từ Google AI Studio (xem `README.md`, `metadata.json`). Thư mục `skills/` là thư viện prompt không liên quan đến ứng dụng; đừng sửa nó khi làm việc trên chatbot.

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

Thử server mà không đụng tới Gemini/Supabase/Telegram thật: để trống `TELEGRAM_BOT_TOKEN`, trỏ `VITE_SUPABASE_URL` vào địa chỉ không tồn tại, và đặt `GOOGLE_GEMINI_BASE_URL` (cả SDK `@google/genai` lẫn proxy thoại trực tiếp đọc biến này) vào một máy chủ giả: trả 429 hoặc chậm để thử nhánh hết hạn mức/timeout, nhận WebSocket để thử cuộc trò chuyện mà không tốn tiền.

`check-supabase.ts` (bị gitignore) và `test-gas.js` là script kiểm tra chạy tay, không thuộc ứng dụng.

## Kiến trúc

Một tiến trình Node duy nhất (`server.ts`) vừa phục vụ API vừa phục vụ SPA React (`src/`). Không dùng thư viện router: `App.tsx` chọn màn hình theo `location.hash` qua `useHashRoute.ts`, nhờ vậy nút Quay lại của điện thoại hoạt động và gửi được liên kết tới từng thủ tục:
- `#hoi-tro-ly` (trang chủ và hội thoại), `#lien-he`
- `#thu-tuc`, `#thu-tuc/<mã>`, `#thu-tuc/nhom/<lĩnh vực>`: tạo bằng `procedureHref()`, `fieldHref()`. Danh sách toàn bộ thủ tục và các trang nhóm đang ẩn trong lúc demo, đổi `SHOW_ALL_PROCEDURES` trong `ProceduresPage.tsx` thành `true` để hiện lại
- `#dien-don`, `#dien-don/<mẫu>`, `#dien-don/<mẫu>/<mã câu hỏi>` (hoặc `xem-lai`, `xong`): tạo bằng `formHref()`. Trò chuyện để điền đơn là `#dien-don/tro-chuyen` (chưa chọn mẫu) hoặc `#dien-don/<mẫu>/tro-chuyen` (`talkHref()`)
- `#quan-tri/<mục>/<bộ lọc>`: tạo bằng `adminHref()`

`ChatAssistant` luôn được giữ trong trang (chỉ ẩn đi) để không mất hội thoại khi đổi mục; màn hình khác đưa câu hỏi hoặc phiếu sang qua `ChatHandle` (`ask`, `showSlip`). `AdminPanel`, `KioskMode` và `FormsPage` tải riêng bằng `lazy()`; trang Điền đơn và Quản trị bọc trong `LoadBoundary` để lúc mạng rớt hoặc vừa có bản cập nhật thì hiện lời báo, không trắng cả trang. Trang cao đúng `100dvh`, từng màn hình tự cuộn bên trong.

Sáu ô "Việc thường làm" ở trang chủ (`HomeTopics.tsx`) mở thẳng phiếu theo mã thủ tục, không tốn lượt gọi AI: tên ô phải đúng với thủ tục mà ô mở ra. Mục "Thủ tục thường gặp" lấy sáu thủ tục có `do_uu_tien` cao nhất; cột này còn cộng vào điểm của `rankProcedures()`, nên đổi thì thử lại các câu hay hỏi xem thủ tục đứng đầu có đúng không. Khung "Đến trực tiếp" chỉ hiện trên màn hình rộng vì điện thoại đã có mục Liên hệ.

**`src/lib/procedures.ts` dùng chung cho server và client** nên chỉ chứa hàm thuần, không đụng tới API của trình duyệt hay Node: `rankProcedures()` tìm thủ tục, `buildSlip()` dựng Phiếu hướng dẫn, `parseSubmission()`/`buildSubmissionText()` đọc và ghi cột `cach_thuc_nop`. Cột này gộp giấy tờ, nơi nộp, lưu ý và link mẫu đơn. Trang Quản trị lưu theo mẫu có nhãn (dòng `Giấy tờ cần chuẩn bị:` rồi mỗi dòng `- ...`, tiếp theo là `Nơi nộp:`, `Lưu ý:`, `Biểu mẫu:`); dữ liệu cũ viết liền thành câu thì `splitFreeText()` tách theo dấu câu. Sửa phần tách này phải thử lại trên toàn bộ thủ tục thật, không chỉ vài dòng mẫu.

**Luồng chat chữ, RAG chạy ở server:**
1. `ChatAssistant.tsx` nén ảnh (nếu có, `lib/image.ts`) rồi gửi `POST /api/chat` với `{ messages, image?, session_id, ma_thu_tuc? }`. `ma_thu_tuc` là thủ tục của phiếu đang xem, để hỏi tiếp "lệ phí bao nhiêu?" vẫn đúng thủ tục. Client **không** gửi context; server bỏ qua mọi trường `context`.
2. `parseChatInput()` kiểm tra kiểu và độ dài, giữ 10 lượt lịch sử gần nhất.
3. Server lần lượt: (a) có SĐT (`findPhoneNumber`) hoặc câu xin gọi lại rõ ràng thì gửi Telegram `CONTACT` và trả lời cố định (chỉ chữ "liên hệ" thì không tính); (b) có từ khóa nhạy cảm thì gửi Telegram `SECURITY` và đưa hotline; (c) câu chỉ chào hỏi hoặc cảm ơn thì `smallTalkReply()` trả lời ngay, không gọi Gemini; (d) `findProcedures()` chọn tối đa 8 thủ tục khớp nhất trong `thu_tuc` + `bieu_mau` (cache 2 phút trong bộ nhớ) rồi gọi Gemini với prompt nội bộ. Câu hỏi nói về đúng một thủ tục thì model ghi `MA_THU_TUC: <mã>` ở dòng đầu; `readProcedureMarker()` tách dòng đó và server gửi kèm `slip` (Phiếu hướng dẫn), nên phần chữ chỉ cần 1 đến 3 câu. Nếu model trả `CHUA_CO_DU_LIEU_NOI_BO` hoặc câu từ chối, hoặc không có thủ tục khớp, thì (e) gọi Gemini với `googleSearch` và gắn 1 nguồn (ưu tiên `.gov.vn`/`thuvienphapluat.vn`), đồng thời gửi Telegram `FALLBACK`.
4. Mọi câu trả lời từ Gemini đi qua `cleanAdminUnits()` để thay "quận/huyện" thành "phường/xã".
5. `saveChatLog()` ghi `nhat_ky_chat` (đã che SĐT/CCCD/email) và trả `logId` kèm câu trả lời; `/api/rate-chat` cập nhật đánh giá theo `logId` + `session_id`. `nguon_du_lieu` là tên thủ tục của phiếu, hoặc một nhãn trong `src/lib/nguonTraLoi.ts`; trang Tổng quan thống kê theo đúng các nhãn này. Câu trả lời có sẵn (chào hỏi, gọi lại, nhạy cảm) không kèm `logId` nên giao diện không hỏi đánh giá.
6. Lỗi Gemini: mỗi lần thử timeout 20 giây, thử lại 1 lần với 429/500/503, toàn bộ câu hỏi bị chặn ở 35 giây (`CHAT_DEADLINE_MS`). Hết hạn mức/quá tải/timeout trả 503 kèm câu "quá tải, gọi hotline"; lỗi khác trả 500. Giao diện giữ câu hỏi lại và hiện nút Thử lại. Cảnh báo Telegram `ERROR` được gộp theo loại lỗi, tối đa 1 tin/5 phút (`src/lib/telegram.ts`).

**Luồng thoại trực tiếp (Gemini Live)** dùng cho hai việc: gọi hỏi đáp (`LiveVoiceCall.tsx`, `lib/liveCall.ts`) và trò chuyện để điền đơn (xem mục Điền đơn bên dưới).
- Cả hai dựng trên `lib/liveSession.ts`: kết nối, micro, loa, phụ đề, tới lượt ai nói, nhắc khi bà con im lặng. Client xin vé `POST /api/voice/session` với `muc_dich` (`hoi-dap` hoặc `dien-don`) rồi mở WebSocket `/ws/live-voice?token=...`. iPhone chặn tiếng nếu tạo `AudioContext` sau khi đã chuyển trang, nên phải gọi `prepareAudio()` ngay trong cú bấm.
- Server làm proxy tới Gemini `BidiGenerateContent` bằng API key phía server, không ghi lại nội dung. Mọi bản tin `setup` từ client bị thay bằng mục tương ứng trong `AUTHORITATIVE_LIVE_SETUPS` (model, prompt, công cụ, phụ đề). Giới hạn: 5 phút mỗi cuộc, ngắt sau 60 giây không có dữ liệu, 6 vé mỗi phút, 1 cuộc mỗi IP (mọi máy chung một mạng Wi-Fi là chung một IP), 10 cuộc toàn hệ thống. Micro tắt thì client vẫn gửi khung tiếng im lặng, không thì server và Google tưởng đã bỏ máy.
- Công cụ được **thực thi ở trình duyệt**. `tra_cuu_thu_tuc` dùng `rankProcedures()`, không khớp thì gọi `/api/voice-search` (Gemini + Google Search), xem `lib/voiceLookup.ts`.
- **Xưng hô** (`lib/xungHo.ts`): trình duyệt đọc phụ đề lời người dân, chốt một cách gọi rồi dặn trợ lý trong kết quả của từng công cụ (`viec_can_lam` khi điền đơn, `cach_goi` khi hỏi đáp). Chỉ dặn trong prompt thì trợ lý lúc đúng lúc sai: nghe "Cô ơi, cho tôi hỏi" là gọi luôn họ bằng cô, vài câu sau lại thành chú. Tự xưng "tôi", "em", "con" thì gọi "anh chị". Không đoán tuổi, không đoán nam nữ qua giọng nói hay họ tên. Câu hỏi của tờ khai viết bằng `CACH_GOI`, `Address.fill()` thay thành đúng cách gọi trước khi đưa cho trợ lý.
- Server chủ động kết thúc thì đóng bằng mã 4000 (`PLANNED_END_CODE`) kèm lý do hiện nguyên văn cho người dân. Google đóng kiểu gì cũng chuyển thành 1011: chuyển nguyên mã 1005/1006 thì `ws` ném lỗi và làm sập cả server. Vé, bộ đếm IP và rate limit đều nằm trong bộ nhớ tiến trình.

**Đọc câu hỏi bằng giọng nói** (`useVoiceChat.ts`) đổi lời nói thành chữ rồi gửi như chat thường. Trình duyệt không hỗ trợ thì ẩn nút. Micro mở qua `lib/listener.ts` (Web Speech API, `vi-VN`), nút "Bấm để nói" khi tự gõ đơn cũng dùng tệp này: mỗi câu là một lượt nghe mới, điện thoại không nghe liên tục vì chữ bị lặp, và trên iPhone không cắt ngang lượt đang nghe (WebKit lỗi 321436: các lượt sau có thể điếc cả phút).

**Điền đơn cùng Trợ lý AI** (`src/lib/forms/`, `src/pages/forms/`): hỏi từng câu, xem lại, rồi tạo tờ khai PDF ngay trên máy. Có năm mẫu: khai sinh, đăng ký lại khai sinh, kết hôn, xác nhận tình trạng hôn nhân, giấy phép xây dựng nhà ở riêng lẻ. Có hai cách trả lời, chung một bộ câu hỏi và câu trả lời nên đổi qua lại lúc nào cũng được: **trò chuyện trực tiếp với trợ lý là cách chính, luôn đứng trước**; tự bấm và gõ là cách thứ hai.
- `index.ts` nối mẫu với mã thủ tục, dùng chung cho server và client: phiếu của thủ tục đó có nút "Điền đơn giúp tôi", và `describeProcedures()` ghi "Điền đơn trên máy: có" để chatbot mời bấm. `definitions.ts` nặng hơn, chỉ `src/pages/forms/` được import.
- Mỗi mẫu là một danh sách câu hỏi (`khaiSinh.ts`, `ketHon.ts`, `xayDung.ts`; phần hỏi về một người ở `people.ts`). Chú thích trên mẫu hộ tịch cho để trống giới tính, dân tộc, quốc tịch, nơi cư trú khi đã có số căn cước, nhưng chủ dự án yêu cầu vẫn hỏi đủ; bà con bỏ qua được. Ở chung nhà thì `sharedResidence()` chép lại địa chỉ vừa ghi (trợ lý ghi `CUNG_DIA_CHI`, tự gõ thì có nút). `engine.ts` chọn câu tiếp theo (khi trò chuyện là `talkingPoint()`: chụp thẻ đi kèm câu hỏi họ tên, không phải một câu riêng) và kiểm tra câu trả lời; `speech.ts`, `places.ts` đổi lời nói thành chữ ghi được lên tờ khai.
- **Trò chuyện:** trợ lý chào, hỏi và xác nhận thủ tục, hỏi từng câu, mời xem lại rồi tạo tờ khai. Gemini Live (`FORM_PROMPT`, `FORM_TOOLS` trong `server.ts`) chỉ lo nghe và nói. Hỏi câu nào, ghi sao cho đúng thì `interview.ts` quyết định trên trình duyệt: mỗi lần trợ lý gọi công cụ (`chon_to_khai`, `ghi_cau_tra_loi`, `xem_to_khai`, `hoan_thanh`) thì nhận lại `viec_can_lam` và `cau_ke_tiep`. Tệp này không đụng tới micro hay mạng nên thử được bằng Node. `useInterview.ts` nối nó với `LiveSession`; `TalkPage.tsx` là màn hình, `FormSheet.tsx` là tờ khai hiện dần.
- Trợ lý hay sai ở những chỗ sau, sửa thì đừng bỏ phần chặn: đoán bừa mã mục (`ma_cac_muc`), tự ghép họ tên làm rơi chữ lót (`mayBeCut`), bịa tên người mà nó không được biết (`doc_lai`), hỏi mãi một câu (`MAX_FAILURES`), nghe xong quên ghi (`onStuck`). Ngưỡng `contextWindowCompression` thấp quá thì nó quên luôn mình đang điền mẫu nào.
- Micro tắt khi bà con đang bấm số, đang gõ hoặc đang chụp thẻ. Sửa phần này thì thử trên bản đóng gói, nối vào máy chủ Live giả: `npm run dev` gắn mỗi màn hình hai lần nên che mất lỗi về thời điểm.
- **Tự bấm và gõ** (`QuestionStep.tsx`, `TypedAnswer.tsx`): không tự mở micro, không tự phát tiếng, không gọi server. Lúc trò chuyện cũng dùng ô này cho câu chỉ bấm, hoặc khi bà con muốn gõ riêng một câu.
- `pdf.ts` viết đè lên mẫu gốc trong `src/assets/forms/` theo toạ độ đo tay: thay tệp mẫu thì phải đo lại từng dòng. Đơn xây dựng dựng lại nguyên văn trong `xayDungPdf.ts` vì chỗ chấm trên mẫu quá ngắn. Phông Tinos đã rút gọn, chỉ còn chữ Việt.
- Tờ khai chỉ nằm trên máy của bà con: `draft.ts` giữ trong `sessionStorage` (kiosk chỉ giữ trong bộ nhớ), không ghi log, không gửi Telegram; địa chỉ trang chỉ chứa mã câu hỏi. Chỉ khi trò chuyện thì tiếng nói và điều bà con kể mới đi qua server tới Google. **Số căn cước, số điện thoại (`card`, `phone`, `typedOnly`), nội dung quét thẻ và mục tự gõ không bao giờ gửi cho trợ lý**: mọi chữ gửi cho trợ lý đều viết trong `interview.ts`, các mục đó chỉ báo là "đã ghi". Ở kiosk, trợ lý không đọc thành tiếng họ tên, ngày sinh, địa chỉ (`canReadBack`).
- Mã QR trên thẻ căn cước đọc ngay trên máy (`idCard.ts`). Chờ ảnh bằng `onload`, đừng dùng `image.decode()`: trang vừa từ máy ảnh quay lại thì hàm đó có thể không bao giờ xong.
- Thêm mẫu mới: khai báo `FormDef`, thêm vào `FORM_LIST` và `FORMS`, ghi `heard` cho các mục chọn và các cờ `isPlace`, `isAddress`, `isCode`, `isFloors`, `drop` để ghi đúng lời nói, `say` khi câu cho trợ lý hỏi phải khác câu trên màn hình, đặt tệp mẫu vào `src/assets/forms/`, đo toạ độ cho `SHEETS`, rồi điền thử với tên và địa chỉ thật dài và soi tờ in.

**Kiosk đặt tại Trung tâm** mở trang với `?kiosk=1` (`lib/kiosk.ts`, `KioskMode.tsx`): có màn hình chờ, 90 giây không thao tác thì hỏi lại rồi xóa nội dung của người trước, liên kết ra ngoài hiện thành mã QR, không có nút chụp ảnh và không lưu gì trên máy. Mục Điền đơn chỉ hiện mã QR để làm tiếp trên điện thoại; kiosk có gắn máy in thì mở với `?kiosk=1&in=1` để trò chuyện, điền và in tại chỗ (`canFillHere`). Phần tử mang `data-busy` (đang gọi, đang chờ trả lời, đang xem video) thì không tính là bỏ máy. Máy khác không bao giờ thấy màn hình chờ.

**Trang Quản trị** (`src/pages/admin/`): `AdminLayout.tsx` khai báo các mục. Thủ tục, Biểu mẫu, Video, Câu hỏi, Thông báo đều dựng trên `CrudPage.tsx` (danh sách, tìm, lọc, thêm, sửa, xóa); mỗi trang chỉ khai báo phần riêng. Có ba vai trò (`role.ts`): `quan_tri` làm mọi việc, `noi_dung` thêm và sửa nhưng không xóa, `lanh_dao` chỉ xem; nhật ký hỏi đáp và mục Tài khoản chỉ dành cho `quan_tri`. Giao diện chỉ ẩn nút theo `useRole()`, thêm quyền mới thì phải sửa cả RLS. Trang Tổng quan lấy số đếm từ RPC `thong_ke_nhat_ky` để hai vai trò kia không cần đọc nhật ký; đừng trả nguyên văn câu hỏi qua hàm này. Biểu mẫu và Video dùng chung bảng `bieu_mau` nên xóa ở trang này có thể chỉ xóa các cột của trang đó (`partialDelete`). RLS chặn ghi thì Supabase không báo lỗi mà trả về 0 dòng, nên luôn phải kiểm tra số dòng trả về. Lưu hoặc xóa xong gọi `clearCaches()` để trang người dân tải lại dữ liệu. `explainError.ts` đổi lỗi Supabase thành lời cán bộ hiểu được. Biểu đồ tự vẽ trong `charts.tsx`.

**Dữ liệu (Supabase):** `thu_tuc`, `bieu_mau` (một bảng chứa cả biểu mẫu `ten_bieu_mau/link_tai` lẫn video `tieu_de_video/link_video`, nối với thủ tục qua `ma_thu_tuc`, xóa thủ tục thì xóa theo), `faq` (hiện ở mục Thủ tục, chưa đưa vào prompt), `tin_tuc`, `nhat_ky_chat`, `quan_tri_vien`. Phân quyền nằm trong `supabase/migrations/` (chạy tay theo thứ tự ngày: `20261206_phan_quyen_quan_tri.sql` rồi `20261227_ba_vai_tro.sql`): bảng nội dung ai cũng đọc, `quan_tri` và `noi_dung` thêm và sửa, chỉ `quan_tri` xóa; `nhat_ky_chat` chỉ `quan_tri` đọc/sửa/xóa, server ghi bằng service role key. Bảng `quan_tri_vien` không ai ghi thẳng được: đổi vai trò qua RPC `dat_vai_tro()`, hàm này không cho tự đổi vai trò của mình nên luôn còn ít nhất một quản trị viên. Trang admin ghi thẳng vào Supabase từ trình duyệt bằng anon key + phiên Supabase Auth; `AdminPanel.tsx` gọi RPC `vai_tro_quan_tri()` và đăng xuất tài khoản không có trong `quan_tri_vien` (đây chỉ là lớp giao diện, RLS mới là lớp bảo vệ thật).

**Telegram** (`src/lib/telegram.ts`) chỉ chạy phía server (đọc `process.env`); đừng import nó vào code client. Nó tự che dữ liệu cá nhân trong câu hỏi và escape HTML.

## Người dùng cuối

- **Người dân và doanh nghiệp** tra cứu thủ tục, phần lớn dùng điện thoại, nhiều người lớn tuổi và ít quen công nghệ. Có thể còn chạy trên màn hình kiosk tại Trung tâm (`?kiosk=1`). Giao diện, câu trả lời và thông báo lỗi đều bằng tiếng Việt, ngắn, dễ đọc trên màn hình nhỏ.
- **Cán bộ Trung tâm** dùng trang Quản trị: quản trị viên, cán bộ nội dung (cập nhật thủ tục/FAQ/biểu mẫu/tin tức) và lãnh đạo (xem số liệu).
- **Cán bộ trực / kỹ thuật viên** nhận cảnh báo qua nhóm Telegram (yêu cầu gọi lại, nội dung nhạy cảm, thiếu dữ liệu, lỗi hệ thống).

## Dữ liệu cá nhân

Coi những dữ liệu sau là dữ liệu cá nhân (theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân) và không đưa vào log console, Telegram hay prompt nhiều hơn mức cần thiết. Trước khi lưu nhật ký hoặc gửi bên thứ ba, che bằng `maskPersonalData()` (`src/lib/pii.ts`); giao diện chat có dòng nhắc người dân không nhập số CCCD/số tài khoản:
- Nội dung câu hỏi của người dân (`nhat_ky_chat.cau_hoi`): thường chứa họ tên, SĐT, số CCCD, địa chỉ, hoàn cảnh gia đình (khai tử, ly hôn, nhận con...).
- Ảnh người dân tải lên (thường là ảnh CCCD, giấy tờ): gửi thẳng cho Gemini, không lưu ở server.
- Âm thanh giọng nói trong cuộc gọi hỏi đáp và lúc trò chuyện điền đơn (chuyển tiếp tới Google, không lưu ở server).
- Câu trả lời khi điền đơn (họ tên, số căn cước, nơi cư trú, tình trạng hôn nhân): đừng thêm bất cứ chỗ nào gửi hay ghi lại ngoài cuộc trò chuyện với Gemini Live mà chủ dự án đã chọn. Trong cuộc trò chuyện đó, số căn cước, số điện thoại và ảnh thẻ vẫn ở lại máy. Trang giới thiệu mẫu đơn (`FormIntro.tsx`) nói rõ thông tin đi đâu: đổi luồng dữ liệu thì phải sửa cả lời đó.
- SĐT bị bắt bởi regex rồi gửi lên Telegram (`CONTACT`).
- Địa chỉ IP (bộ đếm Live Voice, rate limit), `session_id`.
- Email/tài khoản cán bộ quản trị (Supabase Auth).

## Giới hạn chi phí

- **Dùng Gemini API trả phí** (không phải free tier), nên tính tiền theo token và theo lượt Google Search grounding. Mọi thay đổi phải giữ hoặc giảm số lần gọi Gemini cho mỗi câu hỏi. Hiện tại một câu hỏi có thể tốn 2 lần gọi (lần nội bộ bị từ chối rồi lần Google Search), cộng 1 lần thử lại khi gặp 429/5xx; câu chào hỏi, cảm ơn và cách tự bấm gõ đơn không tốn lần nào. Tránh thêm lần gọi phụ (phân loại ý định, tóm tắt, TTS...) nếu không thật sự cần.
- Giữ prompt và `context` gọn: lịch sử hội thoại và số thủ tục đưa vào context ảnh hưởng trực tiếp đến chi phí. Hủy request bằng `abortSignal` vẫn bị tính phí phần Google đã xử lý.
- **Trò chuyện điền đơn** tính tiền theo thời lượng và số lượt. Đo tháng 12/2026 với người trả lời giả: 0,2 USD một tờ xác nhận tình trạng hôn nhân hoặc kết hôn, 0,25 USD một đơn xây dựng; khai sinh dài nhất, thường phải qua hai cuộc, ước 0,4 đến 0,5 USD. Người thật nói lâu hơn nên có thể tốn hơn. Mỗi lượt Google tính lại cả đoạn hội thoại, nên kết quả công cụ trong `interview.ts` phải gọn và giữ `contextWindowCompression`.
- Giữ các giới hạn chống lạm dụng hiện có (rate limit 15 request/phút/IP cho chat, 30/phút cho đánh giá, 5 phút/cuộc gọi Live, 10 cuộc gọi đồng thời) trừ khi được yêu cầu nới.
- Supabase vẫn ở mức miễn phí: tránh query tải cả bảng lặp lại không cần thiết.

## Quy ước code hiện có

- **Nội dung trả lời của bot (bắt buộc, nằm trong mọi prompt):** gọi đúng tên "Trung tâm Phục vụ hành chính công phường Tân Thuận", không dùng "UBND phường" (trừ mục Kính gửi trên tờ khai, phải ghi Ủy ban nhân dân phường đúng theo mẫu); không dùng "quận/huyện" (đã bỏ cấp quận/huyện) và giữ `cleanAdminUnits()` làm lớp sửa sau; tên trợ lý là "Trợ lý AI Tân Thuận"; xưng "tôi", gọi người dân theo cách họ tự xưng, chưa rõ thì gọi "Cô/Chú/Anh/Chị" hoặc viết câu không cần lời gọi, không gọi "bà con", "bạn", "quý khách"; tối đa 3 ý; link Markdown ngắn `[Tên](URL)`, không dán URL thô. Tên trợ lý (`TRUNG_TAM.troLy`), lời gọi chung (`CACH_GOI`), tên, địa chỉ, giờ làm việc, hotline, Zalo của Trung tâm lấy từ `src/lib/trungTam.ts`, nhưng hotline và Zalo còn ghi cứng ở nhiều câu trong `server.ts`: đổi số thì sửa cả hai nơi. Logo phường Tân Thuận là `public/logo-tan-thuan.png`, `index.html` cũng dùng tệp này làm biểu tượng thẻ trình duyệt.
- Các quy tắc prompt bị lặp ở 4 chỗ trong `server.ts`: 2 prompt trong `/api/chat`, prompt `/api/voice-search` và phần thoại trực tiếp (`LIVE_GUARDRAILS` dùng chung cho `QA_PROMPT` và `FORM_PROMPT`). Khi đổi quy tắc phải đổi đồng bộ. Riêng cách xưng hô nằm ở `CHAT_ADDRESS` (hai prompt chat) và `LIVE_ADDRESS` (hai prompt thoại, phải khớp với `lib/xungHo.ts`); `/api/voice-search` không dùng lời gọi vì trợ lý thoại sẽ nói lại bằng lời của nó.
- Mọi lời gọi Gemini nằm ở server; API key không bao giờ đưa xuống client.
- Chú thích, chuỗi giao diện, thông báo lỗi viết bằng tiếng Việt. Giao diện người dân gọi "Cô/Chú/Anh/Chị" (`CACH_GOI`) ở câu chào và câu hỏi, các câu khác viết gọn không cần lời gọi ("Vui lòng thử lại"), không dùng "bà con"; trang Quản trị viết cho cán bộ nên gọi "người dân". Thông báo lỗi nói rõ phải làm gì tiếp, không chỉ báo hỏng. Tên cột DB là snake_case tiếng Việt không dấu (`ten_thu_tuc`, `ma_thu_tuc`, `cach_thuc_nop`, `tu_khoa_tim_kiem`, `cau_hoi`, `danh_gia`).
- React function component dạng `export const Ten: React.FC = () => ...` (named export; riêng `App` là default). Hook để trong `src/hooks/`, client Supabase dùng chung `src/lib/supabase.ts`. Nút, thẻ, ô danh mục, tiêu đề nhóm và hộp thoại dùng lại `src/components/ui.tsx` (`buttonPrimary`, `card`, `tile`, `sectionTitle`, `Dialog`...); riêng trang Quản trị có thêm `adminUi.tsx`.
- Tailwind v4, thiết kế mobile-first với breakpoint `sm:`/`md:`; màu lấy theo Cổng Dịch vụ công quốc gia (dichvucong.gov.vn), khai báo trong `src/index.css` (`@theme`). Thang `admin-50…950`: `500` là cam đất gốc của Cổng, chữ trắng trên nền này chỉ đạt 3,2:1 nên chỉ dùng cho mảng lớn, viền, gạch chân và chữ trắng to đậm (từ 1,17rem); `700` là nút chính, mục đang chọn và liên kết; `800` là đỏ nâu cho tên Trung tâm, chân trang, màn hình gọi. Màu nhấn `gold` luôn đi với chữ `ink`, `jade` chỉ dùng cho biểu tượng. Còn lại là `ink`, `ink-soft`, `line`, `paper` (nền xám), `alert`, `done`; xám trung tính dùng `gray-*`, không dùng `slate-*`. Đổi màu chữ hoặc nền thì đo lại độ tương phản, tối thiểu 4,5:1. Khung nền sẫm đặt `[--focus-ring:...]` màu sáng để thấy viền chọn bàn phím. Chữ nội dung từ 16px, nút bấm cao từ 44px (`min-h-11`). Nút A+ ở đầu trang (`useFontScale.ts`, chỉ một nút, đang to nhất thì thành A− để về cỡ thường) phóng cỡ chữ gốc tới 130%, nên kích thước phải dùng rem và phải thử ở 130% trên màn hình 320px.
- Khung cuộn nào cũng phải có `relative`: chữ `sr-only` bên trong là phần tử `absolute`, thiếu `relative` thì cả trang bị cuộn theo. Lưới trên điện thoại ghi rõ `grid-cols-1`, nếu không ô nhập dài sẽ làm tràn ngang.
- Nhiều người dân dùng điện thoại cũ: code client không dùng lookbehind trong regex hay API trình duyệt quá mới.
- Import có thể kèm đuôi `.tsx` (`allowImportingTsExtensions`); alias `@/` trỏ về thư mục gốc.
- Commit message bằng tiếng Việt, thường có tiền tố `feat:` / `fix:` / `style:`.
