import React from 'react';
import { SessionPhase } from '../lib/liveSession';

/** Sóng âm trên màn hình trò chuyện (.voice-bars trong index.css). ref: để ghi độ to của giọng nói vào biến --level. */
export const VoiceBars: React.FC<{ ref: React.Ref<HTMLDivElement>; phase: SessionPhase; className?: string }> = ({ ref, phase, className = '' }) => (
  <div ref={ref} className={`voice-bars ${className}`} data-phase={phase} aria-hidden="true">
    <i /><i /><i /><i /><i /><i /><i />
  </div>
);
