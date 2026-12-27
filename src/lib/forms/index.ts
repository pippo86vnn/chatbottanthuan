// Dùng chung cho cả server (server.ts nhắc chatbot về nút Điền đơn) nên chỉ chứa dữ liệu và hàm thuần.

export interface FormInfo {
  /** Cũng nằm trên địa chỉ trang: #dien-don/khai-sinh */
  id: string;
  name: string;
  /** Dùng khi nào: hiện trong danh sách, và để trợ lý nhận ra tờ khai bà con cần (FORM_PROMPT trong server.ts) */
  purpose: string;
  /** Các thủ tục nộp đúng mẫu này; thủ tục đầu tiên là thủ tục chính */
  procedures: string[];
}

/** Các mẫu đơn điền được ngay trên máy. Phần câu hỏi (definitions.ts) nặng hơn nên chỉ tải khi bà con mở mục Điền đơn. */
export const FORM_LIST: FormInfo[] = [
  { id: 'khai-sinh', name: 'Đăng ký khai sinh', purpose: 'Khai sinh lần đầu cho em bé.', procedures: ['1.001.193', '1.003.583', '1.000.689', '2.000.528', '1.001.695'] },
  { id: 'ket-hon', name: 'Đăng ký kết hôn', purpose: 'Hai bên nam nữ đăng ký kết hôn.', procedures: ['1.000.894', '1.000.593', '2.000.806'] },
  { id: 'xac-nhan-hon-nhan', name: 'Xác nhận tình trạng hôn nhân', purpose: 'Xin giấy độc thân để kết hôn, mua bán nhà đất, vay vốn.', procedures: ['1.004.873'] },
  { id: 'khai-sinh-lai', name: 'Đăng ký lại khai sinh', purpose: 'Từng khai sinh nhưng bản chính và sổ gốc đều đã mất.', procedures: ['1.004.746'] },
  { id: 'xay-dung', name: 'Giấy phép xây dựng nhà ở', purpose: 'Xin phép xây nhà ở riêng lẻ.', procedures: ['1.013.225'] },
];

export const formForProcedure = (code: string) => FORM_LIST.find((form) => form.procedures.includes(code));
