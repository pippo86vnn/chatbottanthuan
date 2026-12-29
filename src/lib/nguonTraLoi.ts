// Giá trị ghi vào nhat_ky_chat.nguon_du_lieu. Câu trả lời từ dữ liệu của Trung tâm ghi tên thủ tục,
// các trường hợp còn lại ghi một trong những nhãn này (server ghi, trang Quản trị đọc để thống kê).
export const NGUON = {
  noiBo: 'Dữ liệu nội bộ',
  internet: 'Tra cứu Internet',
  goiLai: 'Yêu cầu gọi lại',
  nhayCam: 'Nội dung nhạy cảm',
  chaoHoi: 'Chào hỏi',
} as const;
