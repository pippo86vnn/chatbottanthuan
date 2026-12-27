// Điền đơn cho bà con: mỗi mẫu đơn là một danh sách câu hỏi (khaiSinh.ts, ketHon.ts...).
// Phần này chỉ có hàm thuần, chạy trên máy của bà con; câu trả lời không gửi lên server.

/** Câu trả lời theo mã câu hỏi. Ngày ghi dd/mm/yyyy, hoặc chỉ yyyy khi không nhớ ngày tháng. */
export type Answers = Record<string, string>;

/** Bà con đã xem câu này và chọn để trống (khác với chưa hỏi tới). */
export const SKIPPED = '-';

export type When = (answers: Answers) => boolean;
type Text = string | ((answers: Answers) => string);

export interface Choice {
  value: string;
  label: string;
  /** Nói những chữ này cũng hiểu là chọn mục này */
  heard?: string[];
  /** Chỉ tính khi bà con nói đúng mấy chữ này rồi thôi: "tôi" là khai cho mình, còn "cho con gái tôi" thì không */
  heardAlone?: string[];
  /** Lời máy nhắc lại khi nói chuyện, nếu chữ trên nút là lời của bà con ("Cho chính tôi") hoặc cụt quá ("Kinh") */
  say?: string;
  /** Khi nói chuyện thì đọc lại và chờ bà con nói "đúng": nghe nhầm mục này là sai cả tờ khai */
  mustConfirm?: boolean;
}

export interface Question {
  /** Cũng nằm trên địa chỉ trang (#dien-don/khai-sinh/be-ten) nên viết không dấu */
  id: string;
  group: string;
  /** Tên mục trên tờ khai, dùng ở trang xem lại */
  label: string;
  /** Câu hỏi hiện to trên màn hình và đọc thành tiếng */
  ask: Text;
  /** Câu máy đọc nếu phải khác câu trên màn hình: gồm cả điều mà bà con chỉ nghe, không nhìn, vẫn cần biết */
  say?: Text;
  hint?: Text;
  /** scan: quét thẻ căn cước. card: số căn cước. card và phone chỉ gõ, không đọc thành tiếng. */
  kind: 'scan' | 'choice' | 'name' | 'text' | 'date' | 'number' | 'card' | 'phone';
  choices?: Choice[];
  /** Cho tự ghi khi không có lựa chọn nào đúng, vd "Dân tộc khác" */
  other?: string;
  /** Đơn vị của ô số: m², tháng */
  unit?: string;
  /** Ô ghi địa chỉ, nơi chốn: chữ nghe được sẽ thêm dấu phẩy trước phường, tỉnh... */
  isPlace?: boolean;
  /** Địa chỉ phải có đủ phường, xã và tỉnh, thành phố: nói thiếu thì máy hỏi thêm */
  isAddress?: boolean;
  /** Số giấy tờ: nghe "45 trên 2022" thì ghi 45/2022 */
  isCode?: boolean;
  /** Ô ghi kích thước từng tầng: nghe "mét vuông" thì ghi m² */
  isFloors?: boolean;
  /** Tự ghi ở ô "khác" là một tên riêng (dân tộc, nước, phường): viết hoa từng chữ */
  isProperName?: boolean;
  /** Chữ bà con hay nói kèm mà tờ khai không ghi, hoặc mẫu đã in sẵn trước chỗ chấm: "tôi là", "đường" */
  drop?: RegExp;
  /** Nói vậy thì chưa đủ rõ để ghi, máy hỏi thêm một câu ("kết hôn rồi" có thể là đã ly hôn) */
  clarify?: { heard: string[]; say: string };
  /** Không cho đọc thành tiếng (số hộ chiếu) */
  typedOnly?: boolean;
  /** Ngày sinh của cha mẹ lớn tuổi: chấp nhận chỉ có năm */
  allowsYearOnly?: boolean;
  maxLength?: number;
  /** Tờ khai cần có mục này; để trống thì trang xem lại nhắc */
  isRequired?: boolean;
  /** Mục này có trong trường hợp của bà con hay không */
  when?: When;
  /** Mục chỉ phải ghi khi chưa có số căn cước (chú thích trên mẫu). Không cần thì ẩn, bà con vẫn thêm được. */
  isNeeded?: When;
  /** Mục không cần hỏi, chỉ hiện ở trang xem lại để sửa */
  isAsked?: When;
  /** Giá trị ghi sẵn khi bà con chưa trả lời */
  fallback?: (answers: Answers) => string;
  /** Chữ trên nút bỏ qua; false là phải trả lời vì các câu sau phụ thuộc vào câu này */
  skip?: string | false;
  /** Ô số căn cước, quét thẻ: thuộc về ai, để đối chiếu với ngày sinh và giới tính */
  person?: string;
  gender?: 'Nam' | 'Nữ';
}

export interface Group {
  id: string;
  title: string;
  when?: When;
  /** Phần này trùng với phần khác (mẹ là người đi khai) thì không hỏi lại */
  sameAs?: (answers: Answers) => string | undefined;
  /** Cách bà con gọi phần này khi nói "sửa ngày sinh của em bé" */
  heard?: string[];
}

export interface FormDef {
  /** Trùng với id trong FORM_LIST (index.ts) và tên tệp mẫu trong src/assets/forms */
  id: string;
  /** Tên in trên tờ khai */
  title: string;
  /** Giấy tờ nên để sẵn bên cạnh khi điền */
  prepare: string[];
  /** Việc phải làm thêm trên tờ giấy sau khi in */
  reminder?: string;
  /** Trung tâm nhận qua mẫu điện tử trên Cổng Dịch vụ công: bà con chép từng mục sang đó */
  isSubmittedOnline?: boolean;
  groups: Group[];
  questions: Question[];
}
