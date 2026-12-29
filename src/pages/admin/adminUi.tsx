import React, { useId } from 'react';
import { CircleAlert, CircleCheck, Loader2, Search } from 'lucide-react';
import { buttonSecondary } from '../../components/ui';

export const inputClass =
  'block w-full min-h-11 px-3 py-2 rounded-lg border border-gray-300 bg-white text-base placeholder:text-gray-500 focus:outline-none focus:border-admin-700 focus:ring-3 focus:ring-admin-100 disabled:bg-paper disabled:text-ink disabled:opacity-100';

/** Nhãn nhỏ đánh dấu mục cần cán bộ xử lý */
export const warningTag = 'inline-flex items-center rounded-md border border-gold bg-gold/15 px-2 py-0.5 text-sm text-ink';
export const neutralTag = 'inline-flex items-center rounded-md border border-line bg-paper px-2 py-0.5 text-sm text-ink-soft';

export const PageHeader: React.FC<{ title: string; description: string; children?: React.ReactNode }> = ({ title, description, children }) => (
  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 mb-5">
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold leading-tight">{title}</h1>
      <p className="mt-1 text-ink-soft">{description}</p>
    </div>
    {children}
  </div>
);

export const Notice: React.FC<{ kind: 'success' | 'error'; children: React.ReactNode; className?: string }> = ({ kind, children, className = '' }) => {
  const Icon = kind === 'success' ? CircleCheck : CircleAlert;
  const colors = kind === 'success' ? 'bg-green-50 border-green-200 text-done' : 'bg-red-50 border-red-200 text-alert';
  return (
    <div role={kind === 'success' ? 'status' : 'alert'} className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 font-medium ${colors} ${className}`}>
      <Icon className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </div>
  );
};

/** Đang tải, hoặc tải lỗi kèm nút thử lại. */
export const LoadState: React.FC<{ error: string | null; onRetry: () => void }> = ({ error, onRetry }) =>
  error ? (
    <Notice kind="error">
      <p>{error}</p>
      <button type="button" onClick={onRetry} className={`${buttonSecondary} mt-3`}>Tải lại</button>
    </Notice>
  ) : (
    <p role="status" className="flex items-center gap-3 py-8 text-ink-soft">
      <Loader2 className="w-6 h-6 text-admin-700 animate-spin" aria-hidden="true" /> Đang tải dữ liệu…
    </p>
  );

export const SearchInput: React.FC<{ value: string; onChange: (value: string) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="relative w-full sm:w-72">
    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-soft pointer-events-none" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      placeholder={label}
      className={`${inputClass} pl-10`}
    />
  </div>
);

interface FieldProps {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
}

export const Field: React.FC<FieldProps & { children: React.ReactNode }> = ({ label, hint, required, className = '', children }) => (
  <label className={`block ${className}`}>
    <span className="block font-medium">
      {label}
      {required && <span className="text-alert"> (bắt buộc)</span>}
    </span>
    {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
    <span className="block mt-1.5">{children}</span>
  </label>
);

interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'url' | 'date' | 'number';
  /** Có số dòng thì là ô nhiều dòng, tự cao thêm khi nội dung dài */
  rows?: number;
  /** Các giá trị đã dùng, gợi ý khi gõ */
  suggestions?: string[];
}

export const TextField: React.FC<TextFieldProps> = ({ value, onChange, placeholder, type = 'text', rows, suggestions, ...field }) => {
  const listId = useId();
  return (
    <Field {...field}>
      {rows ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          style={{ minHeight: `${rows * 1.5 + 1.1}rem` }}
          className={`${inputClass} resize-y field-sizing-content leading-normal`}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          list={suggestions && listId}
          className={inputClass}
        />
      )}
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((item) => <option key={item} value={item} />)}
        </datalist>
      )}
    </Field>
  );
};
