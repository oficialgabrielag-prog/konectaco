import React, { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Mail, Send, FileCode2, Eye, CheckCircle2, AlertCircle, Loader2, Sparkles } from "lucide-react";

type Props = {
  supabase: SupabaseClient;
};

const KONECTA_CAMPAIGN_TEMPLATE = `
  <div style="margin:0;padding:0;background:#f2f5fa;font-family:Arial,sans-serif;">
    <div style="max-width:640px;margin:auto;background:#ffffff;">
      <div style="background:#071b49;padding:28px;text-align:center;">
        <div style="font-size:32px;font-weight:900;color:#ffffff;letter-spacing:2px;">
          KONECTA
        </div>
        <div style="color:#f5c542;font-size:12px;margin-top:8px;">
          IDEIAS QUE UNEM. PESSOAS QUE REALIZAM.
        </div>
      </div>

      <div style="padding:30px 25px;">
        <div style="background:#eaf0fa;border-radius:12px;padding:28px 20px;text-align:center;">
          <h1 style="color:#071b49;font-size:28px;margin:0 0 14px;">
            As ideias que transformam Angola começam aqui.
          </h1>
          <p style="color:#45536b;line-height:1.7;margin:0;">
            Descubra pessoas, projetos, organizações e oportunidades
            que estão a construir novas possibilidades.
          </p>
        </div>

        <div style="padding:25px 0;color:#25334b;line-height:1.8;">
          <h2 style="color:#071b49;">Olá, comunidade KONECTA!</h2>
          <p>
            Temos novidades para partilhar contigo.
            Continua ligado à plataforma e acompanha as iniciativas
            que aproximam pessoas e ideias em Angola.
          </p>
          <div style="text-align:center;margin:28px 0;">
            <a href="https://www.konectaangola.online"
              style="display:inline-block;background:#09265f;color:#ffffff;
              text-decoration:none;padding:15px 28px;border-radius:8px;
              font-weight:bold;">
              Explorar KONECTA
            </a>
          </div>
        </div>
      </div>

      <div style="background:#071b49;color:#ffffff;text-align:center;padding:25px 18px;">
        <p style="color:#f5c542;font-weight:bold;">
          IDEIAS QUE UNEM. PESSOAS QUE REALIZAM.
        </p>
        <p style="font-size:12px;line-height:1.7;color:#dce5f5;">
          KONECTA Angola<br/>
          Uma plataforma para conectar pessoas, ideias e organizações.
        </p>
        <div style="overflow:hidden;white-space:nowrap;margin-top:20px;
          border-top:1px solid #334b79;padding-top:15px;">
          <span style="display:inline-block;animation:konecta-marquee 18s linear infinite;">
            KONECTA • INOVAÇÃO • COMUNIDADE • OPORTUNIDADES • ANGOLA •
            KONECTA • INOVAÇÃO • COMUNIDADE • OPORTUNIDADES • ANGOLA •
          </span>
        </div>
        <p style="font-size:11px;color:#c4cee0;margin-top:20px;">
          Recebeste esta mensagem porque subscreveste as comunicações KONECTA.
          Para cancelar a inscrição, utiliza o link de cancelamento da plataforma.
        </p>
      </div>
    </div>
  </div>

  <style>
    @keyframes konecta-marquee {
      from { transform: translateX(100%); }
      to { transform: translateX(-100%); }
    }
    @media (prefers-reduced-motion: reduce) {
      span { animation: none !important; }
    }
  </style>`;

export function EmailCampaigns({ supabase }: Props) {
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    type: "info" | "success" | "error";
  } | null>(null);
  const [result, setResult] = useState<{
    total: number;
    sent: number;
    failed: number;
    failures?: string[];
  } | null>(null);

  const useTemplate = () => {
    setHtml(KONECTA_CAMPAIGN_TEMPLATE);
    setStatusMessage({
      text: "Modelo KONECTA carregado. Personaliza o conteúdo antes de enviar.",
      type: "info",
    });
  };

  const requestSend = () => {
    if (!subject.trim() || !html.trim()) {
      setStatusMessage({
        text: "Preenche o assunto e o conteúdo da campanha.",
        type: "error",
      });
      return;
    }
    setConfirmOpen(true);
  };

  const sendCampaign = async () => {
    setConfirmOpen(false);
    setSending(true);
    setStatusMessage(null);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke(
        "send-email-campaign",
        {
          body: { subject, html },
        }
      );

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setResult({
        total: data.total,
        sent: data.sent,
        failed: data.failed,
        failures: Array.isArray(data.failures) ? data.failures : undefined,
      });

      setStatusMessage({
        text:
          data.failed === 0
            ? "Campanha enviada com sucesso."
            : "Envio concluído com algumas falhas. Consulta os detalhes.",
        type: data.failed === 0 ? "success" : "info",
      });
    } catch (error: any) {
      let details = "";

      if (error?.context) {
        try {
          const response = error.context;
          details = await response.text();
        } catch {
          details = "";
        }
      }

      console.error("ERRO CAMPANHA:", error, details);

      setStatusMessage({
        text:
          details || error?.message || "Erro desconhecido ao enviar campanha.",
        type: "error",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#1877F2] font-bold text-xs uppercase tracking-wider mb-1">
            <Mail size={15} />
            <span>Comunicação Institucional</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#09265f] tracking-tight">
            Campanhas de Email
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] mt-1">
            Comunicação oficial com os subscritores da comunidade KONECTA com consentimento validado no servidor.
          </p>
        </div>

        <button
          type="button"
          onClick={useTemplate}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#09265f] hover:bg-[#0B1F44] text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
        >
          <Sparkles size={14} className="text-[#f5c542]" />
          <span>Carregar modelo KONECTA</span>
        </button>
      </div>

      {/* Form Container */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs space-y-5">
        <div>
          <label
            htmlFor="campaign-subject"
            className="block text-xs font-bold text-[#10234b] mb-1.5"
          >
            Assunto do email <span className="text-red-500">*</span>
          </label>
          <input
            id="campaign-subject"
            type="text"
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Ex.: Novidades da KONECTA"
            className="w-full h-11 px-3.5 bg-white border border-[#d5ddeb] rounded-xl text-sm text-[#14264b] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] transition-all"
          />
        </div>

        <div>
          <label
            htmlFor="campaign-html"
            className="flex items-center gap-1.5 text-xs font-bold text-[#10234b] mb-1.5"
          >
            <FileCode2 size={14} className="text-[#1877F2]" />
            <span>Conteúdo HTML da campanha <span className="text-red-500">*</span></span>
          </label>
          <textarea
            id="campaign-html"
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            placeholder="Carrega o modelo ou escreve o conteúdo HTML..."
            rows={14}
            className="w-full p-3.5 bg-white border border-[#d5ddeb] rounded-xl text-xs sm:text-sm font-mono text-[#14264b] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] transition-all resize-y min-h-[260px]"
          />
        </div>

        {html.trim() && (
          <div className="space-y-2 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#65676B] flex items-center gap-1.5">
              <Eye size={14} className="text-[#1877F2]" />
              <span>Pré-visualização Segura</span>
            </h3>
            <div className="border border-[#d7deea] rounded-xl overflow-hidden bg-white">
              <iframe
                title="Pré-visualização da campanha"
                srcDoc={html}
                sandbox=""
                className="w-full h-[480px] border-0 bg-white"
              />
            </div>
          </div>
        )}

        {/* Inline Confirmation Prompt (avoids window.confirm inside iframe) */}
        {confirmOpen && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-900 font-semibold">
              Enviar esta campanha para todos os subscritores com consentimento válido?
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void sendCampaign()}
                className="px-4 py-2 rounded-lg bg-[#09265f] hover:bg-[#0B1F44] text-white text-xs font-bold cursor-pointer"
              >
                Confirmar Envio
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={requestSend}
          disabled={sending}
          className="w-full py-3.5 px-5 rounded-xl bg-[#09265f] hover:bg-[#0B1F44] disabled:bg-[#7d8aa5] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
        >
          {sending ? (
            <>
              <Loader2 size={17} className="animate-spin" />
              <span>A enviar campanha...</span>
            </>
          ) : (
            <>
              <Send size={16} />
              <span>Enviar campanha</span>
            </>
          )}
        </button>

        {statusMessage && (
          <div
            role="status"
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              statusMessage.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : statusMessage.type === "error"
                ? "bg-rose-50 text-rose-800 border border-rose-200"
                : "bg-blue-50 text-blue-800 border border-blue-200"
            }`}
          >
            {statusMessage.type === "error" ? (
              <AlertCircle size={16} className="shrink-0" />
            ) : (
              <CheckCircle2 size={16} className="shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {result && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-3 gap-3 bg-[#f4f6fb] rounded-xl p-4 border border-[#d7deea]">
              <div>
                <div className="text-xl font-black text-[#09265f] tabular-nums">
                  {result.total}
                </div>
                <div className="text-xs font-semibold text-[#65676B]">
                  Destinatários
                </div>
              </div>
              <div>
                <div className="text-xl font-black text-emerald-700 tabular-nums">
                  {result.sent}
                </div>
                <div className="text-xs font-semibold text-[#65676B]">
                  Enviados
                </div>
              </div>
              <div>
                <div className="text-xl font-black text-rose-600 tabular-nums">
                  {result.failed}
                </div>
                <div className="text-xs font-semibold text-[#65676B]">
                  Falhas
                </div>
              </div>
            </div>

            {result.failures && result.failures.length > 0 && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                <p className="font-bold">Detalhes das falhas:</p>
                <ul className="list-disc list-inside space-y-0.5 font-mono text-[11px]">
                  {result.failures.map((f, i) => (
                    <li key={i} className="truncate">{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
