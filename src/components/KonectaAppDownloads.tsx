import React, { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Download,
  Upload,
  Smartphone,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  FileText,
  Clock,
  Archive,
  RefreshCw,
  Loader2,
  Trash2,
  Eye
} from "lucide-react";
import { downloadFileSecurely } from "../lib/fileDownload";
import { ModernPublishProgressModal } from "./ModernPublishProgressModal";
import { usePWAInstall } from "../hooks/usePWA";

const BUCKET = "konecta-apk";
const MAX_SIZE = 50 * 1024 * 1024;

export type Release = {
  id: string;
  version: string;
  version_code: number;
  title: string;
  release_notes: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  status: "draft" | "published" | "retired";
  is_mandatory: boolean;
  published_at: string | null;
  created_at?: string;
};

type Props = {
  supabase: SupabaseClient;
};

export function KonectaApkAdmin({ supabase }: Props) {
  const [releases, setReleases] = useState<Release[]>([]);
  const [version, setVersion] = useState("");
  const [versionCode, setVersionCode] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mandatory, setMandatory] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  async function loadReleases() {
    try {
      const { data, error } = await supabase
        .from("app_releases")
        .select("*")
        .order("version_code", { ascending: false });

      if (error) {
        setMessage({ text: error.message, type: "error" });
        return;
      }
      setReleases((data || []) as Release[]);
    } catch (err: any) {
      setMessage({ text: err.message || "Erro ao consultar versões.", type: "error" });
    }
  }

  useEffect(() => {
    void loadReleases();
  }, []);

  async function uploadApk(e: React.FormEvent) {
    e.preventDefault();

    if (!file || !version.trim() || !versionCode) {
      setMessage({ text: "Preencha a versão e selecione o APK.", type: "error" });
      return;
    }

    if (!file.name.toLowerCase().endsWith(".apk")) {
      setMessage({ text: "Selecione um ficheiro APK válido.", type: "error" });
      return;
    }

    if (file.size > MAX_SIZE) {
      setMessage({ text: "O APK ultrapassa o limite de 50 MB.", type: "error" });
      return;
    }

    const code = Number(versionCode);
    if (!Number.isInteger(code) || code <= 0) {
      setMessage({ text: "Número de versão inválido.", type: "error" });
      return;
    }

    setLoading(true);
    setMessage(null);

    const path = `android/${code}-${crypto.randomUUID()}.apk`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          contentType: "application/vnd.android.package-archive",
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase
        .from("app_releases")
        .insert({
          platform: "android",
          version: version.trim(),
          version_code: code,
          title: "KONECTA para Android",
          release_notes: notes,
          storage_bucket: BUCKET,
          storage_path: path,
          file_name: file.name,
          file_size_bytes: file.size,
          status: "draft",
          is_mandatory: mandatory
        });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw insertError;
      }

      setVersion("");
      setVersionCode("");
      setNotes("");
      setFile(null);
      setMandatory(false);
      setMessage({ text: "APK carregado como rascunho com sucesso.", type: "success" });
      await loadReleases();
    } catch (error: any) {
      setMessage({ text: error.message || "Erro ao carregar APK.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function publishRelease(id: string) {
    setLoading(true);
    setMessage(null);

    const { error } = await supabase
      .from("app_releases")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    setLoading(false);

    if (error) {
      setMessage({ text: error.message, type: "error" });
      return;
    }

    setMessage({ text: "Nova versão publicada com sucesso!", type: "success" });
    await loadReleases();
  }

  async function retireRelease(id: string) {
    const { error } = await supabase
      .from("app_releases")
      .update({
        status: "retired",
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    if (error) {
      setMessage({ text: error.message, type: "error" });
      return;
    }

    setMessage({ text: "Versão retirada de distribuição.", type: "success" });
    await loadReleases();
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#1877F2] font-bold text-xs uppercase tracking-wider mb-1">
            <Smartphone size={16} />
            <span>Distribuição Mobile</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1C1E21] tracking-tight">
            Gestão da Aplicação Android
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] mt-1">
            Publicação e distribuição oficial do ficheiro APK KONECTA para dispositivos Android.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReleases()}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1C1E21] text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw size={14} />
          <span>Atualizar lista</span>
        </button>
      </div>

      {/* Upload Form */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#1C1E21] mb-4 flex items-center gap-2">
          <Upload size={18} className="text-[#1877F2]" />
          <span>Carregar Nova Versão do APK</span>
        </h3>

        <form onSubmit={uploadApk} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
                Nome da Versão (ex: 1.0.0) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={version}
                onChange={e => setVersion(e.target.value)}
                placeholder="1.0.0"
                required
                className="w-full h-11 px-3.5 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
                Código de Versão (número incremental) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={versionCode}
                onChange={e => setVersionCode(e.target.value)}
                placeholder="1"
                required
                className="w-full h-11 px-3.5 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
              Notas da Versão / Novidades
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Descreva as novas funcionalidades, melhorias de desempenho e correções..."
              className="w-full p-3 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
              Ficheiro APK (Máx. 50 MB) <span className="text-red-500">*</span>
            </label>
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={e => setFile(e.target.files?.[0] || null)}
              required
              className="w-full text-xs text-[#65676B] file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#E7F3FF] file:text-[#1877F2] hover:file:bg-[#1877F2] hover:file:text-white file:transition-colors file:cursor-pointer border border-[#E4E6EB] rounded-xl p-2"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="mandatory_chk"
              checked={mandatory}
              onChange={e => setMandatory(e.target.checked)}
              className="w-4 h-4 rounded text-[#1877F2] focus:ring-[#1877F2] border-gray-300 cursor-pointer"
            />
            <label htmlFor="mandatory_chk" className="text-xs font-semibold text-[#1C1E21] cursor-pointer">
              Atualização obrigatória para utilizadores da versão anterior
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-[#1877F2] hover:bg-[#0866D1] text-white rounded-xl text-sm font-bold flex items-center gap-2 disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>A processar envio...</span>
                </>
              ) : (
                <>
                  <Upload size={16} />
                  <span>Carregar APK</span>
                </>
              )}
            </button>
          </div>
        </form>

        {message && (
          <div
            className={`mt-4 p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {message.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      {/* Releases List */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#1C1E21] mb-4 flex items-center justify-between">
          <span>Versões Registadas da KONECTA ({releases.length})</span>
        </h3>

        {releases.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#65676B]">
            Nenhuma versão de APK enviada até ao momento.
          </div>
        ) : (
          <div className="space-y-3">
            {releases.map(release => {
              const isPublished = release.status === "published";
              const isDraft = release.status === "draft";
              return (
                <article
                  key={release.id}
                  className="p-4 rounded-xl border border-[#E4E6EB] hover:border-[#1877F2]/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FDFDFD]"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-[#1C1E21]">
                        Versão {release.version} (Build #{release.version_code})
                      </h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          isPublished
                            ? "bg-emerald-100 text-emerald-800"
                            : isDraft
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {isPublished ? "Publicada" : isDraft ? "Rascunho" : "Retirada"}
                      </span>
                      {release.is_mandatory && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800">
                          Obrigatória
                        </span>
                      )}
                    </div>

                    {release.release_notes && (
                      <p className="text-xs text-[#65676B] line-clamp-2">
                        {release.release_notes}
                      </p>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-[#8A8D91] pt-1">
                      <span>Ficheiro: {release.file_name}</span>
                      <span>·</span>
                      <span>
                        {release.file_size_bytes
                          ? (release.file_size_bytes / 1048576).toFixed(2) + " MB"
                          : "Tamanho não informado"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
                    {release.status === "draft" && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => publishRelease(release.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Publicar Versão
                      </button>
                    )}

                    {release.status === "published" && (
                      <button
                        type="button"
                        onClick={() => retireRelease(release.id)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Retirar Versão
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ModernPublishProgressModal
        isOpen={loading}
        subtitle="A enviar e publicar versão da app Android."
      />
    </div>
  );
}

export function KonectaApkDownload({ supabase }: Props) {
  const [release, setRelease] = useState<Release | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const { isRunningInRealApp, isNativeAppInstalled, isRunningShortcut } = usePWAInstall();
  const isRealAppPresent = isRunningInRealApp || isNativeAppInstalled;

  useEffect(() => {
    async function loadLatest() {
      try {
        const { data, error } = await supabase
          .from("app_releases")
          .select("*")
          .eq("status", "published")
          .eq("platform", "android")
          .order("version_code", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) {
          setError("Não foi possível consultar a aplicação.");
          setLoading(false);
          return;
        }

        if (!data) {
          setError("Ainda não existe uma versão publicada para Android.");
          setLoading(false);
          return;
        }

        const item = data as Release;
        const { data: publicFile } = supabase.storage
          .from(item.storage_bucket)
          .getPublicUrl(item.storage_path);

        setRelease(item);
        setDownloadUrl(publicFile.publicUrl);
        setLoading(false);
      } catch (err: any) {
        setError("Erro ao carregar os dados da versão.");
        setLoading(false);
      }
    }

    void loadLatest();
  }, [supabase]);

  const handleDownload = async () => {
    if (!release || !downloadUrl || downloading) return;
    setDownloading(true);

    try {
      void supabase.from("app_download_events").insert({
        release_id: release.id,
        platform: "android",
        source: "konecta_site"
      });

      // Descarregamento seguro sem expor a URL na barra de navegação/hover
      const targetFilename = release.file_name || `KONECTA-${release.version}.apk`;
      await downloadFileSecurely(downloadUrl, targetFilename);
    } catch (err) {
      console.error("Falha no download:", err);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-6 text-center">
        <div className="space-y-3">
          <Loader2 size={32} className="animate-spin text-[#1877F2] mx-auto" />
          <p className="text-sm font-semibold text-[#65676B]">A carregar aplicação...</p>
        </div>
      </div>
    );
  }

  if (!release) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-6 text-center">
        <div className="max-w-md bg-white p-6 rounded-2xl border border-[#E4E6EB] space-y-3">
          <AlertCircle size={32} className="text-amber-500 mx-auto" />
          <h3 className="text-base font-bold text-[#1C1E21]">Disponibilidade de Aplicação</h3>
          <p className="text-xs text-[#65676B]">{error || "Nenhuma versão encontrada."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      {/* Hero Card */}
      <div className="bg-gradient-to-br from-[#0B1F44] to-[#123B83] text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src="/icon-192.png"
                alt="KONECTA App"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-lg border border-white/20 bg-[#0B1E3B] object-cover shrink-0"
              />
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold text-[#E7F3FF]">
                  <Smartphone size={14} />
                  <span>App Oficial Android</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  KONECTA App
                </h1>
                <p className="text-xs sm:text-sm text-gray-200 font-medium">
                  Ideias que unem. Pessoas que realizam.
                </p>
              </div>
            </div>
          </div>

          {isRealAppPresent && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-300/35 flex items-start gap-3 text-left">
              <CheckCircle size={20} className="text-emerald-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-white text-sm">
                  App KONECTA já instalada neste dispositivo
                </p>
                <p className="text-emerald-100 leading-relaxed">
                  {isRunningInRealApp
                    ? "Estás a utilizar a aplicação nativa oficial KONECTA neste momento."
                    : "Detetámos que a aplicação oficial KONECTA já está instalada no teu telemóvel (não se trata apenas de um atalho do navegador)."}
                </p>
              </div>
            </div>
          )}

          {!isRealAppPresent && isRunningShortcut && (
            <div className="p-3.5 rounded-2xl bg-amber-500/20 border border-amber-300/35 flex items-start gap-3 text-left">
              <AlertCircle size={20} className="text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-white text-sm">
                  Estás a usar um atalho do navegador
                </p>
                <p className="text-amber-100 leading-relaxed">
                  Este ícone é apenas um atalho Web e não a App oficial instalada no Android. Descarrega abaixo para instalar a App KONECTA real.
                </p>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-4 text-xs text-gray-300">
            <span>Versão: <strong className="text-white">{release.version}</strong></span>
            <span>·</span>
            {release.file_size_bytes && (
              <span>Tamanho: <strong className="text-white">{(release.file_size_bytes / 1048576).toFixed(2)} MB</strong></span>
            )}
            <span>·</span>
            <span className="flex items-center gap-1">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Verificado</span>
            </span>
          </div>

          {release.release_notes && (
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-200 space-y-1">
              <span className="font-bold text-white block">Novidades da versão:</span>
              <p className="leading-relaxed">{release.release_notes}</p>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className={`w-full sm:w-auto px-8 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2.5 transition-all active:scale-95 cursor-pointer ${
                isRealAppPresent
                  ? "bg-white/15 hover:bg-white/25 text-white border border-white/25"
                  : "bg-[#1877F2] hover:bg-[#0866D1] text-white shadow-lg shadow-blue-500/30"
              }`}
            >
              {downloading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>A preparar transferência segura...</span>
                </>
              ) : isRealAppPresent ? (
                <>
                  <RefreshCw size={18} />
                  <span>ATUALIZAR OU BAIXAR APP NOVAMENTE</span>
                </>
              ) : (
                <>
                  <Download size={18} />
                  <span>BAIXAR KONECTA APP</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Instructions Card */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-[#1C1E21] flex items-center gap-2">
          <FileText size={16} className="text-[#1877F2]" />
          <span>Instruções de Instalação da App</span>
        </h3>
        <ol className="text-xs text-[#65676B] space-y-2 list-decimal list-inside leading-relaxed">
          <li>Clica no botão <strong>BAIXAR KONECTA APP</strong> para transferir o instalador diretamente para o teu telemóvel.</li>
          <li>Quando a transferência terminar, toca no ficheiro descarregado a partir das notificações ou pasta de Transferências.</li>
          <li>Se o Android solicitar autorização para instalar aplicações para este navegador, concede a permissão.</li>
          <li>Conclui a instalação e abre a App KONECTA para acederes a toda a rede.</li>
        </ol>
      </div>
    </div>
  );
}
