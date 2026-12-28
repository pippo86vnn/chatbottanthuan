import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowUp, Camera, FileText, Headset, Mic, RotateCcw, Square, SquarePen, X } from 'lucide-react';
import { getSessionId } from '../config';
import { ChatImage, prepareImage } from '../lib/image';
import { isKiosk } from '../lib/kiosk';
import { Slip } from '../lib/procedures';
import { CACH_GOI, TRUNG_TAM } from '../lib/trungTam';
import { useVoiceChat } from '../hooks/useVoiceChat';
import { AnswerRating } from './AnswerRating';
import { AnswerText } from './AnswerText';
import { ContactCard } from './ContactInfo';
import { FormFillBanner } from './FormFillBanner';
import { HomeTopics } from './HomeTopics';
import { LiveVoiceCall } from './LiveVoiceCall';
import { NewsList } from './NewsList';
import { ProcedureSlip } from './ProcedureSlip';
import { buttonPrimary, buttonSecondary, card, iconButton } from './ui';

/** Một lượt: câu hỏi của bà con và câu trả lời. */
interface Turn {
  id: number;
  question: string;
  image?: ChatImage;
  status: 'loading' | 'done' | 'error';
  reply: string; // câu trả lời, hoặc lời báo lỗi
  slip?: Slip;
  logId?: string | number; // id dòng nhật ký server đã ghi, dùng để đánh giá
  isLocal?: boolean; // phiếu mở từ mục Thủ tục hoặc sau cuộc gọi: không phải lượt hỏi, không gửi lên server
}

export interface ChatHandle {
  ask: (question: string) => void;
  showSlip: (slip: Slip) => void;
}

const SLOW_ANSWER_MS = 9000;

const slipElementId = (turnId: number) => `phieu-${turnId}`;

const Thinking: React.FC = () => {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_ANSWER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <p role="status" data-busy className="flex items-center gap-3 text-ink-soft">
      <span className="flex gap-1 shrink-0" aria-hidden="true">
        <span className="w-2 h-2 rounded-full bg-admin-600 animate-bounce" />
        <span className="w-2 h-2 rounded-full bg-admin-600 animate-bounce [animation-delay:0.2s]" />
        <span className="w-2 h-2 rounded-full bg-admin-600 animate-bounce [animation-delay:0.4s]" />
      </span>
      {isSlow ? 'Câu này cần tra cứu thêm, xin chờ tôi chút nữa…' : 'Đang tra cứu, xin chờ một chút…'}
    </p>
  );
};

async function requestAnswer(turn: Turn, previous: Turn[]): Promise<Partial<Turn>> {
  const history = previous
    .filter((item) => item.status === 'done' && !item.isLocal)
    .flatMap((item) => [
      { role: 'user', content: item.question || '[Đã gửi ảnh giấy tờ]' },
      { role: 'assistant', content: item.reply },
    ]);
  // Phiếu gần nhất cho server biết "lệ phí bao nhiêu?" là đang hỏi về thủ tục nào
  const lastSlip = previous.filter((item) => item.slip).pop()?.slip;

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [...history, { role: 'user', content: turn.question }],
        image: turn.image,
        ma_thu_tuc: lastSlip?.code,
        session_id: getSessionId(),
      }),
    });
    const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
    const data = isJson ? await response.json() : {};
    if (response.ok && data.reply) {
      return { status: 'done', reply: data.reply, slip: data.slip ?? undefined, logId: data.logId ?? undefined };
    }
    // Server đã trả thông báo tiếng Việt đầy đủ (quá tải, ảnh quá lớn...): hiển thị nguyên văn
    if (data.error) return { status: 'error', reply: data.error };
    return { status: 'error', reply: `Máy chủ đang bận nên tôi chưa trả lời được. Vui lòng thử lại sau ít phút, hoặc gọi hotline ${TRUNG_TAM.hotline}.` };
  } catch (err) {
    console.error('Lỗi gửi câu hỏi:', err);
    return { status: 'error', reply: `Chưa kết nối được. Vui lòng kiểm tra lại mạng rồi thử lại, hoặc gọi hotline ${TRUNG_TAM.hotline}.` };
  }
}

interface ChatAssistantProps {
  isVisible: boolean;
  ref?: React.Ref<ChatHandle>;
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({ isVisible, ref }) => {
  const [turns, setTurns] = useState<Turn[]>([]); // chưa có lượt nào thì hiện trang chủ
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<(ChatImage & { name: string }) | null>(null);
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const [isCalling, setIsCalling] = useState(false);

  const nextId = useRef(1);
  const mustScroll = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastTurnRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { isSupported: canDictate, voiceError, isRecording, transcript, finalTranscript, startRecording, stopRecording } = useVoiceChat();

  const lastTurn = turns[turns.length - 1];
  const isLoading = turns.some((turn) => turn.status === 'loading');
  const isHome = turns.length === 0;

  const submit = async (turn: Turn, previous: Turn[]) => {
    mustScroll.current = true;
    const result = await requestAnswer(turn, previous);
    mustScroll.current = true;
    // Bà con đã bấm "Hỏi việc khác" thì lượt này không còn trong danh sách, bỏ qua kết quả
    setTurns((prev) => prev.map((item) => (item.id === turn.id ? { ...item, ...result } : item)));
  };

  const ask = (text: string, image?: ChatImage) => {
    const question = text.trim();
    if (!question && !image) return;
    const turn: Turn = { id: nextId.current++, question, image, status: 'loading', reply: '' };
    setTurns((prev) => [...prev, turn]);
    submit(turn, turns);
  };

  const retry = (turn: Turn) => {
    if (isLoading) return;
    setTurns((prev) => prev.map((item) => (item.id === turn.id ? { ...item, status: 'loading', reply: '' } : item)));
    submit(turn, turns.filter((item) => item.id < turn.id));
  };

  const addSlips = (slips: Slip[], reply: string) => {
    mustScroll.current = true;
    const newTurns = slips.map<Turn>((slip) => ({ id: nextId.current++, question: '', status: 'done', reply, slip, isLocal: true }));
    setTurns((prev) => [...prev, ...newTurns]);
  };

  useImperativeHandle(ref, () => ({
    ask: (question) => ask(question),
    showSlip: (slip) => {
      if (lastTurn?.slip?.code === slip.code) mustScroll.current = true;
      else addSlips([slip], `${CACH_GOI} muốn hỏi thêm điều gì về thủ tục này?`);
    },
  }));

  const sendComposer = (text: string) => {
    if (!text.trim() && !attachedImage) {
      inputRef.current?.focus();
      return;
    }
    if (isLoading) return; // chữ vẫn nằm trong ô, chờ câu trước trả lời xong rồi gửi
    ask(text, attachedImage ? { data: attachedImage.data, mimeType: attachedImage.mimeType } : undefined);
    setInput('');
    setAttachedImage(null);
  };

  const startOver = () => {
    setTurns([]);
    setInput('');
    setAttachedImage(null);
    setImageNotice(null);
  };

  // Chữ hiện dần khi đang đọc câu hỏi, đọc xong thì tự gửi
  useEffect(() => {
    if (transcript) setInput(transcript);
  }, [transcript]);
  useEffect(() => {
    if (finalTranscript) sendComposer(finalTranscript);
  }, [finalTranscript]);

  // Chỉ cuộn khung trò chuyện; scrollIntoView cuộn cả trang, làm mất đầu trang khi bàn phím điện thoại đang mở
  const scrollToTop = (element: HTMLElement | null) => {
    if (element) scrollRef.current?.scrollTo({ top: element.offsetTop - 16 });
  };

  // Đưa câu hỏi vừa gửi lên đầu khung, để bà con đọc câu trả lời từ dòng đầu tiên
  useEffect(() => {
    if (!isVisible || !mustScroll.current) return;
    mustScroll.current = false;
    scrollToTop(lastTurnRef.current);
  }, [turns, isVisible]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // cho phép chọn lại cùng một ảnh
    if (!file) return;
    setImageNotice(null);
    const image = await prepareImage(file);
    if (image) setAttachedImage({ ...image, name: file.name });
    else setImageNotice('Không đọc được ảnh này. Vui lòng chụp lại hoặc chọn ảnh định dạng JPG/PNG.');
  };

  const notice = imageNotice || voiceError;
  const DictationIcon = isRecording ? Square : Mic;

  // Ô hỏi dùng chung cho trang chủ và cuộc trò chuyện
  const composer = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!isRecording) sendComposer(input);
      }}
    >
      {attachedImage && (
        <div className="mb-2 flex items-center gap-2 bg-admin-50 rounded-lg pl-3 text-admin-900">
          <FileText className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="truncate flex-1 text-sm font-medium">Đã chọn ảnh {attachedImage.name}</span>
          <button type="button" onClick={() => setAttachedImage(null)} aria-label="Bỏ ảnh đã chọn" className={iconButton}>
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className={`flex items-center gap-1 bg-white text-ink border-2 ${isHome ? 'border-white' : 'border-admin-500'} rounded-xl p-1 focus-within:border-admin-700 focus-within:ring-4 focus-within:ring-admin-100`}>
        {/* Kiosk không có ảnh của bà con, và không được mở hộp chọn tệp của máy */}
        {!isKiosk && (
          <button type="button" onClick={() => fileInputRef.current?.click()} aria-label="Chụp hoặc chọn ảnh giấy tờ" title="Chụp hoặc chọn ảnh giấy tờ" className={iconButton}>
            <Camera className="w-6 h-6" aria-hidden="true" />
          </button>
        )}
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          readOnly={isRecording}
          maxLength={2000}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Câu hỏi về thủ tục hành chính"
          placeholder={isRecording ? 'Đang nghe…' : isHome ? 'VD: làm khai sinh' : 'Hỏi tiếp'}
          className="flex-1 min-w-0 min-h-11 px-1.5 text-base bg-transparent outline-none placeholder:text-gray-500"
        />
        {!isHome && canDictate && (
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            aria-label={isRecording ? 'Nói xong' : 'Đọc câu hỏi'}
            title={isRecording ? 'Nói xong' : 'Đọc câu hỏi'}
            className={`${iconButton} ${isRecording ? 'bg-alert text-white hover:bg-alert animate-pulse' : ''}`}
          >
            <DictationIcon className="w-6 h-6" aria-hidden="true" />
          </button>
        )}
        <button
          type="submit"
          aria-label="Gửi câu hỏi"
          title="Gửi câu hỏi"
          aria-disabled={isLoading || isRecording}
          className="grid place-items-center min-w-11 min-h-11 rounded-lg shrink-0 bg-admin-700 text-white hover:bg-admin-800 aria-disabled:bg-gray-400"
        >
          <ArrowUp className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {notice && <p role="alert" className="mt-2 px-3 py-2 rounded-lg bg-white text-sm font-medium text-alert">{notice}</p>}
    </form>
  );

  const voiceButton = 'flex items-center justify-center gap-2 min-h-13 px-3 py-2 rounded-lg font-semibold leading-tight';
  const goldButton = `${voiceButton} bg-gold text-ink hover:bg-gold/80`;

  const home = (
    <div className="relative flex-1 min-h-0 overflow-y-auto">
      <section className="bg-admin-500">
        <div className="max-w-5xl mx-auto px-4 pt-6 pb-5 lg:pt-9 lg:pb-8">
          {/* Chữ trắng trên cam đất chỉ đủ rõ khi to và đậm (từ 1.17rem), đừng thu nhỏ hai dòng này */}
          <h1 className="text-[1.6rem] sm:text-3xl font-bold leading-tight tracking-tight text-balance text-white"><span className="whitespace-nowrap">{CACH_GOI}</span> cần làm thủ tục gì?</h1>
          <p className="mt-1.5 mb-4 text-[1.2rem] font-bold leading-snug text-white">Trợ lý AI chỉ rõ giấy tờ, thời gian, lệ phí và nơi nộp.</p>
          {composer}
          <div className="grid gap-2 mt-2.5 grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
            {canDictate && (
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                className={isRecording ? `${voiceButton} bg-alert text-white hover:bg-red-900` : goldButton}
              >
                <DictationIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
                {isRecording ? 'Nói xong' : 'Đọc câu hỏi'}
              </button>
            )}
            <button type="button" onClick={() => setIsCalling(true)} className={goldButton}>
              <Headset className="w-6 h-6 shrink-0" aria-hidden="true" />
              Gọi Trợ lý AI
            </button>
          </div>
        </div>
      </section>

      <div className={`max-w-5xl mx-auto px-4 pt-3.5 pb-6 lg:pt-6 lg:pb-10 grid grid-cols-[minmax(0,1fr)] gap-8 ${isKiosk ? '' : 'lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_1fr] lg:gap-x-12'}`}>
        <div>
          <p className="mb-6 text-sm text-ink-soft">
            Không nhập số CCCD, số tài khoản. {!isKiosk && 'Khi gửi ảnh giấy tờ, hãy che thông tin không cần thiết. '}Nội dung được lưu để cải thiện hỗ trợ.
          </p>
          <div className="mb-7"><FormFillBanner /></div>
          <HomeTopics />
        </div>

        {!isKiosk && (
          // Điện thoại đã có mục Liên hệ ở thanh dưới, chỉ màn hình rộng mới còn chỗ cho khung này
          <aside className="hidden lg:block lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <ContactCard title="Đến trực tiếp" />
          </aside>
        )}
        <NewsList />
      </div>
    </div>
  );

  const renderAnswer = (turn: Turn) => {
    if (turn.status === 'loading') return <Thinking />;

    if (turn.status === 'error') {
      return (
        <div role="alert" className={`${card} px-4 py-3.5 sm:px-5 sm:py-4`}>
          <p className="mb-3 wrap-anywhere">{turn.reply}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => retry(turn)} disabled={isLoading} className={buttonPrimary}>
              <RotateCcw className="w-5 h-5" aria-hidden="true" /> Thử lại
            </button>
            <a href={TRUNG_TAM.hotlineTel} className={buttonSecondary}>Gọi hotline</a>
          </div>
        </div>
      );
    }

    // Hỏi tiếp về cùng một thủ tục thì chỉ dẫn lại phiếu ở trên, không lặp lại cả phiếu
    const shownBefore = turn.slip && turns.find((item) => item.id < turn.id && item.slip?.code === turn.slip!.code);

    return (
      <div className="space-y-3">
        <div className={`${card} px-4 py-3.5 sm:px-5 sm:py-4 leading-relaxed`}>
          <span className="sr-only">Trợ lý trả lời: </span>
          <AnswerText text={turn.reply} />
          {shownBefore && (
            <button
              type="button"
              onClick={() => scrollToTop(document.getElementById(slipElementId(shownBefore.id)))}
              className="mt-1 min-h-11 text-left font-medium text-admin-700 underline underline-offset-4"
            >
              Xem lại phiếu: {turn.slip!.name}
            </button>
          )}
        </div>
        {turn.slip && !shownBefore && (
          <div id={slipElementId(turn.id)}>
            <ProcedureSlip slip={turn.slip} />
          </div>
        )}
        {turn === lastTurn && turn.logId !== undefined && <AnswerRating logId={turn.logId} />}
      </div>
    );
  };

  const conversation = (
    <>
      <div className="shrink-0 bg-paper border-b border-line">
        <div className="max-w-3xl mx-auto px-2 sm:px-4 flex justify-between text-admin-800 font-medium">
          <button type="button" onClick={startOver} className="flex items-center gap-2 min-h-11 px-2 rounded-lg hover:bg-admin-50">
            <SquarePen className="w-5 h-5" aria-hidden="true" /> Hỏi việc khác
          </button>
          <button type="button" onClick={() => setIsCalling(true)} className="flex items-center gap-2 min-h-11 px-2 rounded-lg hover:bg-admin-50">
            <Headset className="w-5 h-5" aria-hidden="true" /> Gọi Trợ lý AI
          </button>
        </div>
      </div>

      {/* relative ở mọi khung cuộn: giữ chữ ẩn (sr-only) nằm trong khung, không thì cả trang dài ra và cuộn được */}
      <div ref={scrollRef} tabIndex={0} role="region" aria-label="Cuộc trò chuyện" className="relative flex-1 min-h-0 overflow-y-auto scroll-smooth motion-reduce:scroll-auto -outline-offset-4">
        <div className="max-w-3xl mx-auto px-4 py-5 space-y-7">
          {turns.map((turn) => (
            <div key={turn.id} ref={turn === lastTurn ? lastTurnRef : undefined} className="space-y-4">
              {!turn.isLocal && (
                <div className="ml-auto w-fit max-w-[85%] bg-admin-700 text-white px-4 py-2.5 rounded-2xl rounded-br-sm">
                  <span className="sr-only">Câu hỏi: </span>
                  {turn.image && (
                    <img src={`data:${turn.image.mimeType};base64,${turn.image.data}`} alt="Ảnh giấy tờ đã gửi" className="max-h-48 rounded-lg object-contain my-1.5" />
                  )}
                  <span className="whitespace-pre-wrap wrap-anywhere">{turn.question}</span>
                </div>
              )}
              {renderAnswer(turn)}
            </div>
          ))}
        </div>
      </div>

      <div className="sr-only" aria-live="polite">{lastTurn?.status === 'done' ? lastTurn.reply : ''}</div>

      <div className="shrink-0 bg-white border-t border-line">
        <div className="max-w-3xl mx-auto px-4 py-2.5">
          {composer}
          <p className="mt-1.5 text-xs text-ink-soft">Không nhập số CCCD, số tài khoản. {!isKiosk && 'Che thông tin không cần thiết trên ảnh.'}</p>
        </div>
      </div>
    </>
  );

  return (
    <>
      <div className={isVisible ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
        <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
        {isHome ? home : conversation}
      </div>
      {/* Để ngoài khung có thể ẩn: đang gọi mà bấm Quay lại thì cuộc gọi vẫn còn để kết thúc */}
      {isCalling && (
        <LiveVoiceCall
          onClose={(slips) => {
            setIsCalling(false);
            if (slips.length > 0) addSlips(slips, 'Đây là phiếu hướng dẫn của thủ tục vừa hỏi trong cuộc gọi.');
          }}
        />
      )}
    </>
  );
};
