/**
 * Gestor Central de Reprodução Global da KONNECTA
 * Garante uma única sessão de áudio/vídeo ativa por utilizador em toda a aplicação.
 * Controla: Feed Social, Início, Stories, Reels, Grupos e Destaques.
 */

export type PlaybackType = 'post_music' | 'story_music' | 'reel_video' | 'post_video' | 'general_audio';

export interface PlaybackSession {
  id: string; // Ex.: 'post-123', 'story-456'
  type: PlaybackType;
  element?: HTMLMediaElement | null;
  onPause?: () => void;
  onStop?: () => void;
  metadata?: {
    title?: string;
    artist?: string;
    postId?: string;
    storyId?: string;
  };
}

class GlobalPlaybackManager {
  private activeSession: PlaybackSession | null = null;
  private listeners: Set<(session: PlaybackSession | null) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      // Interrompe quando a aplicação entra em segundo plano (respeitando visibilidade)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.activeSession) {
          this.pauseActive();
        }
      });

      // Interrompe ao mudar de página/navegar pelo histórico
      window.addEventListener('popstate', () => {
        this.stopAll();
      });

      // Eventos personalizados da aplicação
      window.addEventListener('konecta-silence-all-audio', () => {
        this.stopAll();
      });
      window.addEventListener('konecta-route-change', () => {
        this.stopAll();
      });
    }
  }

  public getActiveSession(): PlaybackSession | null {
    return this.activeSession;
  }

  public isPlaying(id: string): boolean {
    return this.activeSession?.id === id;
  }

  public play(session: PlaybackSession): void {
    if (this.activeSession && this.activeSession.id !== session.id) {
      this.pauseActive();
    }
    this.activeSession = session;
    this.notify();
  }

  public pause(id?: string): void {
    if (!id || this.activeSession?.id === id) {
      this.pauseActive();
    }
  }

  public pauseActive(): void {
    if (!this.activeSession) return;
    const current = this.activeSession;
    this.activeSession = null;
    try {
      current.onPause?.();
      if (current.element && !current.element.paused) {
        current.element.pause();
      }
    } catch (err) {
      console.warn('Erro ao pausar sessão anterior:', err);
    }
    this.notify();
  }

  public stopAll(): void {
    if (!this.activeSession) return;
    const current = this.activeSession;
    this.activeSession = null;
    try {
      current.onStop?.();
      current.onPause?.();
      if (current.element && !current.element.paused) {
        current.element.pause();
        current.element.currentTime = 0;
      }
    } catch (err) {
      console.warn('Erro ao interromper reprodução:', err);
    }
    this.notify();
  }

  public subscribe(callback: (session: PlaybackSession | null) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.activeSession);
      } catch (err) {
        console.error('Erro no listener de reprodução:', err);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('konecta-playback-session-change', {
          detail: { session: this.activeSession },
        })
      );
    }
  }
}

export const globalPlayback = new GlobalPlaybackManager();
