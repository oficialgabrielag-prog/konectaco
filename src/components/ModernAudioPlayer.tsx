import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause } from 'lucide-react';
import { globalPlayback } from '../lib/globalPlaybackManager';

interface ModernAudioPlayerProps {
  src: string;
  variant?: 'light' | 'dark';
}

export const ModernAudioPlayer: React.FC<ModernAudioPlayerProps> = ({ src, variant = 'light' }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionIdRef = useRef<string>(`msg-audio-${src || Math.random().toString(36).substring(2, 9)}`);

  useEffect(() => {
    const unsubscribe = globalPlayback.subscribe((active) => {
      if (active?.id !== sessionIdRef.current && isPlaying) {
        setIsPlaying(false);
      }
    });
    return () => unsubscribe();
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.src = '';
        } catch {}
      }
      globalPlayback.pause(sessionIdRef.current);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      globalPlayback.pause(sessionIdRef.current);
    } else {
      globalPlayback.play({
        id: sessionIdRef.current,
        type: 'general_audio',
        element: audio,
        onPause: () => setIsPlaying(false),
        onStop: () => {
          setIsPlaying(false);
          try {
            audio.currentTime = 0;
          } catch {}
        },
      });
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const onTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const total = audioRef.current.duration;
      setCurrentTime(current);
      if (total > 0) {
        setProgress((current / total) * 100);
      }
    }
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const onEnded = () => {
    setIsPlaying(false);
    setProgress(0);
    setCurrentTime(0);
  };

  const formatTime = (time: number) => {
    if (!Number.isFinite(time) || time < 0) return '0:00';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const isLight = variant === 'light';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-3 p-2 pr-4 rounded-full min-w-[200px] select-none ${
        isLight ? 'bg-gray-100 text-konecta-navy' : 'bg-white/10 text-white'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        playsInline
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onEnded}
      />

      <button
        type="button"
        onClick={togglePlay}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
          isLight ? 'bg-[#1877F2] text-white hover:bg-[#0866D1]' : 'bg-[#1877F2] text-white hover:bg-[#0866D1]'
        }`}
      >
        {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} className="ml-0.5" fill="currentColor" />}
      </button>

      <div className="flex-1 flex flex-col gap-1 min-w-0">
        <div className="relative h-1.5 bg-gray-300 rounded-full overflow-hidden">
          <div
            className={`absolute top-0 left-0 h-full transition-all duration-100 ${
              isLight ? 'bg-[#1877F2]' : 'bg-white'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div
          className={`flex justify-between text-[10px] font-bold ${
            isLight ? 'text-gray-500' : 'text-white/60'
          }`}
        >
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
};
