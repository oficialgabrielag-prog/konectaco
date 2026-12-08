const SOUND_PREF_KEY = 'konecta_notification_sound_enabled';
const SOUND_EVENT_NAME = 'konecta-sound-preference-changed';

type ToneStep = {
  freq: number;
  delay: number;
  duration: number;
  gain: number;
  wave?: OscillatorType;
};

let sharedAudioCtx: AudioContext | null = null;
let unlockInitialized = false;
let lastPlayedAtMs = 0;
const playedDedupeKeys = new Set<string>();

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockNotificationAudio(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function initNotificationAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockInitialized) return;
  unlockInitialized = true;

  const handleGesture = () => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true, capture: true });
  window.addEventListener('touchstart', handleGesture, { passive: true, capture: true });
  window.addEventListener('keydown', handleGesture, { passive: true, capture: true });
  window.addEventListener('click', handleGesture, { passive: true, capture: true });
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(SOUND_EVENT_NAME, { detail: { enabled } }));
  } catch {}
}

export function onNotificationSoundPreferenceChange(listener: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ enabled?: boolean }>;
    listener(typeof custom.detail?.enabled === 'boolean' ? custom.detail.enabled : isNotificationSoundEnabled());
  };
  const storageHandler = (event: StorageEvent) => {
    if (event.key === SOUND_PREF_KEY) {
      listener(isNotificationSoundEnabled());
    }
  };
  window.addEventListener(SOUND_EVENT_NAME, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(SOUND_EVENT_NAME, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

function getTonePattern(notificationType?: string): ToneStep[] {
  const kind = String(notificationType || 'system').trim().toLowerCase();

  // Direct chat / messages
  if (
    kind === 'message' ||
    kind === 'conversation' ||
    kind === 'direct_message' ||
    kind === 'chat'
  ) {
    return [
      { freq: 587.33, delay: 0, duration: 0.11, gain: 0.16, wave: 'sine' },     // D5
      { freq: 880.0, delay: 0.085, duration: 0.18, gain: 0.18, wave: 'triangle' }, // A5
    ];
  }

  // Admin, official notices, moderation & verification decisions
  if (
    kind === 'admin_message' ||
    kind === 'official_notice' ||
    kind === 'platform_update' ||
    kind === 'moderation_decision' ||
    kind === 'moderation' ||
    kind === 'moderation_action' ||
    kind === 'verification' ||
    kind === 'verification_approved' ||
    kind === 'verification_rejected' ||
    kind === 'account_status'
  ) {
    return [
      { freq: 659.25, delay: 0, duration: 0.12, gain: 0.16, wave: 'sine' },    // E5
      { freq: 783.99, delay: 0.11, duration: 0.12, gain: 0.16, wave: 'sine' }, // G5
      { freq: 987.77, delay: 0.22, duration: 0.24, gain: 0.18, wave: 'triangle' }, // B5
    ];
  }

  // Social interactions: likes, comments, mentions, follows, friend requests, replies
  if (
    kind === 'like' ||
    kind === 'post_like' ||
    kind === 'reaction' ||
    kind === 'vote' ||
    kind === 'comment' ||
    kind === 'post_comment' ||
    kind === 'reply' ||
    kind === 'mention' ||
    kind === 'follow' ||
    kind === 'friend_request' ||
    kind === 'friend_request_accepted' ||
    kind === 'story_reply'
  ) {
    return [
      { freq: 783.99, delay: 0, duration: 0.1, gain: 0.14, wave: 'sine' },     // G5
      { freq: 1046.5, delay: 0.085, duration: 0.19, gain: 0.16, wave: 'sine' }, // C6
    ];
  }

  // Communities, events, projects, push & general system alerts
  return [
    { freq: 698.46, delay: 0, duration: 0.11, gain: 0.14, wave: 'sine' },    // F5
    { freq: 880.0, delay: 0.095, duration: 0.11, gain: 0.15, wave: 'sine' }, // A5
    { freq: 1046.5, delay: 0.19, duration: 0.2, gain: 0.16, wave: 'triangle' }, // C6
  ];
}

function scheduleChime(ctx: AudioContext, steps: ToneStep[]): void {
  const startAt = ctx.currentTime + 0.01;
  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const toneStart = startAt + step.delay;
    const toneEnd = toneStart + step.duration;

    osc.type = step.wave || 'sine';
    osc.frequency.setValueAtTime(step.freq, toneStart);

    gainNode.gain.setValueAtTime(0.0001, toneStart);
    gainNode.gain.exponentialRampToValueAtTime(step.gain, toneStart + 0.018);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, toneEnd);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(toneStart);
    osc.stop(toneEnd + 0.02);
  }
}

export async function playNotificationSound(
  notificationType?: string,
  dedupeKey?: string,
  options?: { forceTest?: boolean }
): Promise<boolean> {
  const forceTest = Boolean(options?.forceTest);

  if (!forceTest && !isNotificationSoundEnabled()) {
    return false;
  }

  if (!forceTest && dedupeKey) {
    if (playedDedupeKeys.has(dedupeKey)) {
      return false;
    }
    playedDedupeKeys.add(dedupeKey);
    if (playedDedupeKeys.size > 240) {
      const oldest = playedDedupeKeys.values().next().value;
      if (oldest) playedDedupeKeys.delete(oldest);
    }
  }

  const nowMs = Date.now();
  if (!forceTest && nowMs - lastPlayedAtMs < 350) {
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  if (ctx.state !== 'running') {
    return false;
  }

  try {
    lastPlayedAtMs = nowMs;
    scheduleChime(ctx, getTonePattern(notificationType));
    return true;
  } catch {
    return false;
  }
}
