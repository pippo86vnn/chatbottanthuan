import React, { useState } from 'react';
import { Camera, Image as ImageIcon, Keyboard, Loader2, TriangleAlert } from 'lucide-react';
import { buttonPrimary, buttonSecondary, card } from '../../components/ui';
import { CardInfo, readCardPhoto } from '../../lib/forms/idCard';
import { Answers, FormDef, Question } from '../../lib/forms/types';

const FIELDS: { key: keyof CardInfo; id: string; label: string }[] = [
  { key: 'name', id: 'ten', label: 'Họ và tên' },
  { key: 'birthday', id: 'ngay-sinh', label: 'Ngày sinh' },
  { key: 'gender', id: 'gioi-tinh', label: 'Giới tính' },
  { key: 'number', id: 'so', label: 'Số căn cước' },
  { key: 'issuedOn', id: 'ngay-cap', label: 'Ngày cấp' },
];
// Máy tính không có máy ảnh sau, chỉ cần nút chọn ảnh
const hasTouch = window.matchMedia('(pointer: coarse)').matches;
const bigButton = 'w-full min-h-14 text-lg';

interface CardScanProps {
  form: FormDef;
  question: Question;
  answers: Answers;
  onDone: (changes: Record<string, string | undefined>) => void;
}

/** Bước đầu của mỗi người: đọc mã trên thẻ căn cước để khỏi gõ, hoặc tự ghi từng mục. */
export const CardScan: React.FC<CardScanProps> = ({ form, question, answers, onDone }) => {
  const [status, setStatus] = useState<'idle' | 'reading' | 'failed'>('idle');
  const [info, setInfo] = useState<CardInfo | null>(null);
  const person = question.person!;

  const read = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // chụp lại cùng một ảnh vẫn nhận
    if (!file) return;
    setInfo(null);
    setStatus('reading');
    const result = await readCardPhoto(file);
    setInfo(result);
    setStatus(result ? 'idle' : 'failed');
  };

  const use = (found: CardInfo) => {
    const ids = new Set(form.questions.map((item) => item.id));
    const changes = FIELDS.map(({ key, id }) => [`${person}-${id}`, found[key]] as const).filter(([id]) => ids.has(id));
    onDone({ ...Object.fromEntries(changes), [`${person}-noi-cap`]: undefined, [`${person}-giay-to`]: undefined, [question.id]: 'xong' });
  };

  const isWrongPerson = info && question.gender && info.gender !== question.gender;

  if (info) {
    return (
      <div className="space-y-3">
        <div role="status" className={`${card} p-4 sm:p-5`}>
          <p className="mb-3 font-semibold text-lg">Tôi đọc được trên thẻ:</p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
            {FIELDS.filter(({ key }) => info[key]).map(({ key, label }) => (
              <div key={key}>
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className="font-semibold text-lg tabular-nums wrap-anywhere">{key === 'name' ? info.name!.toLocaleUpperCase('vi') : info[key]}</dd>
              </div>
            ))}
          </dl>
        </div>
        {isWrongPerson && (
          <p role="alert" className="flex gap-2.5 font-medium text-alert">
            <TriangleAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
            Đây là thẻ của {info.gender!.toLocaleLowerCase('vi')}. Bà con xem lại có cầm nhầm thẻ không.
          </p>
        )}
        <button type="button" onClick={() => use(info)} className={`${isWrongPerson ? buttonSecondary : buttonPrimary} ${bigButton}`}>Đúng rồi, dùng thông tin này</button>
        <button type="button" onClick={() => setInfo(null)} className={`${isWrongPerson ? buttonPrimary : buttonSecondary} ${bigButton}`}>Quét thẻ khác</button>
      </div>
    );
  }

  if (status === 'reading') {
    return (
      <p role="status" data-busy className="flex items-center gap-3 py-4 text-lg">
        <Loader2 className="w-7 h-7 shrink-0 text-admin-700 animate-spin" aria-hidden="true" /> Đang đọc mã trên thẻ…
      </p>
    );
  }

  const isScanned = answers[question.id] === 'xong';
  // Nhãn bọc ô chọn tệp: bấm là mở thẳng máy ảnh hoặc thư viện ảnh
  const photoButton = 'cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink';

  return (
    <div className="space-y-3">
      {status === 'failed' && (
        <p role="alert" className="font-medium text-alert">
          Tôi chưa thấy mã trên ảnh. Bà con chụp lại gần hơn, đủ sáng, thấy rõ từng chấm đen trong ô vuông. Thẻ không có mã thì tự ghi từng mục.
        </p>
      )}
      <div className={`${card} p-4 sm:p-5`}>
        <p>Chụp ô vuông nhiều chấm đen trên thẻ, tôi ghi giúp họ tên, ngày sinh và số căn cước.</p>
        <ul className="mt-2 space-y-1 list-disc pl-5 text-ink-soft">
          <li>Thẻ cấp từ tháng 7/2024: mã ở mặt sau.</li>
          <li>Thẻ gắn chip cấp trước đó: mã ở góc trên mặt trước.</li>
        </ul>
        <p className="mt-2 text-ink-soft">Ảnh được đọc ngay trên máy này, không gửi đi đâu.</p>
      </div>
      {hasTouch && (
        <label className={`${buttonPrimary} ${bigButton} ${photoButton}`}>
          <Camera className="w-6 h-6 shrink-0" aria-hidden="true" /> Chụp mã trên thẻ
          <input type="file" accept="image/*" capture="environment" onChange={read} className="sr-only" />
        </label>
      )}
      <label className={`${hasTouch ? buttonSecondary : buttonPrimary} ${bigButton} ${photoButton}`}>
        <ImageIcon className="w-6 h-6 shrink-0" aria-hidden="true" /> Chọn ảnh thẻ có sẵn
        <input type="file" accept="image/*" onChange={read} className="sr-only" />
      </label>
      <button type="button" onClick={() => onDone({ [question.id]: isScanned ? 'xong' : 'tu-nhap' })} className={`${buttonSecondary} ${bigButton}`}>
        <Keyboard className="w-6 h-6 shrink-0" aria-hidden="true" /> {isScanned ? 'Giữ thông tin đã quét' : 'Tự ghi từng mục'}
      </button>
    </div>
  );
};
