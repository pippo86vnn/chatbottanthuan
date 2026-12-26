-- =========================================================================
-- PHÂN QUYỀN QUẢN TRỊ VÀ RLS CHO CHATBOT DVC PHƯỜNG TÂN THUẬN
-- Chạy một lần trong Supabase Dashboard > SQL Editor.
--
-- VIỆC CẦN LÀM KÈM THEO (không làm được bằng SQL):
--   1. Authentication > Sign In / Providers: TẮT "Allow new users to sign up".
--   2. Đặt biến môi trường SUPABASE_SERVICE_ROLE_KEY cho server (server.ts).
--      Sau khi chạy file này, khách vãng lai (anon) không còn ghi được nhat_ky_chat;
--      chỉ server dùng service role key mới ghi nhật ký được.
--   3. Thêm tài khoản cán bộ vào bảng quan_tri_vien (mục 5 bên dưới).
--      Chưa thêm thì không ai vào được trang Quản trị.
-- =========================================================================

-- 1. Bảng danh sách quản trị viên --------------------------------------
create table if not exists public.quan_tri_vien (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ghi_chu text,
  created_at timestamptz not null default now()
);

alter table public.quan_tri_vien enable row level security;

-- Mỗi người chỉ đọc được dòng của chính mình. Không có chính sách insert/update/delete:
-- chỉ thêm hoặc xóa quản trị viên được qua SQL Editor (không ai tự cấp quyền cho mình).
drop policy if exists "qtv_doc_chinh_minh" on public.quan_tri_vien;
create policy "qtv_doc_chinh_minh" on public.quan_tri_vien
  for select to authenticated
  using (user_id = auth.uid());

-- 2. Hàm kiểm tra quyền (trang Quản trị gọi qua supabase.rpc) --------------
create or replace function public.la_quan_tri_vien()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.quan_tri_vien where user_id = auth.uid());
$$;

revoke all on function public.la_quan_tri_vien() from public;
grant execute on function public.la_quan_tri_vien() to anon, authenticated;

-- 3. XEM CÁC CHÍNH SÁCH ĐANG CÓ TRƯỚC KHI ÁP DỤNG -------------------------
-- Chính sách RLS cộng dồn theo kiểu HOẶC: nếu còn chính sách cũ cho phép mọi người
-- (hoặc mọi tài khoản đăng nhập) ghi dữ liệu thì các chính sách mới bên dưới không có tác dụng.
-- Chạy câu này, rồi xóa các chính sách cũ quá rộng bằng: drop policy "<tên>" on public.<bảng>;
--
--   select tablename, policyname, cmd, roles, qual, with_check
--   from pg_policies
--   where schemaname = 'public'
--     and tablename in ('thu_tuc', 'bieu_mau', 'faq', 'tin_tuc', 'nhat_ky_chat');

-- 4. Chính sách cho các bảng ---------------------------------------------
-- 4a. Dữ liệu công khai: ai cũng đọc được, chỉ quản trị viên thêm/sửa/xóa.
do $$
declare
  t text;
begin
  foreach t in array array['thu_tuc', 'bieu_mau', 'faq', 'tin_tuc'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', 'cong_khai_doc', t);
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true)',
      'cong_khai_doc', t
    );

    execute format('drop policy if exists %I on public.%I', 'qtv_ghi', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.la_quan_tri_vien()) with check (public.la_quan_tri_vien())',
      'qtv_ghi', t
    );
  end loop;
end $$;

-- 4b. Nhật ký chat chứa câu hỏi của người dân: chỉ quản trị viên xem/sửa/xóa.
--     Server ghi bằng service role key (bỏ qua RLS), nên không mở quyền ghi cho anon.
alter table public.nhat_ky_chat enable row level security;

drop policy if exists "qtv_quan_ly_nhat_ky" on public.nhat_ky_chat;
create policy "qtv_quan_ly_nhat_ky" on public.nhat_ky_chat
  for all to authenticated
  using (public.la_quan_tri_vien())
  with check (public.la_quan_tri_vien());

-- 5. Thêm cán bộ quản trị (sửa email rồi chạy, lặp lại cho từng người) ------
-- insert into public.quan_tri_vien (user_id, ghi_chu)
-- select id, 'Cán bộ quản trị chatbot' from auth.users where email = 'email-can-bo@example.com'
-- on conflict (user_id) do nothing;

-- 6. (Tùy chọn) Tự xóa nhật ký chat cũ để không lưu dữ liệu cá nhân vô thời hạn ---
-- Cần bật extension pg_cron (Database > Extensions). Chọn thời hạn lưu phù hợp quy định của đơn vị.
-- select cron.schedule(
--   'xoa-nhat-ky-chat-cu',
--   '0 3 * * *',
--   $$delete from public.nhat_ky_chat where created_at < now() - interval '180 days'$$
-- );
