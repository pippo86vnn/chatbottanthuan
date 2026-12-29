import { createContext, useContext } from 'react';

// Vai trò trong trang Quản trị. Ở đây chỉ ẩn bớt nút cho gọn; quyền thật do RLS trên Supabase quyết định
// (xem supabase/migrations/20261227_ba_vai_tro.sql).
export type AdminRole = 'quan_tri' | 'noi_dung' | 'lanh_dao';

export const ROLES: Record<AdminRole, { label: string; description: string }> = {
  quan_tri: { label: 'Quản trị viên', description: 'Làm được mọi việc: sửa và xóa nội dung, xem nhật ký hỏi đáp, phân vai trò.' },
  noi_dung: { label: 'Cán bộ nội dung', description: 'Thêm và sửa thủ tục, biểu mẫu, video, câu hỏi, thông báo. Không xóa, không xem nhật ký hỏi đáp.' },
  lanh_dao: { label: 'Lãnh đạo', description: 'Chỉ xem nội dung và số liệu thống kê. Không sửa được gì, không xem nhật ký hỏi đáp.' },
};

export const isAdminRole = (value: unknown): value is AdminRole => typeof value === 'string' && Object.keys(ROLES).includes(value);

/** Vai trò của người đang đăng nhập */
export const RoleContext = createContext<AdminRole>('lanh_dao');

export function useRole() {
  const role = useContext(RoleContext);
  return { role, canEdit: role !== 'lanh_dao', isAdmin: role === 'quan_tri' };
}
