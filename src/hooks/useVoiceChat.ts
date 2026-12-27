import { useEffect, useRef, useState } from 'react';
import { canListen, listen, Listening, MIC_PROBLEMS } from '../lib/listener';

/** Bấm để nói một câu: chữ hiện dần (transcript), nói xong thì có câu hoàn chỉnh (finalTranscript). */
export function useVoiceChat(typeInstead = 'gõ câu hỏi') {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const current = useRef<Listening | null>(null);

  useEffect(() => () => current.current?.cancel(), []);

  const startRecording = async () => {
    if (current.current) return;
    setTranscript('');
    setFinalTranscript('');
    setVoiceError(null);
    setIsRecording(true);
    const listening = listen({ onText: setTranscript });
    current.current = listening;
    const { texts, problem } = await listening.done;
    if (current.current !== listening) return;
    current.current = null;
    setIsRecording(false);
    if (texts.length > 0) setFinalTranscript(texts[0]);
    else setVoiceError(problem ? `${MIC_PROBLEMS[problem]} Bà con ${typeInstead} giúp tôi.` : 'Chưa nghe rõ. Bấm micro rồi nói lại gần máy hơn.');
  };

  /** Dừng nghe: phần đã nghe được coi như câu hoàn chỉnh. */
  const stopRecording = () => current.current?.finish();

  return { isSupported: canListen, voiceError, isRecording, transcript, finalTranscript, startRecording, stopRecording };
}
