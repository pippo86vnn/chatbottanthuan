import { useEffect, useState } from 'react';
import { TabType } from '../types';
import { toSlug } from '../lib/procedures';

// Mỗi màn hình có một địa chỉ (#...) để nút Quay lại của điện thoại hoạt động đúng,
// gửi được thẳng một thủ tục cho người nhà, và cán bộ lưu được trang Quản trị.
export const TAB_HASH: Record<TabType, string> = {
  chat: '#hoi-tro-ly',
  procedures: '#thu-tuc',
  forms: '#dien-don',
  contact: '#lien-he',
  admin: '#quan-tri',
};

const FIELD_SEGMENT = 'nhom';
/** Trò chuyện để điền đơn: #dien-don/tro-chuyen (chưa biết tờ khai nào) hoặc #dien-don/<mẫu>/tro-chuyen */
export const TALK_STEP = 'tro-chuyen';

export const procedureHref = (code: string) => `${TAB_HASH.procedures}/${encodeURIComponent(code)}`;
export const fieldHref = (field: string) => `${TAB_HASH.procedures}/${FIELD_SEGMENT}/${toSlug(field)}`;
/** Trang giới thiệu của một mẫu đơn, hoặc thẳng tới một bước (mã câu hỏi, xem-lai, xong). */
export const formHref = (formId: string, step?: string) => [TAB_HASH.forms, formId, step].filter(Boolean).join('/');
export const talkHref = (formId: string) => formHref(formId, TALK_STEP);
export const adminHref = (section: string) => `${TAB_HASH.admin}/${section}`;

export interface Route {
  tab: TabType;
  /** Phần sau tên màn hình, vd ['nhom', 'ho-tich'] hoặc ['1.001.193'] */
  path: string[];
}

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // địa chỉ gõ tay bị sai mã
  }
}

function readRoute(): Route {
  const [name, ...path] = window.location.hash.split('/');
  const tab = (Object.keys(TAB_HASH) as TabType[]).find((key) => TAB_HASH[key] === name);
  return tab ? { tab, path: path.filter(Boolean).map(decode) } : { tab: 'chat', path: [] };
}

export const isFieldPath = (path: string[]) => path[0] === FIELD_SEGMENT;

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
}
