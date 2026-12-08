import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface KonectaOnboardingFormData {
  username: string;
  fullName: string;
  email: string;
  password: string;
  city: string;
  municipality: string;
  language: 'pt' | 'en';
}

interface KonectaOnboardingProps {
  onRegister?: (data: KonectaOnboardingFormData) => Promise<void> | void;
  onLogin?: () => void;
  onContinue?: (data: KonectaOnboardingFormData) => Promise<void> | void;
  onBack?: () => void;
  errorMessage?: string | null;
  successMessage?: string | null;
  onClearFeedback?: () => void;
}

const CITIES = [
  'Luanda',
  'Cunene',
  'Huíla',
  'Benguela',
  'Huambo',
  'Namibe',
  'Cabinda',
  'Malanje',
  'Bié',
  'Cuando',
  'Cubango',
  'Moxico',
  'Uíge',
  'Zaire',
  'Bengo',
  'Cuanza Norte',
  'Cuanza Sul',
  'Lunda Norte',
  'Lunda Sul'
];

const MUNICIPALITIES: Record<string, string[]> = {
  Cunene: ['Ondjiva', 'Cuanhama', 'Ombadja', 'Namacunde', 'Cuvelai', 'Curoca', 'Cahama'],
  Luanda: ['Luanda', 'Belas', 'Cacuaco', 'Cazenga', 'Ícolo e Bengo', 'Kilamba Kiaxi', 'Quiçama', 'Talatona', 'Viana'],
  Huíla: ['Lubango', 'Matala', 'Chibia', 'Humpata', 'Quipungo', 'Caconda', 'Caluquembe', 'Chicomba', 'Jamba', 'Quilengues'],
  Benguela: ['Benguela', 'Lobito', 'Baía Farta', 'Catumbela', 'Cubal', 'Ganda', 'Balombo', 'Bocoio', 'Caimbambo', 'Chongorói'],
  Huambo: ['Huambo', 'Caála', 'Bailundo', 'Longonjo', 'Cachiungo', 'Chicala-Choloanga', 'Chinjenje', 'Ecunha', 'Londuimbali', 'Mungo', 'Ucuma'],
  Namibe: ['Moçâmedes', 'Tômbwa', 'Bibala', 'Camucuio', 'Virei'],
  Cabinda: ['Cabinda', 'Cacongo', 'Buco-Zau', 'Belize'],
  Malanje: ['Malanje', 'Cacuso', 'Calandula', 'Cambundi-Catembo', 'Cangandala', 'Kiwaba Nzoji', 'Kunda-dya-Baze', 'Luquembo', 'Marimba', 'Massango', 'Mucari', 'Quela', 'Quirima'],
  Bié: ['Cuito', 'Andulo', 'Camacupa', 'Catabola', 'Chinguar', 'Chitembo', 'Cuemba', 'Cunhinga', 'Nharea'],
  Cuando: ['Mavinga', 'Rivungo', 'Dirico', 'Cuito Cuanavale'],
  Cubango: ['Menongue', 'Cuchi', 'Cuangar', 'Calai', 'Nancova'],
  Moxico: ['Luena', 'Alto Zambeze', 'Bundas', 'Camanongue', 'Cameia', 'Léua', 'Luacano', 'Luau', 'Luchazes'],
  Uíge: ['Uíge', 'Negage', 'Maquela do Zombo', 'Sanza Pombo', 'Ambuíla', 'Bembe', 'Buengas', 'Bungo', 'Damba', 'Milunga', 'Mucaba', 'Puri', 'Quimbele', 'Quitexe', 'Songo'],
  Zaire: ["M'Banza Congo", 'Soyo', 'Cuimba', 'Nóqui', 'Nzeto', 'Tomboco'],
  Bengo: ['Caxito', 'Dande', 'Ambriz', 'Bula Atumba', 'Dembos', 'Nambuangongo', 'Pango Aluquém'],
  'Cuanza Norte': ['Ndalatando', 'Cambambe', 'Cazengo', 'Ambaca', 'Banga', 'Bolongongo', 'Golungo Alto', 'Gonguembo', 'Lucala', 'Quiculungo', 'Samba Cajú'],
  'Cuanza Sul': ['Sumbe', 'Porto Amboim', 'Gabela', 'Amboim', 'Cassongue', 'Cela', 'Conda', 'Ebo', 'Libolo', 'Mussende', 'Quibala', 'Quilenda', 'Seles'],
  'Lunda Norte': ['Dundo', 'Cambulo', 'Capenda-Camulemba', 'Caungula', 'Chitato', 'Cuango', 'Cuílo', 'Lubalo', 'Lucapa', 'Xá-Muteba'],
  'Lunda Sul': ['Saurimo', 'Cacolo', 'Dala', 'Muconda']
};

export default function KonectaOnboarding({
  onRegister,
  onLogin,
  onContinue,
  onBack,
  errorMessage,
  successMessage,
  onClearFeedback
}: KonectaOnboardingProps) {
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<'pt' | 'en'>(() => {
    try {
      return localStorage.getItem('konecta_language') === 'en' ? 'en' : 'pt';
    } catch {
      return 'pt';
    }
  });
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
    city: '',
    municipality: ''
  });

  const t =
    language === 'pt'
      ? {
          create: 'Criar conta',
          subtitle: 'Conecta-te a pessoas, ideias e oportunidades.',
          start: 'Começar gratuitamente',
          username: 'Escolhe o teu nome de utilizador',
          usernamePlaceholder: '@nomeutilizador',
          usernameRequired: 'Escolhe um nome de utilizador para continuar.',
          name: 'Como te chamas?',
          namePlaceholder: 'Nome completo',
          nameRequired: 'Insere o teu nome completo.',
          email: 'O teu endereço de e-mail',
          emailPlaceholder: 'E-mail',
          passwordPlaceholder: 'Palavra-passe (mínimo 6 caracteres)',
          emailPasswordRequired: 'Insere um e-mail válido e uma palavra-passe com pelo menos 6 caracteres.',
          city: 'Em que cidade vives?',
          cityOption: 'Selecionar cidade / província',
          cityRequired: 'Seleciona a tua cidade ou província.',
          municipality: 'Escolhe o teu município',
          municipalityOption: 'Selecionar município',
          municipalityRequired: 'Seleciona o teu município.',
          welcome: 'Bem-vindo à KONECTA!',
          welcomeText: 'Um novo espaço para conectar pessoas, partilhar ideias e criar oportunidades.',
          language: 'Escolhe o teu idioma',
          languageHint: 'Podes alterar esta preferência mais tarde nas definições.',
          continue: 'Continuar',
          back: 'Voltar',
          login: 'Já tens conta? Entrar',
          finish: 'Entrar na KONECTA',
          processing: 'A processar...',
          goToLogin: 'Ir para Iniciar Sessão',
          adjustEmail: 'Alterar e-mail ou palavra-passe',
          footer: 'KONECTA · Conecta · Partilha · Cresce'
        }
      : {
          create: 'Create account',
          subtitle: 'Connect with people, ideas and opportunities.',
          start: 'Get started for free',
          username: 'Choose your username',
          usernamePlaceholder: '@username',
          usernameRequired: 'Please choose a username to continue.',
          name: 'What is your name?',
          namePlaceholder: 'Full name',
          nameRequired: 'Please enter your full name.',
          email: 'Your email address',
          emailPlaceholder: 'Email',
          passwordPlaceholder: 'Password (minimum 6 characters)',
          emailPasswordRequired: 'Enter a valid email and a password with at least 6 characters.',
          city: 'Which city do you live in?',
          cityOption: 'Select city / province',
          cityRequired: 'Please select your city or province.',
          municipality: 'Choose your municipality',
          municipalityOption: 'Select municipality',
          municipalityRequired: 'Please select your municipality.',
          welcome: 'Welcome to KONECTA!',
          welcomeText: 'A new space to connect people, share ideas and create opportunities.',
          language: 'Choose your language',
          languageHint: 'You can change this preference later in settings.',
          continue: 'Continue',
          back: 'Back',
          login: 'Already have an account? Sign in',
          finish: 'Enter KONECTA',
          processing: 'Processing...',
          goToLogin: 'Go to Sign In',
          adjustEmail: 'Change email or password',
          footer: 'KONECTA · Connect · Share · Grow'
        };

  const update = (key: keyof typeof form, value: string) => {
    setValidationError(null);
    onClearFeedback?.();
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'city' ? { municipality: '' } : {})
    }));
  };

  const next = async () => {
    setValidationError(null);

    if (step === 2 && !form.username.trim().replace(/^@+/, '')) {
      setValidationError(t.usernameRequired);
      return;
    }
    if (step === 3 && !form.fullName.trim()) {
      setValidationError(t.nameRequired);
      return;
    }
    if (step === 4) {
      const cleanEmail = form.email.trim();
      if (!cleanEmail || !cleanEmail.includes('@') || form.password.length < 6) {
        setValidationError(t.emailPasswordRequired);
        return;
      }
    }
    if (step === 5 && !form.city) {
      setValidationError(t.cityRequired);
      return;
    }
    if (step === 6 && !form.municipality.trim()) {
      setValidationError(t.municipalityRequired);
      return;
    }

    if (step < 8) {
      setStep(step + 1);
      return;
    }

    setLoading(true);
    try {
      const payload: KonectaOnboardingFormData = { ...form, language };
      if (onRegister) {
        await onRegister(payload);
      }
      if (onContinue) {
        await onContinue(payload);
      }
    } finally {
      setLoading(false);
    }
  };

  const titles: Record<number, string> = {
    2: t.username,
    3: t.name,
    4: t.email,
    5: t.city,
    6: t.municipality,
    7: t.welcome,
    8: t.language
  };

  const cityMunicipalities = MUNICIPALITIES[form.city] || [];
  const activeError = validationError || errorMessage;

  return (
    <main className="min-h-[100dvh] bg-white text-[#17243B] flex flex-col font-sans">
      <header className="h-[72px] flex items-center justify-between px-5 sm:px-8 border-b border-[#EEF0F4] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-[43px] h-[43px] rounded-full bg-[#1877F2] text-white grid place-items-center text-[27px] font-extrabold shrink-0">
            K
          </div>
          <strong className="text-[25px] text-[#1877F2] tracking-[-1px] whitespace-nowrap">
            KONECTA
          </strong>
        </div>

        {onBack && step === 1 && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3 text-sm font-medium text-[#7A8493] hover:text-[#17243B] transition-colors cursor-pointer"
          >
            ← {t.back}
          </button>
        )}
      </header>

      <section className="w-full max-w-[480px] mx-auto my-auto px-6 py-10 sm:py-12">
        {step > 1 && (
          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              onClearFeedback?.();
              setStep(step - 1);
            }}
            className="min-h-[44px] inline-flex items-center text-[15px] text-[#7A8493] hover:text-[#17243B] transition-colors cursor-pointer"
          >
            ← {t.back}
          </button>
        )}

        <div className="flex gap-[5px] my-6 mb-9" aria-label={`Passo ${step} de 8`}>
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${
                i < step ? 'bg-[#1877F2]' : 'bg-[#E8EDF4]'
              }`}
            />
          ))}
        </div>

        {activeError && (
          <div
            role="alert"
            className="mb-5 p-4 rounded-[10px] bg-red-50 border border-red-200 text-red-700 text-sm space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{activeError}</span>
            </div>
            {step === 8 && errorMessage && (
              <button
                type="button"
                onClick={() => {
                  onClearFeedback?.();
                  setStep(4);
                }}
                className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
              >
                ← {t.adjustEmail}
              </button>
            )}
          </div>
        )}

        {successMessage && (
          <div className="mb-5 p-5 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-sm leading-relaxed">{successMessage}</p>
            </div>
            {onLogin && (
              <button
                type="button"
                onClick={onLogin}
                className="w-full min-h-[44px] rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.goToLogin} →
              </button>
            )}
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="w-[75px] h-[75px] bg-[#EAF3FF] rounded-[20px] grid place-items-center text-[#1877F2] text-[42px] font-extrabold mb-9">
              K
            </div>
            <h1 className="text-[34px] font-bold leading-tight m-0 mb-4 text-[#17243B]">
              {t.create}
            </h1>
            <p className="text-[#737D8C] text-[18px] leading-[1.6] m-0">
              {t.subtitle}
            </p>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full min-h-[54px] mt-8 rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-[17px] font-semibold transition-colors cursor-pointer"
            >
              {t.start} →
            </button>
            {onLogin && (
              <button
                type="button"
                onClick={onLogin}
                className="w-full min-h-[48px] mt-5 bg-white text-[15px] font-medium text-[#1877F2] hover:underline cursor-pointer"
              >
                {t.login}
              </button>
            )}
          </div>
        )}

        {step >= 2 && step <= 6 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              next();
            }}
          >
            <h1 className="text-[30px] font-bold leading-[1.25] text-[#17243B] m-0">
              {titles[step]}
            </h1>

            {step === 2 && (
              <input
                type="text"
                autoFocus
                placeholder={t.usernamePlaceholder}
                value={form.username}
                onChange={(e) => update('username', e.target.value)}
                className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
              />
            )}

            {step === 3 && (
              <input
                type="text"
                autoFocus
                placeholder={t.namePlaceholder}
                value={form.fullName}
                onChange={(e) => update('fullName', e.target.value)}
                className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
              />
            )}

            {step === 4 && (
              <>
                <input
                  type="email"
                  autoFocus
                  placeholder={t.emailPlaceholder}
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
                />
                <input
                  type="password"
                  placeholder={t.passwordPlaceholder}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
                />
              </>
            )}

            {step === 5 && (
              <select
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
                className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
              >
                <option value="">{t.cityOption}</option>
                {CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            )}

            {step === 6 && (
              cityMunicipalities.length > 0 ? (
                <select
                  value={form.municipality}
                  onChange={(e) => update('municipality', e.target.value)}
                  className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
                >
                  <option value="">{t.municipalityOption}</option>
                  {cityMunicipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  autoFocus
                  placeholder={t.municipalityOption}
                  value={form.municipality}
                  onChange={(e) => update('municipality', e.target.value)}
                  className="w-full mt-5 p-[17px] border border-[#DDE2EA] rounded-[10px] text-[16px] bg-white text-[#17243B] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20"
                />
              )
            )}

            <button
              type="submit"
              className="w-full min-h-[54px] mt-8 rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-[17px] font-semibold transition-colors cursor-pointer"
            >
              {t.continue} →
            </button>
          </form>
        )}

        {step === 7 && (
          <div className="text-center pt-6">
            <div className="w-[100px] h-[100px] rounded-full bg-[#EAF3FF] text-[#1877F2] grid place-items-center text-[50px] mx-auto mb-7">
              ✓
            </div>
            <h1 className="text-[31px] font-bold text-[#17243B] m-0 mb-3">
              {t.welcome}
            </h1>
            <p className="text-[17px] leading-[1.7] text-[#737D8C] m-0">
              {t.welcomeText}
            </p>
            <button
              type="button"
              onClick={next}
              className="w-full min-h-[54px] mt-8 rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-[17px] font-semibold transition-colors cursor-pointer"
            >
              {t.continue} →
            </button>
          </div>
        )}

        {step === 8 && (
          <div>
            <h1 className="text-[30px] font-bold text-[#17243B] m-0 mb-3">
              {t.language}
            </h1>
            <p className="text-[#7A8493] leading-[1.6] m-0 mb-2">
              {t.languageHint}
            </p>

            {[
              { id: 'pt' as const, label: 'Português', sub: 'Idioma português' },
              { id: 'en' as const, label: 'English', sub: 'English language' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLanguage(item.id)}
                className={`w-full min-h-[72px] flex justify-between items-center p-5 mt-4 rounded-[12px] text-left transition-colors cursor-pointer ${
                  language === item.id
                    ? 'border-2 border-[#1877F2] bg-[#F1F7FF]'
                    : 'border border-[#DDE2EA] bg-white hover:border-[#1877F2]/50'
                }`}
              >
                <span>
                  <strong className="block text-[17px] font-bold text-[#17243B]">
                    {item.label}
                  </strong>
                  <small className="text-[#8A93A1] text-[13px]">{item.sub}</small>
                </span>
                <span className="text-[#1877F2] text-[20px]">
                  {language === item.id ? '●' : '○'}
                </span>
              </button>
            ))}

            <button
              type="button"
              disabled={loading || Boolean(successMessage)}
              onClick={next}
              className={`w-full min-h-[54px] mt-8 rounded-[10px] bg-[#1877F2] hover:bg-[#0866D1] text-white text-[17px] font-semibold transition-colors cursor-pointer ${
                loading || successMessage ? 'opacity-70 cursor-not-allowed' : ''
              }`}
            >
              {loading ? t.processing : `${t.finish} →`}
            </button>
          </div>
        )}
      </section>

      <footer className="text-center p-5 text-[#A0A8B4] text-xs shrink-0">
        {t.footer}
      </footer>
    </main>
  );
}
