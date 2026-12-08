import React, { useState } from 'react';
import { d1Client } from '../lib/d1Client';
import KonectaOnboarding, { KonectaOnboardingFormData } from '../components/KonectaOnboarding';
import { KonectaTurnstile } from '../components/KonectaTurnstile';

interface RegisterProps {
  onSuccess: (user: any) => void;
  onNavigateLogin: () => void;
  onBack: () => void;
}

export const Register: React.FC<RegisterProps> = ({ onSuccess, onNavigateLogin, onBack }) => {
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleOnboardingRegister = async (data: KonectaOnboardingFormData) => {
    setError(null);
    setSuccessMessage(null);
    if (!captchaToken) {
      setError(
        data.language === 'en'
          ? 'Complete the security check before registering.'
          : 'Conclui a verificação de segurança antes de criar a conta.'
      );
      return;
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const cleanFullName = data.fullName.trim() || cleanEmail.split('@')[0];
    const cleanUsername = data.username.trim().replace(/^@+/, '');

    if (!cleanEmail || !data.password || data.password.length < 6) {
      setError(
        data.language === 'en'
          ? 'Please enter a valid email and a password with at least 6 characters.'
          : 'Por favor, insira um e-mail válido e uma palavra-passe com pelo menos 6 caracteres.'
      );
      return;
    }

    try {
      const d1Res = await d1Client.auth.register({
        email: cleanEmail,
        password: data.password,
        full_name: cleanFullName,
        username: cleanUsername,
        province: data.city || 'Luanda',
        municipality: data.municipality || '',
        language: data.language,
        captchaToken
      });
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);

      if (d1Res.data?.user) {
        if (d1Res.data?.session) {
          onSuccess(d1Res.data.user);
          return;
        }
        setSuccessMessage(
          data.language === 'en'
            ? 'Account created! Please check your email to confirm your registration and then sign in.'
            : 'Conta criada com sucesso! Verifique o seu e-mail para confirmar o registo e em seguida inicie sessão.'
        );
        return;
      }

      if (d1Res.error) {
        if (
          d1Res.error.status === 409 ||
          d1Res.error.message?.includes('already registered') ||
          d1Res.error.message?.includes('já está registado')
        ) {
          setError(
            data.language === 'en'
              ? 'This email is already registered. Please try signing in.'
              : 'Este e-mail já está registado. Por favor, tente iniciar sessão.'
          );
        } else {
          setError(
            d1Res.error.message ||
              (data.language === 'en'
                ? 'Could not complete registration.'
                : 'Não foi possível concluir o registo.')
          );
        }
      } else {
        setError(
          data.language === 'en'
            ? 'Could not complete registration. Please try again.'
            : 'Não foi possível concluir o registo. Tente novamente.'
        );
      }
    } catch (err: any) {
      setCaptchaToken('');
      setCaptchaResetKey((n) => n + 1);
      setError(
        err?.message ||
          (data.language === 'en'
            ? 'Connection error. Please try again.'
            : 'Erro de conexão com o sistema. Tente novamente.')
      );
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center gap-4 px-4">
      <KonectaTurnstile resetKey={captchaResetKey} onToken={setCaptchaToken} />
      <div className="w-full">
        <KonectaOnboarding
          onRegister={handleOnboardingRegister}
          onLogin={onNavigateLogin}
          onBack={onBack}
          errorMessage={error}
          successMessage={successMessage}
          onClearFeedback={() => {
            setError(null);
            setSuccessMessage(null);
          }}
        />
      </div>
    </div>
  );
};

