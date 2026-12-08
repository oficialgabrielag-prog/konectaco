import React, { useState, useEffect, useRef } from 'react';
import { Search, Music, Play, Pause, X, Check, Loader2, Scissors } from 'lucide-react';
import { d1Client } from '../lib/d1Client';
import { MusicTrack, MusicCategory } from '../types';
import { cldImage } from '../lib/cloudinary';

export interface MusicSnippetSelection {
  startMs: number;
  endMs?: number | null;
}

interface MusicTrackPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTrack: (track: MusicTrack, snippet?: MusicSnippetSelection) => void;
  selectedTrackId?: string | null;
}

export const MusicTrackPickerModal: React.FC<MusicTrackPickerModalProps> = ({
  isOpen,
  onClose,
  onSelectTrack,
  selectedTrackId,
}) => {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [categories, setCategories] = useState<MusicCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  // Trimming / Snippet Selection state
  const [trimmingTrack, setTrimmingTrack] = useState<MusicTrack | null>(null);
  const [actualTrackDurationSec, setActualTrackDurationSec] = useState<number>(30);
  const [startSecond, setStartSecond] = useState<number>(0);
  const [endSecond, setEndSecond] = useState<number>(30);
  const [previewCurrentSec, setPreviewCurrentSec] = useState<number>(0);

  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const pendingPreviewSeekRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
      }
      setPlayingTrackId(null);
      setTrimmingTrack(null);
      setStartSecond(0);
      setEndSecond(30);
      setPreviewCurrentSec(0);
      return;
    }

    const loadMusicData = async () => {
      setLoading(true);
      try {
        const [tracksRes, catsRes] = await Promise.all([
          d1Client.music.listTracks({ status: 'published' }),
          d1Client.music.listCategories(),
        ]);
        setTracks(tracksRes.data?.data || tracksRes.data || []);
        setCategories(catsRes.data?.data || catsRes.data || []);
      } catch (err) {
        console.error('Erro ao carregar músicas:', err);
      } finally {
        setLoading(false);
      }
    };

    loadMusicData();
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
      }
    };
  }, []);

  if (!isOpen) return null;

  const formatSeconds = (secs: number) => {
    if (!Number.isFinite(secs) || secs < 0) return '0:00';
    const total = Math.floor(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return '0:30';
    return formatSeconds(Math.round(ms / 1000));
  };

  const openTrimmer = (track: MusicTrack, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
    }
    setPlayingTrackId(null);
    const trackSec = Math.max(10, Math.round((track.duration_ms || 30000) / 1000));
    const initialStart = Math.max(0, Math.floor(((track as any)?.music_start_ms ?? 0) / 1000));
    const rawEnd = (track as any)?.music_end_ms != null ? Math.round(Number((track as any).music_end_ms) / 1000) : Math.min(trackSec, initialStart + 30);
    const initialEnd = Math.max(Math.min(trackSec, initialStart + 5), Math.min(trackSec, rawEnd));

    setTrimmingTrack(track);
    setActualTrackDurationSec(trackSec);
    setStartSecond(Math.min(initialStart, Math.max(0, trackSec - 5)));
    setEndSecond(initialEnd);
    setPreviewCurrentSec(initialStart);
  };

  const togglePreview = (track: MusicTrack, e: React.MouseEvent, startTimeSec = 0) => {
    e.stopPropagation();
    const audio = audioPreviewRef.current;
    if (!audio) return;

    if (playingTrackId === track.id && !audio.paused) {
      audio.pause();
      setPlayingTrackId(null);
      return;
    }

    const needsNewSrc = !audio.src || audio.src !== track.audio_url;
    if (needsNewSrc) {
      audio.src = track.audio_url;
      pendingPreviewSeekRef.current = startTimeSec;
    } else if (audio.readyState >= 1) {
      audio.currentTime = startTimeSec;
    } else {
      pendingPreviewSeekRef.current = startTimeSec;
    }

    audio
      .play()
      .then(() => {
        setPlayingTrackId(track.id);
      })
      .catch((err) => {
        console.warn('Erro ao reproduzir preview:', err);
        setPlayingTrackId(null);
      });
  };

  const filteredTracks = tracks.filter((t) => {
    const matchesCategory =
      selectedCategory === 'all' || t.category_id === selectedCategory;
    const cleanSearch = search.trim().toLowerCase();
    const matchesSearch =
      !cleanSearch ||
      t.title.toLowerCase().includes(cleanSearch) ||
      t.artist.toLowerCase().includes(cleanSearch) ||
      (t.album && t.album.toLowerCase().includes(cleanSearch));
    return matchesCategory && matchesSearch;
  });

  const maxDurationSec = Math.max(10, actualTrackDurationSec);
  const safeEndSec = Math.min(maxDurationSec, Math.max(startSecond + 5, endSecond));
  const snippetLengthSec = Math.max(5, safeEndSec - startSecond);

  const applyPresetLength = (lenSec: number) => {
    const nextEnd = Math.min(maxDurationSec, startSecond + lenSec);
    if (nextEnd - startSecond < 5 && maxDurationSec >= 5) {
      const adjustedStart = Math.max(0, maxDurationSec - lenSec);
      setStartSecond(adjustedStart);
      setEndSecond(maxDurationSec);
    } else {
      setEndSecond(nextEnd);
    }
    if (audioPreviewRef.current && playingTrackId === trimmingTrack?.id) {
      audioPreviewRef.current.currentTime = startSecond;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#E4E6EB] shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <audio
          ref={audioPreviewRef}
          preload="metadata"
          playsInline
          onLoadedMetadata={(e) => {
            const audio = e.currentTarget;
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              const durSec = Math.max(5, Math.floor(audio.duration));
              setActualTrackDurationSec(durSec);
              if (trimmingTrack) {
                setEndSecond((prev) => Math.min(durSec, Math.max(startSecond + 5, prev)));
              }
            }
            if (pendingPreviewSeekRef.current !== null && audio.readyState >= 1) {
              audio.currentTime = pendingPreviewSeekRef.current;
              pendingPreviewSeekRef.current = null;
            }
          }}
          onCanPlay={(e) => {
            const audio = e.currentTarget;
            if (pendingPreviewSeekRef.current !== null && audio.readyState >= 1) {
              audio.currentTime = pendingPreviewSeekRef.current;
              pendingPreviewSeekRef.current = null;
            }
          }}
          onEnded={() => setPlayingTrackId(null)}
          onError={() => setPlayingTrackId(null)}
          onTimeUpdate={(e) => {
            const audio = e.currentTarget;
            setPreviewCurrentSec(audio.currentTime);
            if (trimmingTrack && playingTrackId === trimmingTrack.id && !audio.paused) {
              if (audio.currentTime >= safeEndSec - 0.08) {
                audio.currentTime = startSecond;
              }
            }
          }}
        />

        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E4E6EB] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
              {trimmingTrack ? <Scissors size={18} /> : <Music size={18} />}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[#1C1E21] text-base truncate">
                {trimmingTrack ? 'Cortar e Selecionar Trecho' : 'Adicionar Música'}
              </h3>
              <p className="text-xs text-[#65676B] truncate">
                {trimmingTrack
                  ? `A cortar: ${trimmingTrack.title}`
                  : 'Escolhe uma faixa ou corta o trecho ideal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (trimmingTrack) {
                if (audioPreviewRef.current) audioPreviewRef.current.pause();
                setPlayingTrackId(null);
                setTrimmingTrack(null);
              } else {
                onClose();
              }
            }}
            className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#65676B] flex items-center justify-center transition-colors shrink-0"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* TRIMMING / SNIPPET SELECTOR VIEW */}
        {trimmingTrack ? (
          <div className="p-5 sm:p-6 space-y-5 flex-1 overflow-y-auto">
            <div className="flex items-center gap-4 bg-[#F7F8FA] p-4 rounded-2xl border border-[#E4E6EB]">
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E4E6EB] shrink-0 border border-[#CBD5E1]">
                {trimmingTrack.cover_url ? (
                  <img src={trimmingTrack.cover_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#1877F2] bg-[#E7F3FF]">
                    <Music size={22} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-sm sm:text-base text-[#1C1E21] truncate">{trimmingTrack.title}</h4>
                <p className="text-xs text-[#65676B] truncate">{trimmingTrack.artist}</p>
                <p className="mt-1 text-[11px] font-semibold text-[#1877F2]">
                  Duração total: {formatSeconds(maxDurationSec)} · Trecho: {formatSeconds(startSecond)} – {formatSeconds(safeEndSec)} ({snippetLengthSec}s)
                </p>
              </div>
            </div>

            {/* Quick Duration Presets */}
            <div>
              <span className="block text-xs font-bold text-[#1C1E21] mb-2">Duração rápida do trecho</span>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 45, 60].map((len) => {
                  const isActive = Math.abs(snippetLengthSec - len) <= 1;
                  return (
                    <button
                      key={len}
                      type="button"
                      onClick={() => applyPresetLength(len)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                        isActive
                          ? 'bg-[#E7F3FF] border-[#1877F2] text-[#1877F2]'
                          : 'bg-white border-[#E4E6EB] text-[#65676B] hover:bg-[#F0F2F5]'
                      }`}
                    >
                      {len}s
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Waveform Timeline Bar */}
            <div className="bg-[#F0F4FC] border border-[#DCE4F2] rounded-xl p-3 space-y-2">
              <div className="relative h-8 bg-white rounded-lg border border-[#DCE4F2] overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-[#1877F2]/20 border-x-2 border-[#1877F2]"
                  style={{
                    left: `${(startSecond / maxDurationSec) * 100}%`,
                    width: `${Math.max(4, ((safeEndSec - startSecond) / maxDurationSec) * 100)}%`,
                  }}
                />
                {playingTrackId === trimmingTrack.id && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#0866D1]"
                    style={{ left: `${Math.min(100, (previewCurrentSec / maxDurationSec) * 100)}%` }}
                  />
                )}
              </div>
              <div className="flex justify-between text-[11px] font-mono text-[#65676B]">
                <span>0:00</span>
                <span className="text-[#1877F2] font-bold">
                  Selecionado: {formatSeconds(startSecond)} → {formatSeconds(safeEndSec)}
                </span>
                <span>{formatSeconds(maxDurationSec)}</span>
              </div>
            </div>

            {/* Start Point Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#1C1E21]">
                <span>Início do corte</span>
                <span className="text-[#1877F2] font-mono">{formatSeconds(startSecond)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, maxDurationSec - 5)}
                step={1}
                value={startSecond}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStartSecond(val);
                  if (safeEndSec - val < 5) {
                    setEndSecond(Math.min(maxDurationSec, val + 5));
                  }
                  if (audioPreviewRef.current && playingTrackId === trimmingTrack.id) {
                    audioPreviewRef.current.currentTime = val;
                  }
                }}
                className="w-full accent-[#1877F2] cursor-pointer h-2 bg-[#E4E6EB] rounded-lg"
              />
            </div>

            {/* End Point Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#1C1E21]">
                <span>Fim do corte</span>
                <span className="text-[#1877F2] font-mono">{formatSeconds(safeEndSec)}</span>
              </div>
              <input
                type="range"
                min={Math.min(maxDurationSec, startSecond + 5)}
                max={maxDurationSec}
                step={1}
                value={safeEndSec}
                onChange={(e) => {
                  const val = Math.max(startSecond + 5, Number(e.target.value));
                  setEndSecond(val);
                }}
                className="w-full accent-[#1877F2] cursor-pointer h-2 bg-[#E4E6EB] rounded-lg"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-3 border-t border-[#E4E6EB]">
              <button
                type="button"
                onClick={(e) => togglePreview(trimmingTrack, e, startSecond)}
                className="flex-1 py-3 px-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1C1E21] font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                {playingTrackId === trimmingTrack.id ? <Pause size={16} /> : <Play size={16} />}
                <span>{playingTrackId === trimmingTrack.id ? 'Pausar' : 'Ouvir Trecho'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (audioPreviewRef.current) audioPreviewRef.current.pause();
                  setPlayingTrackId(null);
                  onSelectTrack(trimmingTrack, {
                    startMs: startSecond * 1000,
                    endMs: safeEndSec * 1000,
                  });
                  onClose();
                }}
                className="flex-1 py-3 px-3 rounded-xl bg-[#1877F2] hover:bg-[#0866D1] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Check size={16} />
                <span>Confirmar Trecho</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Search Bar */}
            <div className="p-3.5 border-b border-[#E4E6EB] bg-[#F7F8FA]">
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#65676B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Pesquisar por música ou artista..."
                  className="w-full pl-10 pr-4 py-2 bg-white border border-[#E4E6EB] focus:border-[#1877F2] rounded-xl text-sm text-[#1C1E21] outline-none transition-colors"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#1C1E21]"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {categories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto mt-2.5 pb-0.5 scrollbar-hide">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedCategory === 'all'
                        ? 'bg-[#1877F2] text-white'
                        : 'bg-white hover:bg-[#E4E6EB] text-[#65676B] border border-[#E4E6EB]'
                    }`}
                  >
                    Todas
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCategory(c.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                        selectedCategory === c.id
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-white hover:bg-[#E4E6EB] text-[#65676B] border border-[#E4E6EB]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Track List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#E4E6EB] p-2">
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#65676B]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1877F2]" />
                  <span className="text-xs">A carregar biblioteca de música...</span>
                </div>
              ) : filteredTracks.length === 0 ? (
                <div className="py-12 text-center text-[#65676B]">
                  <Music className="w-10 h-10 mx-auto text-[#CCD0D5] mb-2" />
                  <p className="text-sm font-semibold">Nenhuma música encontrada</p>
                  <p className="text-xs mt-1 text-[#8A8D91]">Tenta outra pesquisa ou categoria</p>
                </div>
              ) : (
                filteredTracks.map((track) => {
                  const isSelected = selectedTrackId === track.id;
                  const isPlaying = playingTrackId === track.id;

                  return (
                    <div
                      key={track.id}
                      className={`flex items-center gap-3 p-2.5 rounded-xl transition-colors ${
                        isSelected
                          ? 'bg-[#E7F3FF] text-[#1877F2]'
                          : 'hover:bg-[#F0F2F5] text-[#1C1E21]'
                      }`}
                    >
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-[#E4E6EB] shrink-0 border border-[#CBD5E1]">
                        {track.cover_url ? (
                          <img
                            src={cldImage(track.cover_url, { w: 96, h: 96 }) || track.cover_url}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#1877F2] bg-[#E7F3FF]">
                            <Music size={18} />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => togglePreview(track, e, 0)}
                          aria-label={isPlaying ? 'Pausar prévia' : 'Ouvir prévia'}
                          className="absolute inset-0 bg-black/35 hover:bg-black/50 text-white flex items-center justify-center transition-colors"
                        >
                          {isPlaying ? (
                            <Pause size={16} fill="currentColor" />
                          ) : (
                            <Play size={16} fill="currentColor" className="ml-0.5" />
                          )}
                        </button>
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm text-[#1C1E21] truncate">{track.title}</h4>
                        <p className="text-xs text-[#65676B] truncate">{track.artist}</p>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#8A8D91]">
                          <span>{formatDuration(track.duration_ms)}</span>
                          {track.album && (
                            <>
                              <span>·</span>
                              <span className="truncate max-w-[120px]">{track.album}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openTrimmer(track, e)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1C1E21] hover:text-[#1877F2] text-xs font-semibold flex items-center gap-1 transition-colors"
                          title="Cortar e selecionar trecho"
                        >
                          <Scissors size={14} />
                          <span>Cortar</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (audioPreviewRef.current) audioPreviewRef.current.pause();
                            setPlayingTrackId(null);
                            onSelectTrack(track, { startMs: 0, endMs: null });
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            isSelected
                              ? 'bg-[#1877F2] text-white'
                              : 'bg-[#1877F2]/10 hover:bg-[#1877F2]/20 text-[#1877F2]'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check size={14} />
                              <span>Selecionada</span>
                            </>
                          ) : (
                            <span>Usar</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
