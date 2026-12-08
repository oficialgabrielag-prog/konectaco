import React from 'react';
import { Lock, LogIn, UserPlus, Home } from 'lucide-react';

interface AccessWallProps {
  onLogin: () => void;
  onRegister: () => void;
  onHome: () => void;
}

export const AccessWall: React.FC<AccessWallProps> = ({ onLogin, onRegister, onHome }) => {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-gray-100 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center mx-auto shadow-inner">
          <Lock size={30} strokeWidth={2.2} />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-[#1C1E21] tracking-tight">
            Acesso Restrito
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] leading-relaxed">
            As publicações, fotografias, vídeos, stories e comunidades privadas da KONNECTA são exclusivas para utilizadores autenticados.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={onLogin}
            className="w-full h-12 bg-[#1877F2] hover:bg-[#0866D1] text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          >
            <LogIn size={18} />
            <span>Entrar na tua conta</span>
          </button>

          <button
            type="button"
            onClick={onRegister}
            className="w-full h-12 bg-white hover:bg-gray-50 text-[#1877F2] border-2 border-[#1877F2] rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          >
            <UserPlus size={18} />
            <span>Criar conta gratuita</span>
          </button>

          <button
            type="button"
            onClick={onHome}
            className="w-full h-10 bg-transparent hover:bg-gray-100 text-[#65676B] rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors mt-2"
          >
            <Home size={15} />
            <span>Voltar à página institucional</span>
          </button>
        </div>
      </div>
    </div>
  );
};
