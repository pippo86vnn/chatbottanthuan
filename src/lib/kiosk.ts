// Máy đặt tại Trung tâm mở trang với ?kiosk=1 (vd https://.../?kiosk=1#hoi-tro-ly).
// Nhiều người dùng chung nên không lưu gì trên máy, và liên kết ra ngoài hiện thành mã QR.
const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
export const isKiosk = params.get('kiosk') === '1';

/** Kiosk có gắn máy in thì mở với ?kiosk=1&in=1: bà con điền và in tờ khai ngay tại chỗ. */
export const hasPrinter = isKiosk && params.get('in') === '1';

/** Điền đơn ngay trên máy này. Kiosk không có máy in thì chỉ hiện mã QR để bà con làm trên điện thoại. */
export const canFillHere = !isKiosk || hasPrinter;
