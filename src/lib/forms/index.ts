// Dùng chung cho cả server (server.ts nhắc chatbot về nút Điền đơn) nên chỉ chứa dữ liệu và hàm thuần.

export interface FormInfo {
  /** Cũng nằm trên địa chỉ trang: #dien-don/khai-sinh */
  id: string;
  name: string;
  /** Các thủ tục nộp đúng mẫu này; thủ tục đầu tiên là thủ tục chính */
  procedures: string[];
}

/** Các mẫu đơn điền được ngay trên máy. Phần câu hỏi (definitions.ts) nặng hơn nên chỉ tải khi bà con mở mục Điền đơn. */
export const FORM_LIST: FormInfo[] = [
  { id: 'khai-sinh', name: 'Đăng ký khai sinh', procedures: ['1.001.193', '1.003.583', '1.000.689', '2.000.528', '1.001.695'] },
  { id: 'ket-hon', name: 'Đăng ký kết hôn', procedures: ['1.000.894', '1.000.593', '2.000.806'] },
  { id: 'xac-nhan-hon-nhan', name: 'Xác nhận tình trạng hôn nhân', procedures: ['1.004.873'] },
  { id: 'khai-sinh-lai', name: 'Đăng ký lại khai sinh', procedures: ['1.004.746'] },
  { id: 'xay-dung', name: 'Giấy phép xây dựng nhà ở', procedures: ['1.013.225'] },
];

export const formForProcedure = (code: string) => FORM_LIST.find((form) => form.procedures.includes(code));
