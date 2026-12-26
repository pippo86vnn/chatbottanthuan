// Máy đặt tại Trung tâm mở trang với ?kiosk=1 (vd https://.../?kiosk=1#hoi-tro-ly).
// Nhiều người dùng chung nên không lưu gì trên máy, và liên kết ra ngoài hiện thành mã QR.
export const isKiosk =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('kiosk') === '1';
