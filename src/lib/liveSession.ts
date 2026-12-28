// Phần chung của mọi cuộc trò chuyện trực tiếp với Gemini Live qua proxy của server (/ws/live-voice):
// kết nối, micro, loa, phụ đề, tới lượt ai nói. Cuộc gọi hỏi đáp (liveCall.ts) và trò chuyện điền đơn (useInterview.ts) dựng trên phần này.
// Prompt, model và công cụ nằm ở AUTHORITATIVE_LIVE_SETUPS trong server.ts; client chỉ gửi "setup" rỗng để bắt đầu.

export type SessionPhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ended';

export interface SessionState {
  phase: SessionPhase;
  said: string; // phụ đề: bà con vừa nói
  reply: string; // phụ đề: trợ lý trả lời
  notice: string | null; // lỗi hoặc lý do cuộc trò chuyện kết thúc
  startedAt: number | null;
}

export const INITIAL_SESSION: SessionState = { phase: 'connecting', said: '', reply: '', notice: null, startedAt: null };

export interface SessionOptions {
  /** Server chọn prompt và công cụ theo mục đích này */
  purpose: 'hoi-dap' | 'dien-don';
  /** Việc bà con làm được khi không trò chuyện được, vd "gõ câu hỏi" */
  instead: string;
  /** Lời nhắn cho trợ lý ngay khi nối được, để trợ lý nói trước. Bỏ trống là chờ bà con nói. */
  opening?: () => string;
  onTool: (name: string, args: Record<string, unknown>) => object | Promise<object>;
  /** Trợ lý nói xong mà bà con im lặng chừng này */
  silenceMs: number;
  onSilence: () => void;
  /** Bà con lên tiếng. said: phụ đề của lượt đang nói, tới lúc này */
  onSpeech?: (said: string) => void;
  /** Bà con đáp hai lượt liền mà trợ lý chỉ hỏi lại, không gọi công cụ nào */
  onStuck?: () => void;
  onChange: (state: SessionState) => void;
  /** Tiếng nói to nhỏ (0 đến 1), cho hình sóng âm */
  onLevel: (level: number) => void;
}

const MIC_RATE = 16000; // Gemini nhận PCM 16 bit, 16kHz
const SPEAKER_RATE = 24000; // và trả PCM 16 bit, 24kHz
const PLANNED_END_CODE = 4000; // server chủ động kết thúc (đủ 5 phút, lâu không có tiếng) và ghi sẵn lý do cho người dân
const REPLY_TIMEOUT_MS = 15_000;
const LAST_WORDS_MS = 8_000;
const NEAR_LIMIT_MS = 35_000;
const RETRY_MS = 1500;

/** Lỗi đã có lời giải thích cho người dân */
class SessionError extends Error {}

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

/** Phụ đề do máy nghe lại nên thỉnh thoảng lọt chữ Hán, chữ Thái hay gạch ngang giữa câu tiếng Việt: bỏ đi cho dễ đọc. */
const onlyVietnamese = (text: string) => text.replace(/[\u0400-\u1cff\u2014\u3000-\ud7af\uf900-\ufaff]+/g, '');

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary);
}

const openMicrophone = () =>
  navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
const closeMicrophone = (microphone: MediaStream | null) => microphone?.getTracks().forEach((track) => track.stop());

/** Trình duyệt cũ, hoặc trình duyệt nằm trong ứng dụng khác, thì không trò chuyện được. */
export const canTalk = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

function openAudio(): AudioContext {
  const AudioContextClass: typeof AudioContext = window.AudioContext ?? (window as any).webkitAudioContext;
  const audio = new AudioContextClass();
  audio.resume().catch(() => {});
  return audio;
}

let prepared: AudioContext | null = null;
let preparedAt = -Infinity;

/** Gọi ngay trong cú bấm mở màn hình trò chuyện: iPhone chặn âm thanh nếu tạo AudioContext sau khi đã chuyển trang. */
export function prepareAudio() {
  prepared?.close().catch(() => {});
  prepared = openAudio();
  preparedAt = Date.now();
}

/** Màn hình vừa mở vì bà con bấm nút trò chuyện, chứ không phải do tải lại trang hay bấm Quay lại. */
export const wasJustTapped = () => Date.now() - preparedAt < 3000;

export class LiveSession {
  private state = INITIAL_SESSION;
  private audio: AudioContext | null = null;
  private microphone: MediaStream | null = null;
  private recorder: ScriptProcessorNode | null = null;
  private socket: WebSocket | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private playing = new Set<AudioBufferSourceNode>();
  private playUntil = 0;
  private limitAt = Infinity;
  private isMuted = false;
  private isTurnComplete = true;
  /** Trợ lý đang nói dở mà màn hình vừa đổi (xem tell). talking: bỏ phần còn lại của lượt cũ. closing: lượt cũ sắp báo xong, đừng nhầm với lượt mới. */
  private oldTurn: 'none' | 'talking' | 'closing' = 'none';
  private isSaidOld = true; // phụ đề đang hiện là của lượt trước, có lời mới thì thay
  private isReplyOld = true;
  private hasHeard = false; // bà con đã nói gì đó mà trợ lý chưa đáp
  private repeats = 0; // số lượt liền trợ lý nghe xong chỉ hỏi lại
  private farewell: string | null = null; // đang nói lời cuối, nói xong thì kết thúc với lời báo này
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private options: SessionOptions) {}

  async start() {
    try {
      if (!canTalk) throw new SessionError(`Trình duyệt này không trò chuyện được. Vui lòng ${this.options.instead}.`);
      this.audio = prepared ?? openAudio();
      prepared = null;
      document.addEventListener('visibilitychange', this.wake);

      const microphone = await openMicrophone();
      if (this.isOver()) return closeMicrophone(microphone);
      this.microphone = microphone;

      let response = await this.requestTicket();
      if (response.status === 429) {
        // Bà con vừa tạm dừng rồi nói tiếp ngay: cuộc trước có khi chưa đóng hẳn trên server
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        if (this.isOver()) return;
        response = await this.requestTicket();
      }
      const ticket = await response.json().catch(() => ({}));
      if (this.isOver()) return;
      if (!response.ok || !ticket.token) throw new SessionError(ticket.error || this.failure());

      this.connect(ticket.token, ticket.maxDurationSeconds);
      this.captureMicrophone();
      // Điện thoại tự khóa màn hình sẽ làm đứt cuộc trò chuyện
      this.wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
      if (this.isOver()) this.wakeLock?.release().catch(() => {});
    } catch (error) {
      if (this.isOver()) return;
      console.error('Không bắt đầu được cuộc trò chuyện:', error);
      this.end(this.explain(error));
    }
  }

  end(notice: string | null = null) {
    if (this.isOver()) return;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.wake);
    this.stopPlayback();
    closeMicrophone(this.microphone);
    this.wakeLock?.release().catch(() => {});
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close(1000);
    }
    this.audio?.close().catch(() => {});
    this.options.onLevel(0);
    this.update({ phase: 'ended', notice });
  }

  /** Rời màn hình trò chuyện: dọn dẹp và không báo gì về nữa. */
  dispose() {
    this.options = { ...this.options, onChange: () => {}, onLevel: () => {} };
    this.end();
  }

  isOver = () => this.state.phase === 'ended';

  /** Sắp hết thời lượng một cuộc gọi: nên dừng ở chỗ trọn câu, đừng để server cắt ngang. */
  isNearLimit = () => Date.now() > this.limitAt - NEAR_LIMIT_MS;

  /** Tắt micro mà vẫn giữ cuộc trò chuyện, lúc bà con bấm số căn cước hay mở ứng dụng khác. */
  mute(isMuted: boolean) {
    if (this.isMuted === isMuted) return;
    this.isMuted = isMuted;
    if (this.state.phase === 'listening') this.listen();
  }

  /** Báo cho trợ lý một việc không phải lời bà con nói. Trợ lý đang nói dở thì dừng để làm theo. */
  tell(text: string) {
    if (this.isOver()) return;
    this.oldTurn = this.isTurnComplete ? 'none' : 'talking';
    this.isSaidOld = this.isReplyOld = true;
    this.hasHeard = false;
    this.repeats = 0;
    this.stopPlayback();
    this.send({ clientContent: { turns: [{ role: 'user', parts: [{ text: `HỆ THỐNG: ${text}` }] }], turnComplete: true } });
    this.awaitReply();
  }

  /** Ngừng lời trợ lý đang nói dở mà không nhắn gì: bà con vừa mở ô để tự gõ. */
  hush() {
    if (this.isOver()) return;
    if (!this.isTurnComplete) this.oldTurn = 'talking';
    this.stopPlayback();
    this.listen();
  }

  /** Để trợ lý nói nốt lời cuối rồi mới kết thúc. */
  endAfterReply(notice: string | null = null) {
    this.farewell = notice ?? '';
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.listen(), LAST_WORDS_MS); // trợ lý không nói gì thì vẫn kết thúc
  }

  /** Bà con lên tiếng lúc trợ lý đang chào thì trò chuyện tiếp. */
  keepGoing() {
    this.farewell = null;
  }

  private failure = () => `Chưa kết nối được trợ lý. Vui lòng thử lại sau ít phút, hoặc ${this.options.instead}.`;

  private explain(error: any): string {
    if (error instanceof SessionError) return error.message;
    if (error?.name === 'NotAllowedError') {
      return `Trang chưa được phép dùng micro. Vui lòng mở cài đặt trang trên trình duyệt, cho phép Micro rồi thử lại, hoặc ${this.options.instead}.`;
    }
    if (error?.name === 'NotFoundError') return `Máy này không có micro. Vui lòng ${this.options.instead}.`;
    if (error?.name === 'NotReadableError') return 'Micro đang được ứng dụng khác dùng. Vui lòng tắt ứng dụng đó rồi thử lại.';
    return this.failure();
  }

  private update(change: Partial<SessionState>) {
    this.state = { ...this.state, ...change };
    this.options.onChange(this.state);
  }

  private requestTicket = () =>
    fetch('/api/voice/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ muc_dich: this.options.purpose }),
    });

  /** Quay lại từ máy ảnh hoặc ứng dụng khác: điện thoại tạm ngưng âm thanh, có khi cắt hẳn micro. */
  private wake = async () => {
    if (document.visibilityState === 'hidden' || !this.recorder) return;
    this.audio!.resume().catch(() => {});
    if (this.microphone!.getAudioTracks().some((track) => track.readyState === 'live')) return;
    const microphone = await openMicrophone().catch(() => null);
    if (this.isOver() || !microphone) return closeMicrophone(microphone);
    this.microphone = microphone;
    this.audio!.createMediaStreamSource(microphone).connect(this.recorder);
  };

  private send(message: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private connect(token: string, maxDurationSeconds = 300) {
    const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${window.location.host}/ws/live-voice?token=${encodeURIComponent(token)}`);
    socket.binaryType = 'arraybuffer'; // đọc ngay, giữ đúng thứ tự các bản tin
    this.socket = socket;
    this.limitAt = Date.now() + maxDurationSeconds * 1000;
    this.timer = setTimeout(() => this.end(this.failure()), REPLY_TIMEOUT_MS);

    socket.onopen = () => this.send({ setup: {} });
    socket.onmessage = ({ data }) => this.handle(JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)));
    socket.onclose = ({ code, reason }) => {
      console.warn(`Cuộc trò chuyện đóng: ${code} ${reason}`);
      if (code === PLANNED_END_CODE) this.end(reason);
      else this.end(this.state.startedAt ? `Cuộc trò chuyện bị ngắt giữa chừng. Vui lòng thử lại, hoặc ${this.options.instead}.` : this.failure());
    };
  }

  private captureMicrophone() {
    const audio = this.audio!;
    // ScriptProcessor đã cũ nhưng chạy trên mọi trình duyệt và không cần tệp worklet riêng
    const recorder = audio.createScriptProcessor(4096, 1, 1);
    recorder.onaudioprocess = ({ inputBuffer }) => {
      const input = inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      this.options.onLevel(this.state.phase === 'listening' && !this.isMuted ? Math.min(1, Math.sqrt(sum / input.length) * 6) : 0);
      if (this.state.startedAt === null) return;
      const pcm = toPcm16(input, audio.sampleRate);
      if (this.isMuted) pcm.fill(0); // gửi khoảng lặng thay cho tiếng nói, để cuộc trò chuyện không bị ngắt
      this.send({ realtimeInput: { audio: { mimeType: `audio/pcm;rate=${MIC_RATE}`, data: toBase64(pcm) } } });
    };
    audio.createMediaStreamSource(this.microphone!).connect(recorder);
    recorder.connect(audio.destination); // không ghi gì vào đầu ra nên không vọng tiếng
    this.recorder = recorder;
  }

  private handle(message: any) {
    if (this.isOver()) return;

    if (message.setupComplete) {
      this.update({ startedAt: Date.now() });
      if (this.options.opening) this.tell(this.options.opening());
      else this.listen();
    }

    const content = message.serverContent;
    if (content) {
      if (content.interrupted) this.stopPlayback(); // bà con nói chen vào
      if (content.inputTranscription?.text) this.hear(content.inputTranscription.text);
      if (this.oldTurn !== 'talking') {
        if (content.outputTranscription?.text) this.caption(content.outputTranscription.text);
        // Một bản tin có thể gồm nhiều phần
        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) this.play(part.inlineData.data);
        }
      }
      if (content.turnComplete || content.interrupted) this.finishTurn(Boolean(content.turnComplete));
    }

    if (message.toolCall?.functionCalls) this.answerTools(message.toolCall.functionCalls);
  }

  /** Bị ngắt lời thì Gemini báo "interrupted" rồi mới báo "turnComplete". */
  private finishTurn(isComplete: boolean) {
    this.isTurnComplete = true;
    if (this.oldTurn !== 'none') {
      this.oldTurn = isComplete ? 'none' : 'closing'; // còn chờ câu trả lời cho lời nhắn vừa gửi
      return;
    }
    // Trợ lý chưa nói gì (vừa gọi công cụ) thì lượt này chưa xong, giữ lại phụ đề của bà con
    if (!this.isReplyOld) {
      this.isSaidOld = this.isReplyOld = true;
      if (this.hasHeard && this.state.reply.includes('?')) this.repeats++;
      this.hasHeard = false;
    }
    if (this.playing.size === 0) this.listen();
  }

  private hear(text: string) {
    this.hasHeard = true;
    if (this.isSaidOld) {
      this.isSaidOld = false;
      this.update({ said: '', reply: this.isReplyOld ? '' : this.state.reply });
    }
    this.update({ said: this.state.said + onlyVietnamese(text) });
    this.options.onSpeech?.(this.state.said);
    if (this.state.phase === 'listening') this.listen(); // đang nói thì tính lại thời gian im lặng
  }

  private caption(text: string) {
    this.oldTurn = 'none';
    if (this.isReplyOld) {
      this.isReplyOld = false;
      this.update({ reply: '', said: this.isSaidOld ? '' : this.state.said });
    }
    this.update({ reply: this.state.reply + onlyVietnamese(text) });
  }

  private listen() {
    if (this.farewell !== null) return this.end(this.farewell || null);
    if (this.repeats >= 2 && this.options.onStuck) {
      this.repeats = 0;
      return this.options.onStuck();
    }
    clearTimeout(this.timer);
    if (!this.isMuted) this.timer = setTimeout(() => this.options.onSilence(), this.options.silenceMs);
    if (this.state.phase !== 'listening') this.update({ phase: 'listening' });
  }

  private awaitReply() {
    clearTimeout(this.timer);
    this.update({ phase: 'thinking' });
    this.timer = setTimeout(() => this.listen(), REPLY_TIMEOUT_MS); // trợ lý không trả lời thì mời bà con nói lại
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
    this.oldTurn = 'none';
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

  private async answerTools(calls: { id: string; name: string; args?: Record<string, unknown> }[]) {
    clearTimeout(this.timer);
    this.hasHeard = false;
    this.repeats = 0;
    this.update({ phase: 'thinking' });
    const functionResponses = [];
    for (const { id, name, args } of calls) functionResponses.push({ id, name, response: await this.options.onTool(name, args ?? {}) });
    if (this.isOver()) return;
    this.send({ toolResponse: { functionResponses } });
    if (this.farewell === null) this.awaitReply();
  }
}
