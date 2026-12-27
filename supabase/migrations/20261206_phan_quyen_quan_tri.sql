-- =========================================================================
-- PHÂN QUYỀN QUẢN TRỊ VÀ RLS CHO CHATBOT DVC PHƯỜNG TÂN THUẬN
-- Chạy một lần trong Supabase Dashboard > SQL Editor.
--
-- LÀM THEO THỨ TỰ NÀY (bước 1, 2, 3 không làm được bằng SQL):
--   1. Đặt biến môi trường SUPABASE_SERVICE_ROLE_KEY cho server rồi đưa bản code mới lên.
--      Sau khi chạy file này, khách vãng lai (anon) không còn ghi được nhat_ky_chat;
--      chỉ server dùng service role key mới ghi nhật ký được.
--   2. Authentication > Sign In / Providers: TẮT "Allow new users to sign up".
--   3. Authentication > Users: tạo tài khoản cho cán bộ quản trị (nếu chưa có).
--   4. Chạy toàn bộ file này, rồi so bảng kết quả hiện ra với mục 7 ở cuối file.
--   5. Thêm cán bộ vào bảng quan_tri_vien (mục 5 bên dưới).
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

-- 3. Bỏ mọi chính sách cũ trên 5 bảng của chatbot -------------------------
-- Chính sách RLS cộng dồn theo kiểu HOẶC: còn một chính sách cũ quá rộng thì các chính sách mới
-- bên dưới không có tác dụng. Mục 4 tạo lại đầy đủ các quyền ứng dụng cần dùng.
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('thu_tuc', 'bieu_mau', 'faq', 'tin_tuc', 'nhat_ky_chat')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    raise notice 'Đã bỏ chính sách cũ "%" trên bảng %', p.policyname, p.tablename;
  end loop;
end $$;

-- 4. Chính sách cho các bảng ---------------------------------------------
-- 4a. Dữ liệu công khai: ai cũng đọc được, chỉ quản trị viên thêm/sửa/xóa.
do $$
declare
  t text;
begin
  foreach t in array array['thu_tuc', 'bieu_mau', 'faq', 'tin_tuc'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true)',
      'cong_khai_doc', t
    );

    -- "(select ...)" để Postgres chỉ kiểm tra quyền một lần cho cả câu lệnh, không lặp lại ở từng dòng
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select public.la_quan_tri_vien())) with check ((select public.la_quan_tri_vien()))',
      'qtv_ghi', t
    );
  end loop;
end $$;

-- 4b. Nhật ký chat chứa câu hỏi của người dân: chỉ quản trị viên xem/sửa/xóa.
--     Server ghi bằng service role key (bỏ qua RLS), nên không mở quyền ghi cho anon.
alter table public.nhat_ky_chat enable row level security;

create policy "qtv_quan_ly_nhat_ky" on public.nhat_ky_chat
  for all to authenticated
  using ((select public.la_quan_tri_vien()))
  with check ((select public.la_quan_tri_vien()));

-- 5. Thêm cán bộ quản trị (sửa email rồi chạy, lặp lại cho từng người) ------
-- Đã chạy 20261227_ba_vai_tro.sql thì dùng câu lệnh ở cuối file đó (phải ghi thêm vai trò).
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

-- 7. KIỂM TRA LẠI ---------------------------------------------------------
-- Kết quả đúng: cả 5 bảng có rls = true; bốn bảng nội dung có đúng 2 chính sách "cong_khai_doc, qtv_ghi";
-- nhat_ky_chat chỉ có "qtv_quan_ly_nhat_ky".
select c.relname as bang, c.relrowsecurity as rls,
       string_agg(p.policyname::text, ', ' order by p.policyname) as chinh_sach
from pg_class c
left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('thu_tuc', 'bieu_mau', 'faq', 'tin_tuc', 'nhat_ky_chat')
group by c.relname, c.relrowsecurity
order by c.relname;
