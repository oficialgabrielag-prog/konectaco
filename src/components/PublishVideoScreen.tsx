import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Video,
  ImagePlus,
  Music2,
  X,
  Globe,
  Users,
  Lock,
  Plus,
} from "lucide-react";
import { useUI } from "../context/UIContext";
import { DetectedLinkCards } from "./LinkifiedText";
import { MusicTrackPickerModal } from "./MusicTrackPickerModal";
import type { MusicTrack } from "../types";

export type VideoAudience = "public" | "followers" | "private";

export interface PublishMusicTrack {
  id: string;
  title: string;
  artist: string | null;
  audio_url: string;
  duration_ms: number | null;
}

export interface PublishVideoPayload {
  file: File;
  description: string;
  musicTrackId: string;
  musicVolume: number;
  originalVolume: number;
  audience: VideoAudience;
}

interface PublishVideoScreenProps {
  musicTracks: PublishMusicTrack[];
  publishing: boolean;
  onBack: () => void;
  onPublish: (payload: PublishVideoPayload) => Promise<void> | void;
}

export default function PublishVideoScreen({
  musicTracks,
  publishing,
  onBack,
  onPublish,
}: PublishVideoScreenProps) {
  const { showToast } = useUI();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [description, setDescription] = useState("");
  const [selectedMusicId, setSelectedMusicId] = useState("");
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [originalVolume, setOriginalVolume] = useState(0.5);
  const [audience, setAudience] = useState<VideoAudience>("public");
  const [showMusicPicker, setShowMusicPicker] = useState(false);

  useEffect(() => {
    if (!videoFile) {
      setPreviewUrl("");
      return;
    }

    const url = URL.createObjectURL(videoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  const selectVideo = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    if (!picked) return;

    if (!picked.type.startsWith("video/")) {
      showToast("Seleciona um ficheiro de vídeo válido.", "error");
      return;
    }

    if (picked.size > 100 * 1024 * 1024) {
      showToast("O vídeo não pode ultrapassar 100 MB.", "error");
      return;
    }

    setVideoFile(picked);
  };

  const handlePublish = async () => {
    if (!videoFile) {
      showToast("Seleciona primeiro um vídeo.", "error");
      return;
    }

    await onPublish({
      file: videoFile,
      description,
      musicTrackId: selectedMusicId,
      musicVolume,
      originalVolume,
      audience,
    });
  };

  const audienceOptions: Array<{
    id: VideoAudience;
    title: string;
    description: string;
    icon: React.ComponentType<{ size?: number }>;
  }> = [
    {
      id: "public",
      title: "Público",
      description: "Qualquer pessoa na KONECTA",
      icon: Globe,
    },
    {
      id: "followers",
      title: "Amigos",
      description: "Apenas pessoas que te seguem ou são tuas amigas",
      icon: Users,
    },
    {
      id: "private",
      title: "Só eu",
      description: "Apenas tu podes ver este vídeo",
      icon: Lock,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#172033] pb-24">
      {/* TÍTULO */}
      <div className="max-w-[650px] mx-auto flex items-center gap-3 px-4 pt-5 pb-3">
        <button
          type="button"
          onClick={onBack}
          disabled={publishing}
          aria-label="Voltar"
          className="w-10 h-10 rounded-full bg-white border border-[#EDF0F4] hover:bg-[#E5EFFF] hover:text-[#1769E8] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#172033] leading-tight">
            Publicar Vídeo
          </h1>
          <p className="text-[13px] text-[#8490A1] mt-0.5">
            Partilha um momento com a comunidade
          </p>
        </div>
      </div>

      <div className="px-4 pb-6 max-w-[650px] mx-auto space-y-3.5">
        {/* SELECIONAR VÍDEO */}
        <section className="bg-white border border-[#EDF0F4] rounded-[17px] p-4 shadow-[0_2px_8px_rgba(20,40,80,0.025)]">
          <div className="flex items-center gap-2 text-[15px] font-bold text-[#172033] mb-3">
            <Video size={19} className="text-[#1769E8]" />
            <span>Vídeo</span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            hidden
            onChange={selectVideo}
          />

          <div
            onClick={() => !publishing && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !publishing) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="min-h-[190px] border-[1.5px] border-dashed border-[#A9C9F7] bg-[#F5F9FF] rounded-[13px] flex items-center justify-center flex-col cursor-pointer overflow-hidden relative"
          >
            {previewUrl ? (
              <>
                <video
                  className="w-full h-[240px] object-contain bg-[#101827]"
                  src={previewUrl}
                  controls
                  playsInline
                  onClick={(event) => event.stopPropagation()}
                />
                <button
                  type="button"
                  disabled={publishing}
                  onClick={(event) => {
                    event.stopPropagation();
                    setVideoFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  aria-label="Remover vídeo"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white text-[#172033] shadow flex items-center justify-center cursor-pointer hover:bg-[#F5F7FA]"
                >
                  <X size={18} />
                </button>
              </>
            ) : (
              <div className="px-4 py-8 flex flex-col items-center text-center">
                <div className="w-[52px] h-[52px] rounded-2xl flex items-center justify-center bg-[#E5EFFF] text-[#1769E8] mb-3">
                  <ImagePlus size={27} />
                </div>
                <strong className="text-sm font-bold text-[#26364E]">
                  Selecionar vídeo
                </strong>
                <small className="text-xs text-[#8A96A8] mt-1.5">
                  Toca aqui para escolher um vídeo do teu dispositivo (até 100 MB)
                </small>
              </div>
            )}
          </div>
        </section>

        {/* DESCRIÇÃO */}
        <section className="bg-white border border-[#EDF0F4] rounded-[17px] p-4 shadow-[0_2px_8px_rgba(20,40,80,0.025)]">
          <div className="flex items-center gap-2 text-[15px] font-bold text-[#172033] mb-3">
            <ImagePlus size={19} className="text-[#1769E8]" />
            <span>Descrição</span>
          </div>

          <textarea
            className="w-full min-h-[95px] border-0 outline-none resize-y text-sm text-[#273449] bg-transparent placeholder:text-[#A1AAB8]"
            placeholder="O que queres partilhar com a comunidade?"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={publishing}
          />
          <DetectedLinkCards text={description} composerPreview maxCards={2} className="mt-2" />
        </section>

        {/* MÚSICA */}
        <section className="bg-white border border-[#EDF0F4] rounded-[17px] p-4 shadow-[0_2px_8px_rgba(20,40,80,0.025)]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[#172033]">
              <Music2 size={19} className="text-[#1769E8]" />
              <span>Música</span>
            </div>
            <button
              type="button"
              disabled={publishing}
              onClick={() => setShowMusicPicker(true)}
              className="px-3 py-1.5 rounded-xl bg-[#E7F3FF] hover:bg-[#D8EAFF] text-[#1769E8] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Music2 size={13} />
              <span>Biblioteca de Música</span>
            </button>
          </div>

          <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-0.5">
            <button
              type="button"
              disabled={publishing}
              onClick={() => setSelectedMusicId("")}
              className={`w-full border rounded-xl p-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                selectedMusicId === ""
                  ? "bg-[#F0F6FF] border-[#3984EF]"
                  : "bg-white border-[#EDF0F4] hover:border-[#CBD5E1]"
              }`}
            >
              <div className="w-10 h-10 rounded-[10px] grid place-items-center bg-[#E8F1FF] text-[#1769E8] shrink-0">
                <Music2 size={19} />
              </div>

              <div className="flex-1 min-w-0">
                <strong className="block text-[13px] font-bold text-[#273449] truncate">
                  Áudio original
                </strong>
                <small className="block text-[11px] text-[#8A96A8] mt-0.5 truncate">
                  Som do teu vídeo
                </small>
              </div>

              <div
                className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedMusicId === "" ? "border-[#1769E8]" : "border-[#CBD5E1]"
                }`}
              >
                {selectedMusicId === "" && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1769E8]" />
                )}
              </div>
            </button>

            {musicTracks.map((track) => {
              const isSelected = selectedMusicId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  disabled={publishing}
                  onClick={() => setSelectedMusicId(track.id)}
                  className={`w-full border rounded-xl p-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#F0F6FF] border-[#3984EF]"
                      : "bg-white border-[#EDF0F4] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="w-10 h-10 rounded-[10px] grid place-items-center bg-[#E8F1FF] text-[#1769E8] shrink-0">
                    <Music2 size={19} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <strong className="block text-[13px] font-bold text-[#273449] truncate">
                      {track.title}
                    </strong>
                    <small className="block text-[11px] text-[#8A96A8] mt-0.5 truncate">
                      {track.artist || "Biblioteca KONECTA"}
                    </small>
                  </div>

                  <div
                    className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? "border-[#1769E8]" : "border-[#CBD5E1]"
                    }`}
                  >
                    {isSelected && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1769E8]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedMusicId !== "" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-3 border-t border-[#EDF0F4]">
              <div>
                <label
                  htmlFor="publish-music-vol"
                  className="block text-xs font-bold text-[#273449] mb-1"
                >
                  Volume da música: {Math.round(musicVolume * 100)}%
                </label>
                <input
                  id="publish-music-vol"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="w-full accent-[#1769E8]"
                />
              </div>

              <div>
                <label
                  htmlFor="publish-original-vol"
                  className="block text-xs font-bold text-[#273449] mb-1"
                >
                  Áudio original: {Math.round(originalVolume * 100)}%
                </label>
                <input
                  id="publish-original-vol"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={originalVolume}
                  onChange={(e) => setOriginalVolume(Number(e.target.value))}
                  className="w-full accent-[#1769E8]"
                />
              </div>
            </div>
          )}
        </section>

        {/* PRIVACIDADE */}
        <section className="bg-white border border-[#EDF0F4] rounded-[17px] p-4 shadow-[0_2px_8px_rgba(20,40,80,0.025)]">
          <div className="flex items-center gap-2 text-[15px] font-bold text-[#172033] mb-3">
            <Globe size={19} className="text-[#1769E8]" />
            <span>Quem pode ver?</span>
          </div>

          <div className="flex flex-col gap-2.5">
            {audienceOptions.map((option) => {
              const Icon = option.icon;
              const isSelected = audience === option.id;

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={publishing}
                  onClick={() => setAudience(option.id)}
                  className={`flex items-center gap-3 border p-3 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#F0F6FF] border-[#3984EF]"
                      : "bg-white border-[#EDF0F4] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="w-[37px] h-[37px] rounded-[11px] bg-[#EAF2FF] text-[#1769E8] grid place-items-center shrink-0">
                    <Icon size={19} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <strong className="block text-[13px] font-bold text-[#172033]">
                      {option.title}
                    </strong>
                    <small className="block text-[11px] text-[#8A96A8] mt-0.5">
                      {option.description}
                    </small>
                  </div>

                  <div
                    className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? "border-[#1769E8]" : "border-[#CBD5E1]"
                    }`}
                  >
                    {isSelected && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1769E8]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* PUBLICAR */}
        <button
          type="button"
          onClick={() => void handlePublish()}
          disabled={!videoFile || publishing}
          className="w-full bg-[#1769E8] hover:bg-[#0866D1] disabled:opacity-55 disabled:cursor-not-allowed text-white py-3.5 px-4 rounded-[13px] text-[15px] font-bold cursor-pointer flex items-center justify-center gap-2 shadow-[0_5px_13px_rgba(23,105,232,0.18)] transition-colors"
        >
          <Plus size={19} />
          <span>{publishing ? "A publicar..." : "Publicar Vídeo"}</span>
        </button>
      </div>

      <MusicTrackPickerModal
        isOpen={showMusicPicker}
        onClose={() => setShowMusicPicker(false)}
        selectedTrackId={selectedMusicId}
        onSelectTrack={(track: MusicTrack) => {
          setSelectedMusicId(track.id);
          setShowMusicPicker(false);
          showToast(`Música "${track.title}" selecionada!`, "success");
        }}
      />
    </div>
  );
}
