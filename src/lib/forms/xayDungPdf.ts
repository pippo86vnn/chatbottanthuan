import { Color, PDFDocument, PDFFont, PDFPage, rgb } from 'pdf-lib';
import { INK, printable } from './pdfSheet';
import { Answers } from './types';

// Mẫu số 01 (Phụ lục II Nghị định 217/2026/NĐ-CP) in trong Công báo, chỗ chấm quá ngắn để ghi tên và địa chỉ,
// nên dựng lại nguyên văn trên khổ A4, chỉ lấy mục 4.4 dành cho nhà ở riêng lẻ.

type Style = 'regular' | 'bold' | 'italic';
type Fonts = Record<Style, PDFFont>;
/** Chỗ điền: có nội dung thì viết, để trống thì kẻ dòng chấm dài `blank` điểm để ghi tay. */
interface Blank {
  value?: string;
  blank: number;
}
type Segment = string | Blank;

interface Piece {
  text: string; // rỗng là dòng chấm
  width: number;
  font: PDFFont;
  color: Color;
}

const PAGE = { width: 595.28, height: 841.89, left: 85, right: 57, top: 57, bottom: 57 };
const SIZE = 13;
const LINE_HEIGHT = 18.5;
const BLACK = rgb(0, 0, 0);

class Writer {
  private page: PDFPage;
  private y = PAGE.top; // tính từ mép trên

  constructor(private doc: PDFDocument, private fonts: Fonts) {
    this.page = doc.addPage([PAGE.width, PAGE.height]);
  }

  gap(height: number) {
    this.y += height;
  }

  /** Còn không đủ chỗ thì sang trang, để một đoạn hoặc phần ký tên không bị cắt đôi. */
  keepTogether(height: number) {
    if (this.y + height > PAGE.height - PAGE.bottom) {
      this.page = this.doc.addPage([PAGE.width, PAGE.height]);
      this.y = PAGE.top;
    }
  }

  private drawPieces(pieces: Piece[], x: number, size: number) {
    const baseline = PAGE.height - this.y - size;
    for (const piece of pieces) {
      if (piece.text) this.page.drawText(piece.text, { x, y: baseline, size, font: piece.font, color: piece.color });
      else {
        const dotWidth = this.fonts.regular.widthOfTextAtSize('.', size);
        this.page.drawText('.'.repeat(Math.floor(piece.width / dotWidth)), { x, y: baseline, size, font: this.fonts.regular, color: BLACK });
      }
      x += piece.width;
    }
    this.y += (LINE_HEIGHT * size) / SIZE;
  }

  /** Tách thành từng cụm không được ngắt dòng ở giữa (chữ dính liền dấu câu). */
  private clusters(segments: Segment[], style: Style, size: number): Piece[][] {
    const clusters: Piece[][] = [];
    let startsNew = true;
    const add = (piece: Piece) => {
      if (startsNew || clusters.length === 0) clusters.push([]);
      clusters[clusters.length - 1].push(piece);
      startsNew = false;
    };
    for (const segment of segments) {
      const isText = typeof segment === 'string';
      const text = isText ? segment : printable(this.fonts.regular, segment.value ?? '');
      if (!isText && !text) {
        add({ text: '', width: segment.blank, font: this.fonts.regular, color: BLACK });
        continue;
      }
      const font = isText ? this.fonts[style] : this.fonts.regular;
      for (const part of text.split(/( )/)) {
        if (part === ' ') startsNew = true;
        else if (part) add({ text: part, width: font.widthOfTextAtSize(part, size), font, color: isText ? BLACK : INK });
      }
    }
    return clusters;
  }

  paragraph(segments: Segment[], { style = 'regular' as Style, size = SIZE, indent = 27 } = {}) {
    const space = this.fonts.regular.widthOfTextAtSize(' ', size);
    const fullWidth = PAGE.width - PAGE.left - PAGE.right;
    const lines: Piece[][] = [[]];
    let used = indent;
    for (const cluster of this.clusters(segments, style, size)) {
      const width = cluster.reduce((sum, piece) => sum + piece.width, 0);
      let line = lines[lines.length - 1];
      if (line.length > 0 && used + space + width > fullWidth) {
        line = [];
        lines.push(line);
        used = 0;
      }
      if (line.length > 0) {
        line.push({ text: ' ', width: space, font: this.fonts.regular, color: BLACK });
        used += space;
      }
      line.push(...cluster);
      used += width;
    }
    this.keepTogether(lines.length * LINE_HEIGHT);
    lines.forEach((line, index) => this.drawPieces(line, PAGE.left + (index === 0 ? indent : 0), size));
  }

  centered(text: string, style: Style, { size = SIZE, left = PAGE.left, right = PAGE.width - PAGE.right, color = BLACK } = {}) {
    const width = this.fonts[style].widthOfTextAtSize(text, size);
    this.drawPieces([{ text, width, font: this.fonts[style], color }], (left + right - width) / 2, size);
  }

  /** Gạch dưới tiêu ngữ. */
  ruleCentered(width: number) {
    const x = (PAGE.left + PAGE.width - PAGE.right - width) / 2;
    const y = PAGE.height - this.y - 2;
    this.page.drawLine({ start: { x, y }, end: { x: x + width, y }, thickness: 0.8, color: BLACK });
    this.y += 14;
  }
}

export function drawConstructionForm(doc: PDFDocument, fonts: Fonts, v: Answers) {
  const w = new Writer(doc, fonts);
  const field = (id: string, blank: number): Blank => ({ value: v[id], blank });
  const name = (id: string, blank: number): Blank => ({ value: v[id]?.toLocaleUpperCase('vi'), blank });
  // Mẫu in liền "Tại ... đường/phố ...": có chữ rồi thì thêm dấu phẩy cho khỏi dính vào mục sau
  const part = (id: string, blank: number): Blank => ({ value: v[id] && `${v[id]},`, blank });

  w.paragraph(['Mẫu số 01'], { style: 'bold', indent: 0 });
  w.centered('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'bold');
  w.centered('Độc lập - Tự do - Hạnh phúc', 'bold');
  w.ruleCentered(160);
  w.gap(6);
  w.centered('ĐƠN ĐỀ NGHỊ CẤP GIẤY PHÉP XÂY DỰNG MỚI', 'bold', { size: 14 });
  for (const line of [
    '(Sử dụng cho công trình: Không theo tuyến/Theo tuyến/Tín ngưỡng, tôn giáo/',
    'Tượng đài, tranh hoành tráng/Nhà ở riêng lẻ/Sửa chữa, cải tạo/Theo giai đoạn',
    'cho công trình không theo tuyến/Theo giai đoạn cho công trình theo tuyến/',
    'Dự án/Di dời công trình)',
  ]) w.centered(line, 'italic', { size: 12 });
  w.gap(8);
  w.paragraph(['Kính gửi: ', field('kinh-gui', 300)], { indent: 60 });
  w.gap(6);

  w.paragraph(['1. Tên chủ đầu tư (Chủ hộ): ', name('chu-ten', 190), '; Số định danh cá nhân/Mã số doanh nghiệp: ', field('chu-so', 130)]);
  w.paragraph(['- Người đại diện: ', name('dd-ten', 180), '; Chức vụ: ', field('dd-chuc-vu', 90), '; Số định danh cá nhân: ', field('dd-so', 130)]);
  w.paragraph(['- Số điện thoại: ', field('sdt', 200)]);
  w.paragraph(['2. Địa điểm xây dựng:']);
  w.paragraph(['Lô đất số: ', part('dat-lo', 150), ' Diện tích ', field('dat-dien-tich', 70), ' m².']);
  w.paragraph(['Tại: ', part('dat-tai', 150), ' đường/phố: ', part('dat-duong', 130), ' phường/xã ', part('dat-phuong', 110), ' tỉnh, thành phố: ', field('dat-tinh', 130)]);

  w.paragraph(['3. Tổ chức/cá nhân lập, thẩm tra thiết kế xây dựng:']);
  w.paragraph(['3.1. Tổ chức/cá nhân lập thiết kế xây dựng:']);
  w.paragraph(['- Tên tổ chức/cá nhân: ', part('tk-ten', 290), ' Mã số chứng chỉ năng lực/hành nghề: ', field('tk-ma', 160)]);
  w.paragraph(['- Tên và mã số chứng chỉ hành nghề của các chủ nhiệm, chủ trì thiết kế: ', field('tk-chu-tri', 440)]);
  w.paragraph(['3.2. Tổ chức/cá nhân thẩm tra thiết kế xây dựng:']);
  w.paragraph(['- Tên tổ chức/cá nhân: ', part('tt-ten', 290), ' Mã số chứng chỉ năng lực/hành nghề: ', field('tt-ma', 160)]);
  w.paragraph(['- Tên và mã số chứng chỉ hành nghề của các chủ trì thẩm tra thiết kế: ', field('tt-chu-tri', 440)]);

  w.paragraph(['4. Nội dung đề nghị cấp phép:']);
  w.paragraph(['4.4. Đối với công trình nhà ở riêng lẻ:']);
  w.paragraph(['- Cấp công trình: ', field('nha-cap', 150)]);
  w.paragraph(['- Cốt xây dựng: ', field('nha-cot', 70), ' m.']);
  w.paragraph(['- Khoảng lùi (nếu có): ', field('nha-lui', 70), ' m.']);
  w.paragraph(['- Diện tích xây dựng tầng 1 (tầng trệt): ', field('nha-tret', 70), ' m².']);
  w.paragraph(['- Tổng diện tích sàn: ', field('nha-san', 70), ' m² (trong đó ghi rõ diện tích sàn các tầng hầm, tầng trên mặt đất, tầng kỹ thuật, tầng lửng, tum): ', field('nha-san-tang', 300), '.']);
  w.paragraph(['- Chiều cao công trình: ', field('nha-cao', 70), ' m (trong đó ghi rõ chiều cao các tầng hầm, tầng trên mặt đất, tầng lửng, tum): ', field('nha-cao-tang', 300), '.']);
  w.paragraph(['- Số tầng: (trong đó ghi rõ số tầng hầm, tầng trên mặt đất, tầng kỹ thuật, tầng lửng, tum): ', field('nha-tang', 330), '.']);

  w.paragraph(['5. Dự kiến thời gian hoàn thành công trình: ', field('nha-thang', 70), ' tháng.']);
  w.paragraph(['6. Cam kết: Tôi xin cam đoan làm theo đúng giấy phép được cấp, nếu sai tôi xin hoàn toàn chịu trách nhiệm và bị xử lý theo quy định của pháp luật.']);

  w.keepTogether(240);
  w.paragraph(['Gửi kèm theo Đơn này các tài liệu:']);
  w.paragraph(['1 - ', field('gui-1', 380)]);
  w.paragraph(['2 - ', field('gui-2', 380)]);
  if (v['gui-3']) w.paragraph(['3 - ', field('gui-3', 380)]);
  w.gap(10);
  const right = { left: 262, right: 552 };
  w.centered('Phường Tân Thuận, ngày ….. tháng ….. năm …….', 'regular', right);
  w.centered('NGƯỜI LÀM ĐƠN/ĐẠI DIỆN CHỦ ĐẦU TƯ', 'bold', right);
  w.centered('(Ký, ghi rõ họ và tên, đóng dấu (nếu có))', 'italic', right);
  w.gap(66);
  const signer = v['dd-ten'] ?? v['chu-ten'];
  if (signer) w.centered(printable(fonts.regular, signer), 'regular', { ...right, color: INK });
}
