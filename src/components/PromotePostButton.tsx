import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Megaphone, X } from "lucide-react";
import { useHideBottomNav } from "../context/UIContext";
import { refreshPinnedItems } from "../lib/pinnedContent";
import { KonectaCardPayment } from "./KonectaCardPayment";
import { KonectaTurnstile } from "./KonectaTurnstile";

import type { PromotionTargetType } from "../lib/promotionHelper";

type Props = {
  postId?: string;
  supabase: SupabaseClient;
  targetType?: PromotionTargetType;
  targetId?: string;
  buttonLabel?: string;
  modalTitle?: string;
  benefitText?: string;
  variant?: "default" | "compact" | "gold";
  className?: string;
  ensurePostId?: () => Promise<string | null>;
};

const PROMOTION_OPTIONS = [
  { hours: 24, name: "Destaque Rápido", label: "1 dia", price: "US$ 0,25" },
  { hours: 48, name: "Destaque Curto", label: "48 horas", price: "US$ 2,00" },
  { hours: 72, name: "Destaque Essencial", label: "3 dias", price: "US$ 3,00" },
  { hours: 96, name: "Destaque Prolongado", label: "4 dias", price: "US$ 5,00" },
  { hours: 144, name: "Destaque Semanal+", label: "6 dias", price: "US$ 7,00" },
  { hours: 168, name: "Destaque Semanal", label: "7 dias", price: "US$ 9,00" },
  { hours: 720, name: "Destaque Mensal", label: "30 dias", price: "US$ 20,00" },
];

export function localizePromotionError(rawMessage: string, status?: number): string {
  const trimmed = rawMessage.trim();
  const lower = trimmed.toLowerCase();

  if (
    status === 401 ||
    lower.includes("authentication required") ||
    lower.includes("invalid jwt") ||
    lower.includes("jwt expired") ||
    lower === "unauthorized"
  ) {
    return "A tua sessão expirou ou não está autenticada. Inicia sessão novamente e tenta de novo.";
  }

  if (lower.includes("paypal_oauth") || lower.includes("paypal_credentials") || lower.includes("paypal_access_token") || lower.includes("oauth")) {
    return "A autenticação do servidor PayPal falhou temporariamente. Verifica a configuração PayPal e tenta novamente.";
  }

  if (lower.includes("only promote your own") || status === 403) {
    return "Só podes promover conteúdos criados pela tua conta.";
  }

  if (lower.includes("post not found") || status === 404) {
    return "Conteúdo não encontrado. Atualiza a página e tenta novamente.";
  }

  if (lower.includes("failed to send a request to the edge function")) {
    return "Não foi possível contactar o servidor de pagamentos. Verifica a tua ligação e tenta novamente.";
  }

  return trimmed;
}

/**
 * Extrai a mensagem real devolvida pela Edge Function sem expor credenciais ou tokens.
 */
export async function getDetailedError(error: any): Promise<string> {
  const response = error?.context;

  if (response && typeof response === "object") {
    const status = typeof response.status === "number" ? response.status : undefined;
    try {
      let responseText = "";
      if (typeof response.clone === "function") {
        responseText = await response.clone().text();
      } else if (typeof response.text === "function") {
        responseText = await response.text();
      }

      if (responseText) {
        try {
          const body = JSON.parse(responseText);
          const serverMessage =
            body?.error ||
            body?.message ||
            body?.details ||
            body?.hint;

          if (typeof serverMessage === "string" && serverMessage.trim()) {
            return localizePromotionError(serverMessage, status);
          }

          return localizePromotionError(
            status ? `Erro HTTP ${status}: ${responseText}` : responseText,
            status
          );
        } catch {
          return localizePromotionError(
            status ? `Erro HTTP ${status}: ${responseText}` : responseText,
            status
          );
        }
      }

      if (status) {
        return localizePromotionError(`O servidor devolveu o erro HTTP ${status}.`, status);
      }
    } catch {
      if (status) {
        return localizePromotionError(`O servidor devolveu o erro HTTP ${status}.`, status);
      }
    }
  }

  if (typeof error?.message === "string" && error.message.trim()) {
    if (error.message.includes("non-2xx status code")) {
      return "O servidor de pagamentos recusou o pedido. Verifica a tua sessão e tenta novamente.";
    }
    return localizePromotionError(error.message);
  }

  return "Não foi possível iniciar a promoção. Tenta novamente.";
}

export async function getValidAccessToken(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    let session = sessionData?.session ?? null;

    const expiresAtMs = session?.expires_at ? session.expires_at * 1000 : 0;
    const needsRefresh =
      !session?.access_token ||
      (expiresAtMs > 0 && expiresAtMs <= Date.now() + 60_000);

    if (needsRefresh) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed?.session?.access_token) {
        session = refreshed.session;
      }
    }

    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function invokePromotionCheckout(
  supabase: SupabaseClient,
  body: Record<string, unknown>
): Promise<any> {
  const accessToken = await getValidAccessToken(supabase);
  if (!accessToken) {
    throw new Error("Inicia sessão novamente para continuar com a promoção.");
  }

  let result = await supabase.functions.invoke("promotion-checkout", {
    body,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const firstStatus = (result.error as any)?.context?.status;
  if (result.error && firstStatus === 401) {
    try {
      const { data: refreshed } = await supabase.auth.refreshSession();
      const freshToken = refreshed?.session?.access_token;
      if (freshToken) {
        result = await supabase.functions.invoke("promotion-checkout", {
          body,
          headers: {
            Authorization: `Bearer ${freshToken}`,
          },
        });
      }
    } catch {
      // Keep original result for detailed error formatting below.
    }
  }

  if (result.error) {
    throw result.error;
  }

  return result.data;
}

const DEFAULT_TITLES: Record<PromotionTargetType, string> = {
  post: "Promover publicação",
  video: "Promover vídeo",
  organization: "Promover organização",
  writer: "Promover escritor",
  book: "Promover obra literária",
};

/**
 * BOTÃO E FLUXO EM ECRÃ INTEIRO DE PROMOÇÃO
 */
export function PromotePostButton({
  postId = "",
  supabase,
  targetType = "post",
  targetId,
  buttonLabel,
  modalTitle,
  benefitText,
  variant = "default",
  className = "",
  ensurePostId,
}: Props) {
  const instanceKey = `${targetType}-${targetId || postId || "item"}`;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"plan" | "confirm">("plan");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [resolvingTarget, setResolvingTarget] = useState(false);
  const [resolvedPostId, setResolvedPostId] = useState(postId);
  const [error, setError] = useState("");
  const [cardSuccessMessage, setCardSuccessMessage] = useState("");

  useEffect(() => {
    if (postId) setResolvedPostId(postId);
  }, [postId]);

  useHideBottomNav(`promote-post-${instanceKey}`, open);

  const currentOption = PROMOTION_OPTIONS[currentIndex] || PROMOTION_OPTIONS[0];
  const effectiveTitle = modalTitle || DEFAULT_TITLES[targetType] || "Promover publicação";
  const effectiveButtonLabel = buttonLabel || DEFAULT_TITLES[targetType] || "Promover publicação";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading && !resolvingTarget) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, resolvingTarget]);

  const handleOpen = (event: React.MouseEvent) => {
    event.stopPropagation();
    setError("");
    setCardSuccessMessage("");
    setStep("plan");
    setCurrentIndex(0);
    setDirection(1);
    if (postId) setResolvedPostId(postId);
    setOpen(true);
  };

  const handlePrevPlan = () => {
    if (loading || resolvingTarget || currentIndex === 0) return;
    setError("");
    setDirection(-1);
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNextPlan = () => {
    if (loading || resolvingTarget || currentIndex === PROMOTION_OPTIONS.length - 1) return;
    setError("");
    setDirection(1);
    setCurrentIndex((prev) => Math.min(PROMOTION_OPTIONS.length - 1, prev + 1));
  };

  const resolveBackingPost = async (): Promise<string | null> => {
    const direct = String(resolvedPostId || postId || "").trim();
    if (direct) return direct;
    if (!ensurePostId) return null;
    const ensured = await ensurePostId();
    const clean = String(ensured || "").trim();
    if (clean) {
      setResolvedPostId(clean);
      return clean;
    }
    return null;
  };

  const handleSelectPlan = async () => {
    if (resolvingTarget || loading) return;
    setError("");
    setCardSuccessMessage("");

    if (String(resolvedPostId || postId || "").trim()) {
      setStep("confirm");
      return;
    }

    if (!ensurePostId) {
      setError("Não foi possível identificar o conteúdo para promoção.");
      return;
    }

    setResolvingTarget(true);
    try {
      const id = await resolveBackingPost();
      if (!id) {
        setError("Inicia sessão e confirma os dados antes de promover.");
        return;
      }
      setStep("confirm");
    } catch (err: any) {
      setError(localizePromotionError(err?.message || "Não foi possível preparar a promoção."));
    } finally {
      setResolvingTarget(false);
    }
  };

  async function startPromotion() {
    if (loading || resolvingTarget) return;
    if (!captchaToken) { setError('Conclui a verificação de segurança antes de pagar.'); return; }

    setLoading(true);
    setError("");

    try {
      const cleanPostId = await resolveBackingPost();
      if (!cleanPostId) {
        setError("Não foi possível identificar o conteúdo.");
        setLoading(false);
        return;
      }

      const data = await invokePromotionCheckout(supabase, {
        action: "create",
        postId: cleanPostId,
        durationHours: currentOption.hours,
        turnstileToken: captchaToken,
      });

      if (!data) {
        throw new Error("O servidor não devolveu uma resposta.");
      }

      if (data.error) {
        throw new Error(String(data.error));
      }

      if (!data.approvalUrl || typeof data.approvalUrl !== "string") {
        throw new Error("O servidor não devolveu um link válido de pagamento.");
      }

      // Aceita apenas links HTTPS do PayPal.
      const paymentUrl = new URL(data.approvalUrl);

      if (
        paymentUrl.protocol !== "https:" ||
        !(
          paymentUrl.hostname === "paypal.com" ||
          paymentUrl.hostname.endsWith(".paypal.com")
        )
      ) {
        throw new Error("O endereço de pagamento não é válido.");
      }

      window.location.assign(paymentUrl.toString());
    } catch (err: any) {
      const message = await getDetailedError(err);
      console.warn("Aviso ao iniciar promoção:", message);
      setError(message);
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);
      setLoading(false);
    }
  }

  const fullscreenModal = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`promotion-title-${instanceKey}`}
      className="fixed inset-0 z-[9999] bg-white text-[#0B1F44] flex flex-col overflow-hidden"
      onClick={(event) => event.stopPropagation()}
    >
      {/* Top Bar */}
      <header className="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {step === "confirm" ? (
            <button
              type="button"
              onClick={() => {
                if (!loading && !resolvingTarget) {
                  setError("");
                  setCardSuccessMessage("");
                  setStep("plan");
                }
              }}
              disabled={loading || resolvingTarget}
              className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-semibold text-[#0B1F44] hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <ArrowLeft size={18} />
              <span>Planos</span>
            </button>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-[#0B1F44] text-white flex items-center justify-center shrink-0">
              <Megaphone size={18} />
            </div>
          )}

          <div className="min-w-0">
            <h2
              id={`promotion-title-${instanceKey}`}
              className="text-base sm:text-lg font-bold text-[#0B1F44] truncate"
            >
              {effectiveTitle}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {step === "plan"
                ? `Plano ${currentIndex + 1} de ${PROMOTION_OPTIONS.length}`
                : "Confirmar plano e pagamento"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => !loading && !resolvingTarget && setOpen(false)}
          disabled={loading || resolvingTarget}
          aria-label="Fechar"
          className="min-h-[44px] min-w-[44px] rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors disabled:opacity-50"
        >
          <X size={20} />
        </button>
      </header>

      {/* Progress Bar */}
      <div className="shrink-0 h-1 w-full bg-slate-100">
        <div
          className="h-full bg-[#0B1F44] transition-all duration-300 ease-out"
          style={{
            width:
              step === "confirm"
                ? "100%"
                : `${((currentIndex + 1) / PROMOTION_OPTIONS.length) * 100}%`,
          }}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        {step === "plan" ? (
          <div className="flex-1 flex flex-col justify-between max-w-2xl w-full mx-auto px-5 sm:px-8 py-6 sm:py-10">
            {/* Step progress indicator */}
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-[#0B1F44]">
                Plano {currentIndex + 1} de {PROMOTION_OPTIONS.length}
              </span>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {PROMOTION_OPTIONS.map((opt, idx) => (
                  <span
                    key={opt.hours}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      idx === currentIndex
                        ? "w-7 bg-[#0B1F44]"
                        : idx < currentIndex
                          ? "w-2.5 bg-[#1877F2]/50"
                          : "w-2 bg-slate-200"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Single Plan Fullscreen Showcase */}
            <div className="flex-1 flex items-center justify-center py-8">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentOption.hours}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 36 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -36 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full text-center space-y-6"
                >
                  <div className="mx-auto w-16 h-16 rounded-2xl bg-[#0B1F44] text-white flex items-center justify-center shadow-lg">
                    <Megaphone size={28} />
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#1877F2]">
                      {currentOption.name}
                    </p>
                    <h3 className="text-4xl sm:text-5xl font-black text-[#0B1F44] tracking-tight">
                      {currentOption.label}
                    </h3>
                  </div>

                  <div className="py-5 border-y border-slate-100">
                    <p className="text-xs text-slate-500 mb-1">Valor do destaque</p>
                    <p className="text-4xl sm:text-5xl font-extrabold text-[#1877F2] tabular-nums">
                      {currentOption.price}
                    </p>
                  </div>

                  <p className="text-sm sm:text-base text-slate-600 max-w-md mx-auto leading-relaxed">
                    {benefitText
                      ? `${benefitText} Duração do destaque: ${currentOption.label}.`
                      : `Ganha prioridade visível na página de Destaques e no rodapé da plataforma KONECTA durante ${currentOption.label}.`}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Navigation & Select CTA */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
                >
                  <p className="font-bold">Não foi possível avançar com a promoção.</p>
                  <p className="mt-1 break-words">{error}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handlePrevPlan}
                  disabled={loading || resolvingTarget || currentIndex === 0}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-[#0B1F44] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={18} />
                  <span>Anterior</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextPlan}
                  disabled={loading || resolvingTarget || currentIndex === PROMOTION_OPTIONS.length - 1}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-[#0B1F44] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <span>Próximo</span>
                  <ChevronRight size={18} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleSelectPlan()}
                disabled={loading || resolvingTarget}
                className="w-full min-h-[52px] rounded-xl bg-[#0B1F44] hover:bg-[#123B83] text-white text-sm sm:text-base font-bold shadow-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {resolvingTarget ? "A preparar promoção..." : "Selecionar este plano"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between max-w-xl w-full mx-auto px-5 sm:px-8 py-6 sm:py-10 space-y-6">
            <div className="space-y-6">
              {/* Plan Confirmation Summary */}
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#1877F2]">
                      Resumo do plano selecionado
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold text-[#0B1F44] mt-1">
                      {currentOption.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => !loading && setStep("plan")}
                    disabled={loading}
                    className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#1877F2] hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                  >
                    Alterar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                  <div>
                    <span className="block text-xs text-slate-500">Duração</span>
                    <span className="text-base sm:text-lg font-bold text-[#0B1F44]">
                      {currentOption.label}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500">Preço total</span>
                    <span className="text-base sm:text-lg font-extrabold text-[#1877F2] tabular-nums">
                      {currentOption.price}
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  <p className="font-bold">Não foi possível iniciar o pagamento.</p>
                  <p className="mt-1 break-words">{error}</p>
                </div>
              )}

              {cardSuccessMessage && (
                <div
                  role="status"
                  className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-[#0B1F44] flex items-start gap-2.5"
                >
                  <CheckCircle2 size={18} className="text-[#1877F2] shrink-0 mt-0.5" />
                  <p className="font-medium">{cardSuccessMessage}</p>
                </div>
              )}

              <KonectaTurnstile resetKey={captchaResetKey} onToken={setCaptchaToken} />

              {/* Option 1: PayPal Checkout (Primary existing flow) */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void startPromotion()}
                  disabled={loading || !captchaToken}
                  className="w-full min-h-[52px] rounded-xl bg-[#0B1F44] hover:bg-[#123B83] px-5 text-sm sm:text-base font-bold text-white shadow-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading
                    ? "A abrir pagamento PayPal..."
                    : `Pagar com PayPal (${currentOption.price})`}
                </button>
              </div>

              {/* Option 2: Visa / Mastercard via PayPal SDK v6 (Rendered only if eligible) */}
              {resolvedPostId ? (
                <KonectaCardPayment
                  supabase={supabase}
                  postId={resolvedPostId}
                  durationHours={currentOption.hours}
                  priceLabel={currentOption.price}
                  turnstileToken={captchaToken}
                  onCaptchaConsumed={() => { setCaptchaToken(''); setCaptchaResetKey((n) => n + 1); }}
                  onSuccess={(msg) => {
                    setCardSuccessMessage(msg);
                    void refreshPinnedItems(true);
                    window.dispatchEvent(new CustomEvent("konecta-posts-updated"));
                  }}
                />
              ) : null}
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <p className="text-center text-xs text-slate-500">
                A promoção só é ativada após confirmação válida do pagamento pelo servidor PayPal.
              </p>
              <button
                type="button"
                onClick={() => !loading && setOpen(false)}
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-slate-500 hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  const buttonClasses =
    variant === "compact"
      ? "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0B1F44] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#123B83]"
      : variant === "gold"
        ? "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#B45309]"
        : "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0B1F44] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#123B83] sm:px-3.5 sm:py-2";

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`${buttonClasses} ${className}`.trim()}
      >
        <span aria-hidden="true">✦</span>
        <span>{effectiveButtonLabel}</span>
      </button>

      {fullscreenModal &&
        (typeof document !== "undefined"
          ? createPortal(fullscreenModal, document.body)
          : fullscreenModal)}
    </>
  );
}

/**
 * TRATAMENTO DO RETORNO DO PAYPAL
 * Deve ser utilizado uma única vez na aplicação.
 */
export function PayPalPromotionReturnHandler({
  supabase,
  onPromotionSuccess,
}: {
  supabase: SupabaseClient;
  onPromotionSuccess?: () => void;
}) {
  const started = useRef(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (started.current) return;

    const url = new URL(window.location.href);

    const result = url.searchParams.get("promotion");
    const orderId = url.searchParams.get("token");

    if (!result) return;

    started.current = true;

    if (result === "cancelled") {
      // Um cancelamento não exige captura; podemos limpar os parâmetros do retorno.
      url.searchParams.delete("promotion");
      url.searchParams.delete("token");
      window.history.replaceState({}, document.title, url.toString());
      setIsError(true);
      setMessage("Pagamento cancelado. A tua publicação não foi promovida.");
      return;
    }

    if (
      result !== "success" ||
      !orderId ||
      !/^[A-Za-z0-9_-]{4,128}$/.test(orderId.trim())
    ) {
      setIsError(true);
      setMessage("Não foi possível identificar a encomenda do pagamento.");
      return;
    }

    const cleanOrderId = orderId.trim();

    async function confirmPayment() {
      try {
        setIsError(false);
        setMessage("A confirmar o pagamento...");

        const data = await invokePromotionCheckout(supabase, {
          action: "capture",
          orderId: cleanOrderId,
        });

        if (!data) {
          throw new Error("O servidor não devolveu a confirmação do pagamento.");
        }

        if (data.error) {
          throw new Error(String(data.error));
        }

        if (data.status === "succeeded") {
          // Só removemos o token de retorno depois de a captura ser confirmada.
          // Se a rede falhar ou a captura ficar pendente, o utilizador pode recarregar
          // a página e repetir a confirmação com o mesmo orderId (idempotência no backend).
          url.searchParams.delete("promotion");
          url.searchParams.delete("token");
          window.history.replaceState({}, document.title, url.toString());
          setIsError(false);
          setMessage("Pagamento confirmado! A tua promoção está ativa.");
          void refreshPinnedItems(true);
          window.dispatchEvent(new CustomEvent("konecta-posts-updated"));
          onPromotionSuccess?.();
        } else {
          setIsError(false);
          setMessage(
            "A aprovação foi recebida, mas a confirmação final ainda está pendente. Não feches esta página; podes atualizar para tentar confirmar novamente."
          );
        }
      } catch (err: any) {
        const detail = await getDetailedError(err);

        console.warn("Aviso ao confirmar pagamento da promoção:", detail);

        setIsError(true);
        setMessage("O pagamento ainda não pôde ser confirmado. " + detail);
      }
    }

    void confirmPayment();
  }, [supabase, onPromotionSuccess]);

  if (!message) return null;

  const bannerContent = (
    <div
      role="status"
      className={`fixed bottom-5 left-4 right-4 z-[10000] mx-auto max-w-lg rounded-xl border p-4 text-sm font-medium shadow-xl ${
        isError
          ? "border-red-200 bg-white text-red-700"
          : "border-blue-200 bg-white text-slate-800"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="break-words">{message}</p>

        <button
          type="button"
          onClick={() => setMessage("")}
          aria-label="Fechar mensagem"
          className="shrink-0 font-bold text-[#0B1F44]"
        >
          Fechar
        </button>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(bannerContent, document.body);
  }
  return bannerContent;
}
