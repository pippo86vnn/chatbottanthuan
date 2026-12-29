-- =========================================================================
-- BA VAI TRÒ TRONG TRANG QUẢN TRỊ
-- Chạy một lần, sau file 20261206_phan_quyen_quan_tri.sql. Chạy lại không hỏng gì.
--
--   quan_tri  Quản trị viên: làm được mọi việc, xem và xóa nhật ký chat, phân vai trò.
--   noi_dung  Cán bộ nội dung: thêm, sửa thủ tục, biểu mẫu, video, câu hỏi, thông báo. Không xóa.
--   lanh_dao  Lãnh đạo: chỉ xem nội dung và số liệu thống kê.
--
-- Người đang có trong bảng quan_tri_vien thành Quản trị viên.
-- =========================================================================

begin;

-- 1. Vai trò của từng người ----------------------------------------------
alter table public.quan_tri_vien
  add column if not exists vai_tro text not null default 'quan_tri'
  check (vai_tro in ('quan_tri', 'noi_dung', 'lanh_dao'));
-- Từ giờ thêm người phải ghi rõ vai trò, không ai vô tình thành quản trị viên
alter table public.quan_tri_vien alter column vai_tro drop default;

-- 2. Hàm kiểm tra quyền ---------------------------------------------------
-- Vai trò của người đang đăng nhập, null nếu chưa được cấp quyền (trang Quản trị gọi lúc mở).
create or replace function public.vai_tro_quan_tri()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select vai_tro from public.quan_tri_vien where user_id = auth.uid();
$$;

-- Trước đây cứ có trong danh sách là đúng, giờ phải là vai trò Quản trị viên.
-- Chính sách của bảng nhat_ky_chat dùng hàm này nên vẫn chỉ quản trị viên đọc được nhật ký.
create or replace function public.la_quan_tri_vien()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.quan_tri_vien where user_id = auth.uid() and vai_tro = 'quan_tri');
$$;

-- 3. Bốn bảng nội dung: ai cũng đọc (cong_khai_doc giữ nguyên), quản trị viên và cán bộ nội dung
--    thêm và sửa, chỉ quản trị viên xóa ------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['thu_tuc', 'bieu_mau', 'faq', 'tin_tuc'] loop
    execute format('drop policy if exists "qtv_ghi" on public.%I', t);
    execute format('drop policy if exists "can_bo_them" on public.%I', t);
    execute format('drop policy if exists "can_bo_sua" on public.%I', t);
    execute format('drop policy if exists "qtv_xoa" on public.%I', t);

    execute format(
      'create policy "can_bo_them" on public.%I for insert to authenticated with check ((select public.vai_tro_quan_tri()) in (''quan_tri'', ''noi_dung''))', t
    );
    execute format(
      'create policy "can_bo_sua" on public.%I for update to authenticated using ((select public.vai_tro_quan_tri()) in (''quan_tri'', ''noi_dung'')) with check ((select public.vai_tro_quan_tri()) in (''quan_tri'', ''noi_dung''))', t
    );
    execute format(
      'create policy "qtv_xoa" on public.%I for delete to authenticated using ((select public.la_quan_tri_vien()))', t
    );
  end loop;
end $$;

-- 4. Số liệu cho trang Tổng quan -------------------------------------------
-- Cán bộ nội dung và lãnh đạo không đọc được nhật ký, nên chỉ nhận số đếm, không có câu hỏi nào.
-- bo_qua: nhãn nguồn không tính là câu hỏi (câu chào) khi đếm số cuộc trò chuyện.
create or replace function public.thong_ke_nhat_ky(tu timestamptz, bo_qua text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.vai_tro_quan_tri() is null then
    raise exception 'Tài khoản không có quyền xem số liệu.' using errcode = '42501';
  end if;
  return json_build_object(
    'so_phien', (
      select count(distinct session_id) from public.nhat_ky_chat
      where created_at >= tu and nguon_du_lieu is distinct from bo_qua
    ),
    'nhom', (
      select coalesce(json_agg(n), '[]'::json)
      from (
        select (created_at at time zone 'Asia/Ho_Chi_Minh')::date as ngay,
               nullif(nguon_du_lieu, '') as nguon, danh_gia, count(*) as so
        from public.nhat_ky_chat
        where created_at >= tu
        group by 1, 2, 3
      ) n
    )
  );
end $$;

-- 5. Mục Tài khoản: chỉ quản trị viên dùng được -----------------------------
create or replace function public.ds_tai_khoan()
returns table (user_id uuid, email text, vai_tro text, dang_nhap_cuoi timestamptz, la_minh boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.la_quan_tri_vien() then
    raise exception 'Chỉ quản trị viên xem được danh sách tài khoản.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, q.vai_tro, u.last_sign_in_at, u.id = auth.uid()
    from auth.users u
    left join public.quan_tri_vien q on q.user_id = u.id
    where q.user_id is not null or u.email_confirmed_at is not null
    order by q.vai_tro is null, u.email;
end $$;

-- vai_tro_moi null là bỏ quyền. Không ai tự đổi vai trò của mình, nên lúc nào cũng còn ít nhất một quản trị viên.
create or replace function public.dat_vai_tro(tai_khoan uuid, vai_tro_moi text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Hai quản trị viên bỏ quyền của nhau cùng lúc thì người sau phải chờ, rồi bị chặn ở dòng kiểm tra bên dưới
  lock table public.quan_tri_vien in share row exclusive mode;
  if not public.la_quan_tri_vien() then
    raise exception 'Chỉ quản trị viên đổi được vai trò.' using errcode = '42501';
  end if;
  if tai_khoan = auth.uid() then
    raise exception 'Không tự đổi được vai trò của mình.';
  end if;

  if vai_tro_moi is null then
    delete from public.quan_tri_vien where user_id = tai_khoan;
  else
    insert into public.quan_tri_vien (user_id, vai_tro) values (tai_khoan, vai_tro_moi)
    on conflict (user_id) do update set vai_tro = excluded.vai_tro;
  end if;
end $$;

-- 6. Khách vãng lai không gọi được các hàm mới ------------------------------
revoke all on function
  public.vai_tro_quan_tri(), public.thong_ke_nhat_ky(timestamptz, text),
  public.ds_tai_khoan(), public.dat_vai_tro(uuid, text)
from public, anon;
grant execute on function
  public.vai_tro_quan_tri(), public.thong_ke_nhat_ky(timestamptz, text),
  public.ds_tai_khoan(), public.dat_vai_tro(uuid, text)
to authenticated;

commit;

-- Thêm quản trị viên đầu tiên (những người sau thêm ngay trong mục Tài khoản của trang Quản trị):
-- insert into public.quan_tri_vien (user_id, vai_tro)
-- select id, 'quan_tri' from auth.users where email = 'email-can-bo@example.com'
-- on conflict (user_id) do update set vai_tro = excluded.vai_tro;
