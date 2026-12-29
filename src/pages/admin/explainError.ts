/** Lỗi của Supabase/Postgres đổi thành lời cán bộ hiểu và biết phải làm gì. */
export function explainError(error: { code?: string; message?: string }): string {
  const message = error.message ?? '';
  switch (error.code) {
    case '23505':
      return 'Mã thủ tục này đã có trong danh sách. Kiểm tra lại mã, hoặc sửa thủ tục đang có.';
    case '23503':
      return /^insert/i.test(message) && /bieu_mau/.test(message)
        ? 'Thủ tục đã chọn không còn trong danh sách. Chọn thủ tục khác rồi lưu lại.'
        : 'Thủ tục đang có biểu mẫu hoặc video gắn theo mã cũ nên chưa đổi mã được. Vào mục Biểu mẫu và Video bỏ gắn thủ tục trước, rồi đổi mã.';
    case '42501':
      return 'Tài khoản này không có quyền sửa dữ liệu.';
    case 'PGRST301':
    case 'PGRST303':
      return 'Phiên đăng nhập đã hết hạn. Đăng xuất rồi đăng nhập lại.';
  }
  if (/fetch|network/i.test(message)) return 'Không kết nối được máy chủ dữ liệu. Kiểm tra mạng rồi thử lại.';
  return `Có lỗi từ máy chủ dữ liệu: ${message || 'không rõ nguyên nhân'}`;
}
