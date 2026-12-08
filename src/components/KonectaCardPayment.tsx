import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CreditCard } from "lucide-react";
import { getDetailedError, invokePromotionCheckout } from "./PromotePostButton";

declare global {
  interface Window {
    paypal?: {
      createInstance: (options: {
        clientToken: string;
        components: string[];
        pageType?: string;
      }) => Promise<any>;
    };
  }
}

let paypalSdkPromise: Promise<void> | null = null;

function loadPayPalSdkV6(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Ambiente indisponível."));
  }
  if (window.paypal) return Promise.resolve();
  if (paypalSdkPromise) return paypalSdkPromise;

  paypalSdkPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.paypal.com/web-sdk/v6/core"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          paypalSdkPromise = null;
          reject(new Error("Falha ao carregar PayPal."));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.paypal.com/web-sdk/v6/core";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      paypalSdkPromise = null;
      reject(new Error("Falha ao carregar PayPal."));
    };
    document.head.appendChild(script);
  });

  return paypalSdkPromise;
}

type Props = {
  supabase: SupabaseClient;
  postId: string;
  durationHours: number;
  priceLabel?: string;
  turnstileToken?: string;
  onCaptchaConsumed?: () => void;
  onSuccess?: (message: string) => void;
};

export function KonectaCardPayment({
  supabase,
  postId,
  durationHours,
  priceLabel,
  turnstileToken,
  onCaptchaConsumed,
  onSuccess,
}: Props) {
  const numberRef = useRef<HTMLDivElement>(null);
  const expiryRef = useRef<HTMLDivElement>(null);
  const cvvRef = useRef<HTMLDivElement>(null);

  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [cardSession, setCardSession] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        await loadPayPalSdkV6();

        const data = await invokePromotionCheckout(supabase, {
          action: "client-token",
        });

        if (!data?.clientToken) {
          if (!cancelled) setAvailable(false);
          return;
        }

        const sdk = await window.paypal!.createInstance({
          clientToken: data.clientToken,
          components: ["paypal-payments", "card-fields"],
          pageType: "checkout",
        });

        const eligibility = await sdk.findEligibleMethods({
          currencyCode: "USD",
        });

        const cardAvailable = Boolean(eligibility?.isEligible?.("advanced_cards"));
        if (!cardAvailable) {
          if (!cancelled) setAvailable(false);
          return;
        }

        const session = sdk.createCardFieldsOneTimePaymentSession();

        const number = session.createCardFieldsComponent({
          type: "number",
          placeholder: "Número do cartão",
        });

        const expiry = session.createCardFieldsComponent({
          type: "expiry",
          placeholder: "MM/AA",
        });

        const cvv = session.createCardFieldsComponent({
          type: "cvv",
          placeholder: "CVV",
        });

        if (cancelled) return;

        if (numberRef.current) {
          numberRef.current.innerHTML = "";
          numberRef.current.appendChild(number);
        }
        if (expiryRef.current) {
          expiryRef.current.innerHTML = "";
          expiryRef.current.appendChild(expiry);
        }
        if (cvvRef.current) {
          cvvRef.current.innerHTML = "";
          cvvRef.current.appendChild(cvv);
        }

        setCardSession(session);
        setAvailable(true);
      } catch {
        // Se o cartão não estiver disponível ou não houver clientToken, mantém apenas PayPal sem forçar erro visual.
        if (!cancelled) setAvailable(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void initialize();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function payWithCard() {
    if (!cardSession || paying) return;
    if (!turnstileToken) { setIsError(true); setMessage('Conclui a verificação de segurança antes de pagar.'); return; }

    setPaying(true);
    setMessage("");
    setIsError(false);

    try {
      const order = await invokePromotionCheckout(supabase, {
        action: "create",
        postId,
        durationHours,
        turnstileToken,
      });
      onCaptchaConsumed?.();

      if (!order?.orderId) {
        throw new Error(
          order?.error ? String(order.error) : "Não foi possível criar a ordem de pagamento."
        );
      }

      const result = await cardSession.submit(order.orderId);

      if (result?.state === "canceled") {
        setIsError(false);
        setMessage("Pagamento cancelado. Podes tentar novamente.");
        return;
      }

      if (result?.state !== "succeeded") {
        throw new Error(result?.data?.message || "O cartão não foi aprovado.");
      }

      const capture = await invokePromotionCheckout(supabase, {
        action: "capture",
        orderId: result?.data?.orderId || order.orderId,
      });

      if (capture?.error) {
        throw new Error(String(capture.error));
      }

      const successText =
        capture?.status === "succeeded"
          ? "Pagamento confirmado! A tua promoção será ativada."
          : "Pagamento recebido. Aguardando confirmação segura do PayPal.";

      setIsError(false);
      setMessage(successText);
      if (capture?.status === "succeeded") {
        onSuccess?.(successText);
      }
    } catch (err: any) {
      const detail = await getDetailedError(err);
      setIsError(true);
      setMessage(detail || "Não foi possível concluir o pagamento com cartão.");
    } finally {
      setPaying(false);
    }
  }

  if (loading || !available) {
    return null;
  }

  return (
    <div className="konecta-card-payment space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard size={18} className="text-[#0B1F44]" />
          <h4 className="text-sm sm:text-base font-bold text-[#0B1F44]">
            Pagar com cartão Visa / Mastercard
          </h4>
        </div>
        <span className="text-xs font-semibold text-slate-500">Visa · Mastercard</span>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-600">Número do cartão</label>
        <div
          ref={numberRef}
          className="paypal-card-field min-h-[44px] rounded-xl border border-slate-300 bg-white p-2.5"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-600">Validade</label>
          <div
            ref={expiryRef}
            className="paypal-card-field min-h-[44px] rounded-xl border border-slate-300 bg-white p-2.5"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-600">CVV</label>
          <div
            ref={cvvRef}
            className="paypal-card-field min-h-[44px] rounded-xl border border-slate-300 bg-white p-2.5"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={payWithCard}
        disabled={paying || !turnstileToken}
        className="w-full min-h-[48px] rounded-xl border border-[#0B1F44] bg-white hover:bg-slate-50 px-4 text-sm font-bold text-[#0B1F44] transition-colors disabled:opacity-50"
      >
        {paying
          ? "A processar cartão..."
          : priceLabel
            ? `Pagar ${priceLabel} com cartão`
            : "Pagar com cartão"}
      </button>

      {message && (
        <p
          role="status"
          className={`text-xs font-medium ${isError ? "text-red-600" : "text-[#0B1F44]"}`}
        >
          {message}
        </p>
      )}

      <p className="text-center text-[11px] text-slate-400">
        Campos hospedados com segurança pelo PayPal.
      </p>
    </div>
  );
}
