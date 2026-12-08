import React, { useState } from 'react';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { d1Client } from '../lib/d1Client';
import { KonectaCompanyPlatforms } from '../components/KonectaCompanyPlatforms';
import { KonectaTurnstile } from '../components/KonectaTurnstile';

interface LoginProps {
  onSuccess: (user: any) => void;
  onNavigateRegister: () => void;
  onBack: () => void;
  onNavigateDownloadApp?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onSuccess, onNavigateRegister, onBack, onNavigateDownloadApp }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    if (!captchaToken) {
      setError('Confirma a verificação de segurança antes de entrar.');
      setLoading(false);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError('Por favor, preencha o e-mail e a palavra-passe.');
      setLoading(false);
      return;
    }

    try {
      const d1Res = await d1Client.auth.login({ email: cleanEmail, password, captchaToken });

      if (d1Res.data?.user) {
        onSuccess(d1Res.data.user);
        setLoading(false);
        return;
      }

      if (d1Res.error) {
        if (d1Res.error.message?.includes('Email not confirmed')) {
          setError('Por favor, confirme o seu e-mail através da ligação enviada para a sua caixa de correio antes de iniciar sessão.');
        } else if (d1Res.error.message?.includes('Invalid login credentials')) {
          setError('E-mail ou palavra-passe incorretos.');
        } else {
          setError(d1Res.error.message || 'Erro na autenticação.');
        }
      } else {
        setError('Não foi possível autenticar o utilizador. Verifique as suas credenciais.');
      }
    } catch (err: any) {
      setError(err?.message || 'Erro de conexão com o servidor. Tente novamente.');
    } finally {
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-white text-[#17243B] flex flex-col font-sans">
      <header className="h-[72px] flex items-center justify-between px-5 sm:px-8 border-b border-[#EEF0F4] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-[43px] h-[43px] rounded-full bg-[#1877F2] text-white grid place-items-center text-[27px] font-extrabold shrink-0">
            K
          </div>
          <div className="min-w-0">
            <h1 className="text-[22px] font-extrabold text-[#1877F2] tracking-[-0.6px] leading-none m-0">
              KONECTA
            </h1>
            <p className="text-[12px] text-[#737D8C] m-0 mt-0.5 truncate">
              A tua rede de conexão e oportunidades.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 text-sm font-medium text-[#7A8493] hover:text-[#17243B] transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft size={16} />
          <span>Voltar</span>
        </button>
      </header>

      <div className="w-full max-w-[460px] mx-auto my-auto px-6 py-8 sm:py-10 space-y-7">
        <div className="space-y-2">
          <span className="block text-[13px] font-semibold text-[#1877F2]">
            Bem-vindo de volta
          </span>
          <h2 className="text-[30px] font-bold tracking-tight leading-tight text-[#17243B] m-0">
            Entra na tua conta
          </h2>
          <p className="text-[15px] text-[#737D8C] leading-relaxed m-0">
            Liga-te a pessoas, ideias e oportunidades em Angola.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 border border-red-200 rounded-[10px] text-[13px] bg-red-50 text-red-700"
          >
            <p className="font-semibold flex items-start gap-2.5 m-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-[13px] font-semibold text-[#17243B]"
            >
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setError(null);
                setEmail(e.target.value);
              }}
              placeholder="O teu endereço de e-mail"
              className="w-full px-4 py-3.5 border border-[#DDE2EA] rounded-[10px] text-[15px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-[13px] font-semibold text-[#17243B]"
            >
              Palavra-passe
            </label>
            <input
              id="login-password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setError(null);
                setPassword(e.target.value);
              }}
              placeholder="A tua palavra-passe"
              className="w-full px-4 py-3.5 border border-[#DDE2EA] rounded-[10px] text-[15px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
            />
          </div>

          <KonectaTurnstile resetKey={captchaResetKey} onToken={setCaptchaToken} />

          <button
            type="submit"
            disabled={loading}
            className={`w-full min-h-[52px] mt-2 rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-[16px] font-semibold transition-colors cursor-pointer ${
              loading ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            {loading ? 'A verificar credenciais...' : 'Entrar na KONECTA →'}
          </button>
        </form>

        <div className="text-center text-[14px] text-[#64748B]">
          Ainda não tens conta?{' '}
          <button
            type="button"
            onClick={onNavigateRegister}
            className="font-semibold text-[#1877F2] hover:underline cursor-pointer"
          >
            Criar conta gratuita
          </button>
        </div>

        {onNavigateDownloadApp && (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={onNavigateDownloadApp}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DDE2EA] hover:border-[#1877F2]/50 hover:bg-[#F0F6FF] text-xs font-semibold text-[#17243B] transition-colors cursor-pointer"
            >
              <img src="/icon-192.png" alt="App KONECTA" className="w-5 h-5 rounded-md object-cover" />
              <span>Baixar App KONECTA para Android</span>
            </button>
          </div>
        )}

        <KonectaCompanyPlatforms variant="login" />
      </div>
    </main>
  );
};

