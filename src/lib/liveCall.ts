import { formForProcedure } from './forms';
import { LiveSession, SessionState } from './liveSession';
import { procedureData } from './procedureData';
import { Slip } from './procedures';
import { TRUNG_TAM } from './trungTam';
import { lookUpProcedure } from './voiceLookup';
import { Address } from './xungHo';

const GOODBYE_PROMPT =
  "Người dân đã im lặng quá 30 giây. Hãy nói: 'Dạ do không nhận được phản hồi, tôi xin phép ngắt kết nối. Xin chào tạm biệt.' và tuyệt đối không hỏi thêm câu hỏi nào.";

interface CallHandlers {
  onChange: (state: SessionState) => void;
  onLevel: (level: number) => void;
  /** Trợ lý vừa tra được một thủ tục */
  onSlip: (slip: Slip) => void;
}

/** Cuộc gọi hỏi đáp: trợ lý tra thủ tục trong lúc nói, kết thúc thì màn hình hiện phiếu hướng dẫn. */
export function createCall({ onChange, onLevel, onSlip }: CallHandlers): LiveSession {
  procedureData.get().catch(() => {}); // tải sẵn để lần tra cứu đầu không phải chờ
  const address = new Address();
  const session: LiveSession = new LiveSession({
    purpose: 'hoi-dap',
    instead: `gõ câu hỏi, hoặc gọi hotline ${TRUNG_TAM.hotline}`,
    silenceMs: 30_000,
    onChange,
    onLevel,
    onSpeech: (said) => {
      session.keepGoing();
      address.hear(said);
    },
    onSilence: () => {
      session.tell(GOODBYE_PROMPT);
      session.endAfterReply('Tôi không nghe thấy tiếng nói nên đã kết thúc cuộc gọi.');
    },
    onTool: async (_, { tu_khoa }) => {
      const result = await lookUpProcedure(
        String(tu_khoa ?? '').trim(),
        (slip) => (formForProcedure(slip.code) ? 'Người dân nhờ điền đơn thì mời bấm nút "Điền đơn này" đang hiện trên màn hình.' : ''),
        onSlip
      );
      address.settle();
      return { ...(address.note && { cach_goi: address.note }), result };
    },
  });
  return session;
}
