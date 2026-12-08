import React, { useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";

const SITE_KEY = (import.meta as any).env?.VITE_TURNSTILE_SITE_KEY || "0x4AAAAAAGgUz0p-NMolDnFR";

type Props = { onToken: (token: string) => void; resetKey?: number; className?: string };

export function KonectaTurnstile({ onToken, resetKey = 0, className = "" }: Props) {
  const [verificationError, setVerificationError] = useState(false);
  return (
    <div className={className} aria-label="Verificação de segurança">
      <Turnstile
        key={resetKey}
        siteKey={SITE_KEY}
        options={{ theme: "light", language: "pt-PT" }}
        onSuccess={(token) => { setVerificationError(false); onToken(token); }}
        onExpire={() => { onToken(""); setVerificationError(true); }}
        onError={() => { onToken(""); setVerificationError(true); }}
      />
      {verificationError && (
        <p role="alert" aria-live="polite" className="mt-2 text-sm text-red-600">
          Não foi possível carregar a verificação de segurança. Verifica a ligação à internet e actualiza a página.
        </p>
      )}
    </div>
  );
}
