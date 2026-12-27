import { dateProblem, splitDate } from './dates';
import { cleanText, tidyName } from './speech';

// Đọc mã QR trên thẻ căn cước từ ảnh, làm ngay trên máy: ảnh và nội dung mã không gửi đi đâu.

export interface CardInfo {
  number: string;
  name?: string;
  birthday?: string;
  gender?: string;
  issuedOn?: string;
}

/** 15081993 -> 15/08/1993; 00001955 (thẻ chỉ có năm sinh) -> 1955. */
function toDate(digits: string | undefined): string | undefined {
  if (!digits) return undefined;
  const [day, month, year] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  const value = day === '00' || month === '00' ? year : `${day}/${month}/${year}`;
  return dateProblem(splitDate(value), true) ? undefined : value;
}

/**
 * Nội dung mã: số căn cước|số CMND cũ|họ tên|ngày sinh|giới tính|nơi cư trú|ngày cấp, thẻ mới còn thêm vài mục sau đó.
 * Dò theo giới tính thay vì đếm thứ tự, để thẻ có thêm hoặc bớt mục vẫn đọc đúng. Không lấy nơi cư trú và số CMND.
 */
export function parseCard(text: string): CardInfo | null {
  const parts = text.split('|').map(cleanText);
  const number = parts.find((part) => /^\d{12}$/.test(part));
  const genderAt = parts.findIndex((part) => /^(?:nam|nữ)$/i.test(part));
  if (!number || genderAt < 0) return null;
  const isDate = (part: string) => /^\d{8}$/.test(part);
  const before = parts.slice(0, genderAt);
  const name = before.filter((part) => /^\p{L}[\p{L}\s.'’-]+$/u.test(part)).pop();
  if (!name) return null; // chữ trong mã bị đọc sai bảng mã
  return {
    number,
    name: tidyName(name),
    birthday: toDate(before.filter(isDate).pop()),
    gender: /^nam$/i.test(parts[genderAt]) ? 'Nam' : 'Nữ',
    issuedOn: toDate(parts.slice(genderAt + 1).find(isDate)),
  };
}

const MAX_SIDE = 1300;

/** Cả ảnh trước, không thấy thì soi từng phần chồng lên nhau, vì mã trên thẻ rất nhỏ. */
function* regions(): Generator<[x: number, y: number, size: number]> {
  yield [0, 0, 1];
  for (const [count, size] of [[2, 0.6], [3, 0.42]]) {
    const step = (1 - size) / (count - 1);
    for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) yield [column * step, row * step, size];
  }
}

async function readWithBrowser(image: HTMLImageElement): Promise<CardInfo | null> {
  const Detector = (window as any).BarcodeDetector; // có sẵn trên Chrome Android, chưa có trên iPhone
  if (!Detector) return null;
  try {
    const codes: { rawValue: string }[] = await new Detector({ formats: ['qr_code'] }).detect(image);
    return codes.map((code) => parseCard(code.rawValue)).find(Boolean) ?? null;
  } catch {
    return null;
  }
}

/** Không thấy mã thẻ căn cước trong ảnh thì trả null. */
export async function readCardPhoto(file: Blob): Promise<CardInfo | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    // Không dùng decode(): trang đang bị che (vừa ở máy ảnh về) thì decode() đứng im
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const found = await readWithBrowser(image);
    if (found) return found;

    const { default: jsQR } = await import('jsqr');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    for (const [x, y, size] of regions()) {
      const width = image.naturalWidth * size;
      const height = image.naturalHeight * size;
      const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.drawImage(image, x * image.naturalWidth, y * image.naturalHeight, width, height, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      const card = code && parseCard(code.data);
      if (card) return card;
      await new Promise((resolve) => setTimeout(resolve)); // cho màn hình kịp vẽ giữa hai lần soi
    }
    return null;
  } catch (error) {
    console.error('Lỗi đọc ảnh thẻ:', error);
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
