import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';

export interface KonectaLogoIntroProps {
  onComplete?: () => void;
  minDurationMs?: number;
  isReady?: boolean;
}

export const KonectaLogoIntro: React.FC<KonectaLogoIntroProps> = ({
  onComplete,
  minDurationMs = 2500,
  isReady = true
}) => {
  const [minTimeElapsed, setMinTimeElapsed] = useState<boolean>(false);
  const [exiting, setExiting] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, minDurationMs);

    return () => clearTimeout(timer);
  }, [minDurationMs]);

  useEffect(() => {
    if (minTimeElapsed && isReady) {
      setExiting(true);
      const exitTimeout = setTimeout(() => {
        if (onComplete) onComplete();
      }, 320);
      return () => clearTimeout(exitTimeout);
    }
  }, [minTimeElapsed, isReady, onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.32, ease: 'easeInOut' }}
      className="konecta-splash-overlay"
      role="status"
      aria-label="A carregar KONECTA"
    >
      <div className="konecta-splash-top-wave" aria-hidden="true" />
      <div className="konecta-splash-bottom-wave" aria-hidden="true" />

      <div className="konecta-splash-content">
        <svg
          width="145"
          height="145"
          viewBox="0 0 120 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="KONECTA"
        >
          {/* Soft blue inner fold depth matching KONECTA emblem */}
          <path
            d="M42 42 L68 60 L42 78 Z"
            fill="#8BB8FF"
            opacity="0.88"
          />
          {/* Left vertical rounded stem */}
          <rect
            x="24"
            y="14"
            width="23"
            height="92"
            rx="10"
            fill="#FFFFFF"
          />
          {/* Upper & lower rounded K arms */}
          <path
            d="M88 18 L48 56 C44.5 59.3 44.5 60.7 48 64 L88 102"
            stroke="#FFFFFF"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <h1 className="konecta-splash-title">KONECTA</h1>

        <p className="konecta-splash-slogan">
          Conecte-se. Compartilhe. Faça
          <br />
          parte desta rede.
        </p>

        <div className="konecta-splash-loader" aria-hidden="true">
          <div className="konecta-splash-spinner" />
        </div>
      </div>
    </motion.div>
  );
};
