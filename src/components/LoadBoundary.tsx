import React from 'react';
import { buttonPrimary } from './ui';

/**
 * Bọc các phần tải riêng (điền đơn, quản trị). Mạng rớt, hoặc trang đang mở là bản cũ đã bị thay,
 * thì phần đó không tải được; không bọc lại thì React bỏ cả trang, chỉ còn màn hình trắng.
 * React chỉ bắt được loại lỗi này bằng class.
 */
export class LoadBoundary extends React.Component<{ children: React.ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div role="alert" className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
        <p className="mb-4 font-medium text-lg">Chưa mở được trang này. Kiểm tra lại mạng rồi bấm Tải lại.</p>
        <button type="button" onClick={() => window.location.reload()} className={buttonPrimary}>Tải lại</button>
      </div>
    );
  }
}
