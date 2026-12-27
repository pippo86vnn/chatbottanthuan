import React, { useRef } from 'react';
import { Check } from 'lucide-react';
import { DateParts } from '../../lib/forms/dates';
import { datePartsOf } from '../../lib/forms/engine';
import { parseSpokenDate } from '../../lib/forms/speech';
import { Question } from '../../lib/forms/types';

interface AnswerInputProps {
  question: Question;
  value: string;
  onChange: (value: string) => void;
  /** Bấm chọn một mục là xong câu này */
  onChoose: (value: string) => void;
  /** Không có mục nào đúng, bà con tự ghi */
  isOther: boolean;
  onOther: () => void;
  /** Bấm Enter trong ô nhiều dòng */
  onEnter: () => void;
  /** Bà con chạm vào ô để gõ */
  onFocus: () => void;
  autoFocus: boolean;
  /** Mã phần tử chứa câu hỏi và lời gợi ý, cho trình đọc màn hình */
  labelledBy: string;
  describedBy: string;
}

const box =
  'w-full min-w-0 min-h-14 py-2.5 text-xl font-medium bg-white border-2 border-admin-500 rounded-xl outline-none focus:border-admin-700 focus:ring-4 focus:ring-admin-100';
const field = `${box} px-4`;
const digitsOf = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

const DATE_BOXES: { key: keyof DateParts; label: string; length: number }[] = [
  { key: 'day', label: 'Ngày', length: 2 },
  { key: 'month', label: 'Tháng', length: 2 },
  { key: 'year', label: 'Năm', length: 4 },
];

const DateInput: React.FC<AnswerInputProps> = ({ value, onChange, onFocus, autoFocus, labelledBy, describedBy }) => {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const parts = datePartsOf(value);
  const update = (next: DateParts) => onChange(`${next.day}/${next.month}/${next.year}`);

  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="grid grid-cols-[1fr_1fr_1.5fr] gap-2.5 max-w-md"
      onPaste={(event) => {
        const pasted = parseSpokenDate(event.clipboardData.getData('text'));
        if (!pasted?.year) return;
        event.preventDefault();
        update(pasted);
      }}
    >
      {DATE_BOXES.map(({ key, label, length }, index) => (
        <label key={key} className="block min-w-0">
          <span className="block mb-1 font-medium">{label}</span>
          <input
            ref={(element) => { boxes.current[index] = element; }}
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus && index === 0}
            enterKeyHint="next"
            value={parts[key]}
            onFocus={onFocus}
            onChange={(event) => {
              const digits = digitsOf(event.target.value, length);
              update({ ...parts, [key]: digits });
              // Bàn phím số của iPhone không có nút sang ô kế
              if (digits.length === length && digits.length > parts[key].length) boxes.current[index + 1]?.focus();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Backspace' && !parts[key]) boxes.current[index - 1]?.focus();
            }}
            className={`${box} px-1 text-center tabular-nums`}
          />
        </label>
      ))}
    </div>
  );
};

const choiceButton =
  'flex items-center justify-between gap-2 min-h-14 px-4 py-2.5 rounded-xl border-2 border-admin-500 bg-white text-left text-lg font-semibold leading-snug hover:bg-admin-50 aria-pressed:border-admin-700 aria-pressed:bg-admin-700 aria-pressed:text-white';

const ChoiceInput: React.FC<AnswerInputProps> = ({ question, value, onChange, onChoose, isOther, onOther, onFocus, autoFocus, labelledBy, describedBy }) => {
  const choices = question.choices ?? [];
  const isShort = choices.every((choice) => choice.label.length <= 12);

  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={describedBy} className="space-y-2.5">
      <div className={`grid gap-2.5 ${isShort ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={value === choice.value}
            onClick={() => onChoose(choice.value)}
            className={choiceButton}
          >
            {choice.label}
            {value === choice.value && <Check className="w-6 h-6 shrink-0" aria-hidden="true" />}
          </button>
        ))}
      </div>
      {question.other && !isOther && (
        <button type="button" onClick={onOther} className={`${choiceButton} w-full border-dashed`}>
          {question.other}
        </button>
      )}
      {question.other && isOther && (
        <label className="block">
          <span className="block mb-1 font-medium">{question.other}</span>
          <input
            autoFocus={autoFocus}
            autoComplete="off"
            maxLength={60}
            enterKeyHint="next"
            value={value}
            onFocus={onFocus}
            onChange={(event) => onChange(event.target.value)}
            className={field}
          />
        </label>
      )}
    </div>
  );
};

/** Ô trả lời theo loại câu hỏi. Mọi loại đều dùng chung một chuỗi chữ; engine.ts kiểm tra và đổi về dạng lưu lại. */
export const AnswerInput: React.FC<AnswerInputProps> = (props) => {
  const { question, value, onChange, onEnter, onFocus, autoFocus, labelledBy, describedBy } = props;
  if (question.kind === 'date') return <DateInput {...props} />;
  if (question.kind === 'choice') return <ChoiceInput {...props} />;

  const common = { value, onFocus, autoFocus, autoComplete: 'off', 'aria-labelledby': labelledBy, 'aria-describedby': describedBy } as const;

  if (question.kind === 'card' || question.kind === 'phone') {
    const max = question.kind === 'card' ? 12 : 11;
    return (
      <>
        <input {...common} inputMode="numeric" enterKeyHint="next" onChange={(event) => onChange(digitsOf(event.target.value, max))} className={`${box} px-3 tabular-nums tracking-wider`} />
        {question.kind === 'card' && value.length > 0 && value.length < 12 && <p className="text-ink-soft">Đã bấm {value.length} trên 12 số.</p>}
      </>
    );
  }

  if (question.kind === 'number') {
    return (
      <div className="flex items-center gap-3 max-w-xs">
        <input {...common} inputMode="decimal" enterKeyHint="next" maxLength={10} onChange={(event) => onChange(event.target.value)} className={`${field} tabular-nums`} />
        <span className="text-xl font-medium">{question.unit}</span>
      </div>
    );
  }

  const maxLength = question.maxLength ?? 60;
  if (question.kind === 'name' || maxLength <= 50) {
    return <input {...common} enterKeyHint="next" maxLength={maxLength} onChange={(event) => onChange(event.target.value)} className={field} />;
  }
  return (
    <textarea
      {...common}
      rows={maxLength > 100 ? 3 : 2}
      maxLength={maxLength}
      enterKeyHint="next"
      onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
      onKeyDown={(event) => {
        // Mục nào trên tờ khai cũng chỉ là một dòng chữ, nên Enter là sang câu sau
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onEnter();
      }}
      className={`${field} block resize-none leading-snug`}
    />
  );
};
