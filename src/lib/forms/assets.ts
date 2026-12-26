import khaiSinh from '../../assets/forms/khai-sinh.pdf?url';
import khaiSinhLai from '../../assets/forms/khai-sinh-lai.pdf?url';
import ketHon from '../../assets/forms/ket-hon.pdf?url';
import xacNhanHonNhan from '../../assets/forms/xac-nhan-hon-nhan.pdf?url';
import bold from '../../assets/forms/tinos-bold.ttf?url';
import italic from '../../assets/forms/tinos-italic.ttf?url';
import regular from '../../assets/forms/tinos-regular.ttf?url';
import type { AssetName } from './pdf';

// Tách riêng khỏi pdf.ts để phần tạo tờ khai chạy thử được bằng Node.
const URLS: Record<AssetName, string> = {
  'khai-sinh.pdf': khaiSinh,
  'khai-sinh-lai.pdf': khaiSinhLai,
  'ket-hon.pdf': ketHon,
  'xac-nhan-hon-nhan.pdf': xacNhanHonNhan,
  'tinos-regular.ttf': regular,
  'tinos-bold.ttf': bold,
  'tinos-italic.ttf': italic,
};

export async function loadAsset(name: AssetName): Promise<ArrayBuffer> {
  const response = await fetch(URLS[name]);
  if (!response.ok) throw new Error(`Không tải được ${name}: ${response.status}`);
  return response.arrayBuffer();
}
