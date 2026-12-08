import React from "react";

export interface CommunityPublishStatusProps {
  progress?: number;
  isProcessing?: boolean;
  description?: string;
}

export default function CommunityPublishStatus({
  progress = 99,
  isProcessing = true,
  description
}: CommunityPublishStatusProps) {
  const percentage = Math.min(100, Math.max(0, Math.round(progress)));

  const progressStyle: React.CSSProperties = {
    ["--progress" as any]: `${percentage}%`
  };

  return (
    <div className="konecta-publish-screen">
      <style>{`
        .konecta-publish-screen {
          min-height: 100%;
          width: 100%;
          background: #ffffff;
          color: #142f63;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 28px 20px;
          font-family: Arial, sans-serif;
          box-sizing: border-box;
        }

        .konecta-progress {
          position: relative;
          width: min(78vw, 330px);
          aspect-ratio: 1;
          border-radius: 50%;
          background: conic-gradient(
            #1877f2 0%,
            #1877f2 var(--progress),
            #e5efff var(--progress),
            #e5efff 100%
          );
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 15px auto 30px;
        }

        .konecta-progress.is-spinning::before {
          content: "";
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          border: 4px solid transparent;
          border-top-color: #1877f2;
          border-right-color: rgba(24, 119, 242, 0.35);
          animation: konecta-circle-spin 1s linear infinite;
          pointer-events: none;
        }

        @keyframes konecta-circle-spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        .konecta-progress-inner {
          position: relative;
          z-index: 1;
          width: 87%;
          height: 87%;
          border-radius: 50%;
          background: #ffffff;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }

        .konecta-progress-number {
          color: #142f63;
          font-size: clamp(54px, 17vw, 82px);
          font-weight: 800;
          line-height: 1;
          letter-spacing: -3px;
          font-variant-numeric: tabular-nums;
        }

        .konecta-progress-label {
          font-size: 19px;
          font-weight: 700;
          margin-top: 12px;
          color: #1877f2;
        }

        .konecta-description {
          text-align: center;
          font-size: 16px;
          line-height: 1.6;
          color: #52617b;
          max-width: 340px;
          margin: 0 auto 27px;
        }

        .konecta-moderation {
          width: 100%;
          max-width: 520px;
          background: #f0f5ff;
          border: 1px solid #dce8ff;
          border-radius: 17px;
          padding: 19px;
          box-sizing: border-box;
        }

        .konecta-moderation-header {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-bottom: 12px;
        }

        .konecta-shield {
          width: 44px;
          height: 44px;
          flex-shrink: 0;
          color: #1877f2;
        }

        .konecta-moderation-title {
          font-size: 17px;
          font-weight: 750;
          color: #173b78;
        }

        .konecta-moderation-text {
          color: #465875;
          font-size: 14px;
          line-height: 1.65;
          margin: 0;
        }

        .konecta-wait {
          margin-top: 17px;
          width: 100%;
          min-height: 52px;
          border: none;
          border-radius: 10px;
          background: #1877f2;
          color: #ffffff;
          font-size: 15px;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }

        .konecta-wait:disabled {
          opacity: 1;
          cursor: default;
        }

        @media (max-width: 380px) {
          .konecta-publish-screen {
            padding: 20px 14px;
          }

          .konecta-moderation {
            padding: 15px;
          }

          .konecta-moderation-title {
            font-size: 15px;
          }
        }

        @media (prefers-reduced-motion: no-preference) {
          .konecta-progress {
            transition: background 0.3s ease;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .konecta-progress.is-spinning::before {
            animation: none;
          }
        }
      `}</style>

      <div
        className={`konecta-progress ${isProcessing ? "is-spinning" : ""}`}
        style={progressStyle}
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progresso da publicação"
      >
        <div className="konecta-progress-inner">
          <div className="konecta-progress-number">
            {percentage}%
          </div>
          <div className="konecta-progress-label">
            {isProcessing ? "A processar..." : "Processamento concluído"}
          </div>
        </div>
      </div>

      <p className="konecta-description">
        {description
          ? description
          : isProcessing
            ? "A preparar e publicar o teu conteúdo para a comunidade."
            : "O teu conteúdo foi enviado para análise."}
      </p>

      <section
        className="konecta-moderation"
        aria-label="Aviso de moderação"
      >
        <div className="konecta-moderation-header">
          <svg
            className="konecta-shield"
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M24 3L41 10V22C41 33 34 41 24 45C14 41 7 33 7 22V10L24 3Z" />
            <path d="M16 23L22 29L33 17" />
          </svg>

          <div className="konecta-moderation-title">
            O seu conteúdo está em moderação
          </div>
        </div>

        <p className="konecta-moderation-text">
          Seu conteúdo ficará visível para todos depois
          de ser aprovado pela equipe.
        </p>

        <button
          className="konecta-wait"
          type="button"
          disabled
        >
          <span>◷</span>
          Aguardando aprovação da equipa
        </button>
      </section>
    </div>
  );
}
