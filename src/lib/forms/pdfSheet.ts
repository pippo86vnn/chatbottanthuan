import { PDFFont, PDFPage, rgb } from 'pdf-lib';

// Viết chữ lên đúng dòng chấm của mẫu gốc. Toạ độ đo từ góc trên bên trái trang, đơn vị điểm (1/72 inch).

/** Mực xanh đậm để phân biệt phần bà con điền với chữ in sẵn; in trắng đen vẫn rõ. */
export const INK = rgb(0.03, 0.16, 0.45);

/** Một dòng chấm: mép trái, mép phải, chân chữ. */
export type Line = [left: number, right: number, baseline: number];

const NORMAL_SIZE = 12.5;
const SMALLEST_SIZE = 5;

/** Bỏ ký tự phông chữ không có (biểu tượng cảm xúc, chữ Hán...) để không in ra ô vuông. */
export function printable(font: PDFFont, text: string): string {
  const supported = new Set(font.getCharacterSet());
  return Array.from(text.normalize('NFC'))
    .filter((char) => supported.has(char.codePointAt(0)!))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Xếp chữ vào các dòng có bề rộng cho trước. Không đủ chỗ thì trả null. */
function wrap(font: PDFFont, text: string, size: number, widths: number[]): string[] | null {
  const words = text.replace(/Hồ Chí Minh/g, 'Hồ\u00a0Chí\u00a0Minh').split(' ');
  const lines: string[] = [];
  for (const width of widths) {
    let line = '';
    while (words.length > 0) {
      const next = line ? `${line} ${words[0]}` : words[0];
      if (font.widthOfTextAtSize(next, size) > width) break;
      line = next;
      words.shift();
    }
    lines.push(line);
    if (words.length === 0) return lines;
  }
  return null;
}

export class PdfSheet {
  constructor(private page: PDFPage, private font: PDFFont) {}

  private draw(text: string, x: number, baseline: number, size: number) {
    this.page.drawText(text, { x, y: this.page.getHeight() - baseline, size, font: this.font, color: INK });
  }

  /** Xóa dòng chấm in sẵn ngay dưới chữ rồi mới viết, nếu không dấu nặng lẫn vào dòng chấm ("Dụ" thành "Du"). */
  private drawOnDots(text: string, x: number, baseline: number, size: number, dotsFrom = x - 1) {
    const right = x + this.font.widthOfTextAtSize(text, size) + 1;
    this.page.drawRectangle({ x: dotsFrom, y: this.page.getHeight() - baseline - 0.6, width: right - dotsFrom, height: 2.6, color: rgb(1, 1, 1) });
    this.draw(text, x, baseline, size);
  }

  /** Cỡ chữ lớn nhất mà vẫn đủ chỗ. */
  private fit(text: string, widths: (size: number) => number[], largest = NORMAL_SIZE): { size: number; lines: string[] } {
    for (let size = largest; size > SMALLEST_SIZE; size -= 0.25) {
      const lines = wrap(this.font, text, size, widths(size));
      if (lines) return { size, lines };
    }
    return { size: SMALLEST_SIZE, lines: [text] };
  }

  /** Viết trên các dòng chấm, dài thì xuống dòng kế tiếp rồi mới thu nhỏ chữ. */
  write(lines: Line[], value: string | undefined) {
    const text = printable(this.font, value ?? '');
    if (!text) return;
    // Ô hẹp (số, ngày) viết sát mép, dòng dài chừa một chút cho thoáng
    const padding = Math.min(4, (lines[0][1] - lines[0][0]) * 0.04);
    const fitted = this.fit(text, () => lines.map(([left, right]) => right - left - padding * 2));
    fitted.lines.forEach((line, index) => this.drawOnDots(line, lines[index][0] + padding, lines[index][2], fitted.size, lines[index][0] - 0.3));
  }

  /** Viết giữa một khoảng: số bản sao, ngày tháng, tên dưới chữ ký. */
  writeCentered([left, right, baseline]: Line, value: string | undefined, largest = NORMAL_SIZE) {
    const text = printable(this.font, value ?? '');
    if (!text) return;
    const { size } = this.fit(text, () => [right - left], largest);
    this.drawOnDots(text, (left + right - this.font.widthOfTextAtSize(text, size)) / 2, baseline, size);
  }

  /** Viết trong ô bảng, canh giữa theo chiều cao. */
  writeInCell([left, top, right, bottom]: [number, number, number, number], value: string | undefined) {
    const text = printable(this.font, value ?? '');
    if (!text) return;
    const lineHeight = (size: number) => size * 1.18;
    const { size, lines } = this.fit(text, (at) => Array(Math.max(1, Math.floor((bottom - top - 4) / lineHeight(at)))).fill(right - left - 12), 12);
    const firstBaseline = (top + bottom - lines.length * lineHeight(size)) / 2 + size * 0.95;
    lines.forEach((line, index) => this.draw(line, left + 6, firstBaseline + index * lineHeight(size), size));
  }

  /** Dấu X giữa ô vuông có sẵn trên mẫu. */
  tick([x, y]: [number, number]) {
    const size = 13;
    this.draw('X', x - this.font.widthOfTextAtSize('X', size) / 2, y + size * 0.33, size);
  }
}
