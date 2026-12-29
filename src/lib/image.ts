// Ảnh chụp từ điện thoại thường 3–8MB, vượt giới hạn gửi lên server.
// Thu nhỏ còn cạnh dài 1600px, JPEG 80% (thường vài trăm KB, vẫn đủ rõ để đọc chữ trên giấy tờ).
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.8;
const MAX_UNCOMPRESSED_BYTES = 2.5 * 1024 * 1024;

export interface ChatImage {
  data: string; // base64
  mimeType: string;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function compress(file: File): Promise<ChatImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas không khả dụng');
    ctx.fillStyle = '#ffffff'; // nền trắng cho ảnh PNG trong suốt
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', JPEG_QUALITY).split(',')[1], mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Trả về null nếu không đọc được ảnh. */
export async function prepareImage(file: File): Promise<ChatImage | null> {
  try {
    return await compress(file);
  } catch (err) {
    // Trình duyệt không đọc được định dạng (vd HEIC trên một số máy Android): gửi ảnh gốc nếu đủ nhỏ
    console.warn('Không nén được ảnh, thử gửi ảnh gốc:', err);
  }
  if (file.size > MAX_UNCOMPRESSED_BYTES) return null;
  try {
    return { data: await readAsBase64(file), mimeType: file.type || 'image/jpeg' };
  } catch (err) {
    console.warn('Không đọc được ảnh:', err);
    return null;
  }
}
