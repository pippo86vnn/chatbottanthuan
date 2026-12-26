import { procedureData } from './procedureData';
import { formForProcedure } from './forms';
import { buildSlip, rankProcedures, Slip } from './procedures';
import { TRUNG_TAM } from './trungTam';

// Cuộc gọi trực tiếp với Gemini Live qua proxy của server (/ws/live-voice).
// Prompt, model và công cụ nằm ở AUTHORITATIVE_LIVE_SETUP trong server.ts; client chỉ gửi "setup" rỗng để bắt đầu.

export type CallPhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ended';

export interface CallState {
  phase: CallPhase;
  said: string; // phụ đề: bà con vừa nói
  reply: string; // phụ đề: trợ lý trả lời
  notice: string | null; // lỗi hoặc lý do cuộc gọi kết thúc
  startedAt: number | null;
  slips: Slip[]; // thủ tục đã tra được trong cuộc gọi
}

export const INITIAL_CALL: CallState = { phase: 'connecting', said: '', reply: '', notice: null, startedAt: null, slips: [] };

const MIC_RATE = 16000; // Gemini nhận PCM 16 bit, 16kHz
const SPEAKER_RATE = 24000; // và trả PCM 16 bit, 24kHz
const PLANNED_END_CODE = 4000; // server chủ động kết thúc (đủ 5 phút, lâu không có tiếng) và ghi sẵn lý do cho người dân
const CONNECT_TIMEOUT_MS = 15_000;
const SILENCE_MS = 30_000;
const GOODBYE_MS = 8_000;
const MAX_LOOKUP_RESULTS = 5;
const MIN_COVERAGE = 0.5;

const GOODBYE_PROMPT =
  "HỆ THỐNG: Khách hàng đã im lặng quá 30 giây. Hãy nói: 'Dạ do không nhận được phản hồi, tôi xin phép ngắt kết nối. Xin chào tạm biệt anh chị.' và tuyệt đối không hỏi thêm câu hỏi nào.";

const CALL_FAILED = `Chưa kết nối được trợ lý. Bà con thử gọi lại sau ít phút, hoặc gọi hotline ${TRUNG_TAM.hotline}.`;

/** Lỗi đã có lời giải thích cho người dân */
class CallError extends Error {}

function explain(error: any): string {
  if (error instanceof CallError) return error.message;
  if (error?.name === 'NotAllowedError') {
    return 'Trang chưa được phép dùng micro. Bà con mở cài đặt trang trên trình duyệt, cho phép Micro rồi gọi lại.';
  }
  if (error?.name === 'NotFoundError') return 'Máy này không có micro. Bà con gõ câu hỏi, hoặc gọi hotline của Trung tâm.';
  if (error?.name === 'NotReadableError') return 'Micro đang được ứng dụng khác dùng. Bà con tắt ứng dụng đó rồi gọi lại.';
  return CALL_FAILED;
}

/** Micro thường thu 44,1 hoặc 48kHz: lấy trung bình từng nhóm mẫu để về 16kHz. */
function toPcm16(input: Float32Array, inputRate: number): Uint8Array {
  const ratio = inputRate / MIC_RATE;
  const output = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.min(input.length, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return new Uint8Array(output.buffer);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary);
}

function describe(slip: Slip): string {
  return [
    `Tên: ${slip.name}`,
    slip.documents.length > 0 && `Giấy tờ cần chuẩn bị: ${slip.documents.map((doc, i) => `(${i + 1}) ${doc}`).join('; ')}`,
    slip.submit && `Nơi nộp: ${slip.submit}`,
    slip.duration && `Thời gian giải quyết: ${slip.duration}`,
    slip.fee && `Lệ phí: ${slip.fee}`,
    slip.notes.length > 0 && `Ghi chú: ${slip.notes.join('; ')}`,
    formForProcedure(slip.code) && 'Điền đơn trên máy: có. Bà con nhờ điền đơn thì mời kết thúc cuộc gọi rồi bấm nút "Điền đơn giúp tôi" trên phiếu',
  ].filter(Boolean).join('\n');
}

export class LiveCall {
  private state = INITIAL_CALL;
  private audio: AudioContext | null = null;
  private microphone: MediaStream | null = null;
  private socket: WebSocket | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private playing = new Set<AudioBufferSourceNode>();
  private playUntil = 0;
  private isTurnComplete = true;
  private isNewExchange = true; // câu nói kế tiếp của bà con mở đầu một lượt mới, xóa phụ đề cũ
  private isSayingGoodbye = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private onChange: (state: CallState) => void, private onLevel: (level: number) => void) {}

  /** Phải gọi ngay trong cú bấm của người dùng: iPhone chặn âm thanh nếu tạo AudioContext sau khi chờ. */
  async start() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new CallError('Trình duyệt này không gọi được. Bà con gõ câu hỏi, hoặc gọi hotline của Trung tâm.');
      }
      const AudioContextClass: typeof AudioContext = window.AudioContext ?? (window as any).webkitAudioContext;
      this.audio = new AudioContextClass();
      this.audio.resume().catch(() => {});
      procedureData.get().catch(() => {}); // tải sẵn để lần tra cứu đầu không phải chờ

      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.isOver()) return microphone.getTracks().forEach((track) => track.stop());
      this.microphone = microphone;

      const response = await fetch('/api/voice/session', { method: 'POST' });
      const ticket = await response.json().catch(() => ({}));
      if (this.isOver()) return;
      if (!response.ok || !ticket.token) throw new CallError(ticket.error || CALL_FAILED);

      this.connect(ticket.token);
      this.captureMicrophone();
      // Điện thoại tự khóa màn hình sẽ làm đứt cuộc gọi
      this.wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
      if (this.isOver()) this.wakeLock?.release().catch(() => {});
    } catch (error) {
      if (this.isOver()) return;
      console.error('Không bắt đầu được cuộc gọi:', error);
      this.end(explain(error));
    }
  }

  end(notice: string | null = null) {
    if (this.isOver()) return;
    clearTimeout(this.timer);
    this.stopPlayback();
    this.microphone?.getTracks().forEach((track) => track.stop());
    this.wakeLock?.release().catch(() => {});
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close(1000);
    }
    this.audio?.close().catch(() => {});
    this.update({ phase: 'ended', notice });
  }

  /** Rời màn hình gọi: dọn dẹp và không báo gì về nữa. */
  dispose() {
    this.onChange = () => {};
    this.onLevel = () => {};
    this.end();
  }

  private isOver = () => this.state.phase === 'ended';

  private update(change: Partial<CallState>) {
    this.state = { ...this.state, ...change };
    this.onChange(this.state);
  }

  private send(message: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private connect(token: string) {
    const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${window.location.host}/ws/live-voice?token=${encodeURIComponent(token)}`);
    socket.binaryType = 'arraybuffer'; // đọc ngay, giữ đúng thứ tự các bản tin
    this.socket = socket;
    this.timer = setTimeout(() => this.end(CALL_FAILED), CONNECT_TIMEOUT_MS);

    socket.onopen = () => this.send({ setup: {} });
    socket.onmessage = ({ data }) => this.handle(JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)));
    socket.onclose = ({ code, reason }) => {
      console.warn(`Cuộc gọi đóng: ${code} ${reason}`);
      if (code === PLANNED_END_CODE) this.end(reason);
      else this.end(this.state.startedAt ? `Cuộc gọi bị ngắt giữa chừng. Bà con gọi lại, hoặc gọi hotline ${TRUNG_TAM.hotline}.` : CALL_FAILED);
    };
  }

  private captureMicrophone() {
    const audio = this.audio!;
    // ScriptProcessor đã cũ nhưng chạy trên mọi trình duyệt và không cần tệp worklet riêng
    const processor = audio.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = ({ inputBuffer }) => {
      const input = inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      this.onLevel(this.state.phase === 'listening' ? Math.min(1, Math.sqrt(sum / input.length) * 6) : 0);
      if (this.state.startedAt === null) return;
      this.send({ realtimeInput: { audio: { mimeType: `audio/pcm;rate=${MIC_RATE}`, data: toBase64(toPcm16(input, audio.sampleRate)) } } });
    };
    audio.createMediaStreamSource(this.microphone!).connect(processor);
    processor.connect(audio.destination); // không ghi gì vào đầu ra nên không vọng tiếng
  }

  private handle(message: any) {
    if (this.isOver()) return;

    if (message.setupComplete) {
      this.update({ startedAt: Date.now() });
      this.listen();
    }

    const content = message.serverContent;
    if (content) {
      if (content.interrupted) this.stopPlayback(); // bà con nói chen vào
      if (content.inputTranscription?.text) this.hear(content.inputTranscription.text);
      if (content.outputTranscription?.text) this.update({ reply: this.state.reply + content.outputTranscription.text });
      // Một bản tin có thể gồm nhiều phần
      for (const part of content.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) this.play(part.inlineData.data);
      }
      if (content.turnComplete || content.interrupted) {
        this.isTurnComplete = true;
        this.isNewExchange = true;
        if (this.playing.size === 0) this.listen();
      }
    }

    if (message.toolCall?.functionCalls) this.answerTools(message.toolCall.functionCalls);
  }

  private hear(text: string) {
    this.isSayingGoodbye = false; // bà con lên tiếng lúc trợ lý đang chào thì gọi tiếp
    if (this.isNewExchange) {
      this.isNewExchange = false;
      this.update({ said: '', reply: '' });
    }
    this.update({ said: this.state.said + text });
    if (this.state.phase === 'listening') this.listen(); // đang nói thì tính lại thời gian im lặng
  }

  private listen() {
    if (this.isSayingGoodbye) return this.end('Tôi không nghe thấy bà con nói nên đã kết thúc cuộc gọi.');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sayGoodbye(), SILENCE_MS);
    if (this.state.phase !== 'listening') this.update({ phase: 'listening' });
  }

  private sayGoodbye() {
    this.isSayingGoodbye = true;
    this.send({ clientContent: { turns: [{ role: 'user', parts: [{ text: GOODBYE_PROMPT }] }], turnComplete: true } });
    this.timer = setTimeout(() => this.listen(), GOODBYE_MS); // model không trả lời thì vẫn kết thúc
  }

  private play(base64: string) {
    const audio = this.audio!;
    const bytes = Uint8Array.from(window.atob(base64), (char) => char.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    if (samples.length === 0) return;
    const buffer = audio.createBuffer(1, samples.length, SPEAKER_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 0x8000;

    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.onended = () => {
      this.playing.delete(source);
      if (this.playing.size === 0 && this.isTurnComplete && !this.isOver()) this.listen();
    };
    const startAt = Math.max(audio.currentTime + 0.05, this.playUntil);
    source.start(startAt);
    this.playUntil = startAt + buffer.duration;
    this.playing.add(source);
    this.isTurnComplete = false;

    clearTimeout(this.timer);
    if (this.state.phase !== 'speaking') this.update({ phase: 'speaking' });
  }

  private stopPlayback() {
    this.playing.forEach((source) => {
      source.onended = null;
      source.stop();
    });
    this.playing.clear();
    this.playUntil = 0;
  }

  private async answerTools(calls: { id: string; name: string; args?: { tu_khoa?: string } }[]) {
    clearTimeout(this.timer);
    this.update({ phase: 'thinking' });
    const functionResponses = await Promise.all(
      calls.map(async (call) => ({
        id: call.id,
        name: call.name,
        response: { result: await this.lookUp(call.args?.tu_khoa?.trim() ?? '') },
      }))
    );
    this.send({ toolResponse: { functionResponses } });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.listen(), CONNECT_TIMEOUT_MS); // model không trả lời thì mời bà con hỏi lại
  }

  private async lookUp(keyword: string): Promise<string> {
    const data = await procedureData.get().catch(() => null);
    const matches = data ? rankProcedures(data.procedures, keyword).filter((match) => match.coverage >= MIN_COVERAGE) : [];
    if (matches.length > 0) {
      const slips = matches.slice(0, MAX_LOOKUP_RESULTS).map((match) => buildSlip(match.row, data!.forms));
      if (!this.state.slips.some((slip) => slip.code === slips[0].code)) this.update({ slips: [...this.state.slips, slips[0]] });
      return slips.map(describe).join('\n---\n');
    }

    // Trung tâm chưa có dữ liệu: server tra Google
    try {
      const response = await fetch('/api/voice-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword }),
      });
      const result = await response.json();
      if (result.reply) return result.reply;
    } catch (error) {
      console.warn('Lỗi tra cứu Internet khi gọi thoại:', error);
    }
    return 'Không tìm thấy thủ tục nào khớp với từ khoá này.';
  }
}
