import React from 'react';
import { SlipLink } from '../lib/procedures';
import { Dialog } from './ui';

export function getYouTubeId(url: string): string | null {
  const match = url.match(/(?:youtu\.be\/|\/embed\/|\/shorts\/|\/live\/|[?&]v=)([\w-]{11})/);
  return match ? match[1] : null;
}

/** Xem video ngay trong trang. data-busy: kiosk không coi là bỏ máy khi đang xem. */
export const VideoDialog: React.FC<{ video: SlipLink; youtubeId: string; onClose: () => void }> = ({ video, youtubeId, onClose }) => (
  <Dialog title={video.label} onClose={onClose} width="max-w-3xl">
    <div data-busy className="aspect-video bg-admin-950 rounded-lg overflow-hidden">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
        title={video.label}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        className="w-full h-full border-0"
      />
    </div>
  </Dialog>
);
