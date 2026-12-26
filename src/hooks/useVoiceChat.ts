import { useState, useRef, useEffect } from 'react';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

/** Đổi lời nói thành chữ bằng nhận diện giọng nói có sẵn của trình duyệt (vi-VN). */
export function useVoiceChat(typeInstead = 'gõ câu hỏi') {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSupported] = useState(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));

  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'vi-VN';

      recognitionRef.current.onresult = (event: any) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        setTranscript(currentTranscript);
        transcriptRef.current = currentTranscript;
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
        if (transcriptRef.current.trim() !== '') {
          setFinalTranscript(transcriptRef.current);
          transcriptRef.current = '';
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Lỗi nhận diện giọng nói:', event.error);
        setIsRecording(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError(`Chưa được phép dùng micro. Hãy cho phép micro trong cài đặt trình duyệt, hoặc ${typeInstead}.`);
        } else if (event.error === 'no-speech') {
          setVoiceError('Chưa nghe rõ. Bấm micro rồi nói lại gần điện thoại hơn.');
        } else if (event.error !== 'aborted') {
          setVoiceError(`Chưa dùng được giọng nói lúc này. Bà con ${typeInstead} giúp tôi.`);
        }
      };
    } else {
      console.warn('Trình duyệt không hỗ trợ Web Speech API.');
    }

    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  const startRecording = () => {
    if (recognitionRef.current && !isRecording) {
      setTranscript('');
      setFinalTranscript('');
      transcriptRef.current = '';
      setVoiceError(null);
      setIsRecording(true);
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error("Lỗi khi bắt đầu nhận diện", e);
        setIsRecording(false);
      }
    }
  };

  /** Dừng nghe: phần đã nghe được coi như câu hoàn chỉnh. */
  const stopRecording = () => recognitionRef.current?.stop();

  return { isSupported, voiceError, isRecording, transcript, finalTranscript, startRecording, stopRecording };
}
