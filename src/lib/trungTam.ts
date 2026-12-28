// Tên gọi và thông tin liên hệ của Trung tâm, dùng chung cho giao diện và server. Sửa ở đây là đủ cho mọi màn hình người dân.
export const TRUNG_TAM = {
  ten: 'Trung tâm Phục vụ hành chính công',
  phuong: 'phường Tân Thuận',
  troLy: 'Trợ lý AI Tân Thuận',
  diaChi: '342 Huỳnh Tấn Phát, phường Tân Thuận, TP. Hồ Chí Minh',
  gioLamViec: '7:00–11:30 và 13:00–17:00',
  hotline: '(028) 38.72.80.32',
  hotlineTel: 'tel:+842838728032',
  zalo: 'https://zalo.me/175974918738385425',
  logo: '/logo-tan-thuan.png', // tệp nằm trong public/, index.html cũng dùng làm biểu tượng thẻ trình duyệt
};

/** Cách gọi người dân trên màn hình, khi chưa biết họ tự xưng là gì. Lúc trò chuyện thì trợ lý đổi theo cách họ xưng. */
export const CACH_GOI = 'Cô/Chú/Anh/Chị';

export const CONG_DICH_VU_CONG = 'https://dichvucong.gov.vn';

export const LINK_CHI_DUONG =
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(TRUNG_TAM.diaChi)}`;
