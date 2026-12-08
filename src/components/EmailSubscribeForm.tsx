import React, { useId, useState } from 'react';
import { Mail } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useUI } from '../context/UIContext';
import { KonectaTurnstile } from './KonectaTurnstile';

/**
 * Passo 1 do double opt-in: envia o email para a função `email-subscribe`,
 * que guarda a subscrição como "pending" e envia o link de confirmação.
 */
export const EmailSubscribeForm: React.FC<{ variant?: 'footer' | 'featured' }> = ({ variant = 'footer' }) => {
  const { showToast } = useUI();
  const inputId = useId();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim();
    if (!clean || loading) return;
    if (!captchaToken) { showToast('Conclui a verificação de segurança para subscrever.', 'info'); return; }
    if (!consent) {
      showToast('Aceita receber emails da KONECTA para continuares.', 'info');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('email-subscribe', {
        body: { email: clean, consent: true, consent_source: variant, turnstileToken: captchaToken },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);
      setSent(true);
      setEmail('');
      showToast('Enviámos um link de confirmação para o teu email.', 'success');
    } catch (err: any) {
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);
      showToast(err?.message || 'Não foi possível subscrever agora.', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <p className={`${variant === 'featured' ? 'text-sm' : 'text-xs'} text-[#25623F] flex items-center gap-1.5`} role="status">
        <Mail size={13} className="text-[#1877F2] shrink-0" />
        Verifica o teu email e clica no link para confirmar a subscrição.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`flex flex-col gap-2 w-full ${variant === 'featured' ? 'max-w-none' : 'lg:max-w-md'}`}>
      <div className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Email para novidades da KONECTA
        </label>
        <input
          id={inputId}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="O teu email para novidades"
          className={`flex-1 min-w-0 ${variant === 'featured' ? 'h-11 px-3.5 text-sm' : 'h-9 px-3 text-xs'} rounded-lg border border-[#D7E0ED] bg-white text-[#1C1E21] focus:outline-none focus:border-[#1877F2]`}
        />
        <button
          type="submit"
          disabled={loading || !captchaToken}
          className={`${variant === 'featured' ? 'h-11 px-5 text-sm' : 'h-9 px-4 text-xs'} rounded-lg bg-[#1877F2] text-white font-semibold disabled:opacity-60 whitespace-nowrap`}
        >
          {loading ? 'A enviar…' : 'Subscrever'}
        </button>
      </div>
      <KonectaTurnstile resetKey={captchaResetKey} onToken={setCaptchaToken} />
      <label className={`flex items-start gap-2 ${variant === 'featured' ? 'text-xs' : 'text-[11px]'} text-[#65676B] cursor-pointer`}>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 shrink-0"
        />
        <span>Aceito receber emails da KONECTA e posso cancelar a qualquer momento.</span>
      </label>
    </form>
  );
};
