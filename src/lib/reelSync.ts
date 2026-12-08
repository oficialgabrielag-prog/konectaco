export interface ReelMusicSettings {
  startMs?: number;
  endMs?: number;
  musicVolume?: number;
  originalVolume?: number;
}

export interface ClipTiming {
  startSec: number;
  endSec: number;
  clipDurationSec: number;
}

export function getClipTiming(
  settings?: ReelMusicSettings | null,
  audioDurationSec?: number
): ClipTiming {
  const rawStartMs = Number(settings?.startMs ?? 0);
  const startSec = Number.isFinite(rawStartMs) && rawStartMs > 0 ? rawStartMs / 1000 : 0;

  const hasFiniteDuration =
    typeof audioDurationSec === 'number' &&
    Number.isFinite(audioDurationSec) &&
    audioDurationSec > 0;

  const rawEndMs = Number(settings?.endMs ?? 0);
  let endSec =
    Number.isFinite(rawEndMs) && rawEndMs > startSec * 1000
      ? rawEndMs / 1000
      : hasFiniteDuration
        ? Math.max(startSec + 1, audioDurationSec as number)
        : startSec + 30;

  if (hasFiniteDuration && endSec > (audioDurationSec as number)) {
    endSec = Math.max(startSec + 0.5, audioDurationSec as number);
  }

  const clipDurationSec = Math.max(0.5, endSec - startSec);
  return { startSec, endSec, clipDurationSec };
}

export function getExpectedAudioTime(
  videoCurrentTimeSec: number,
  settings?: ReelMusicSettings | null,
  audioDurationSec?: number
): number {
  const safeVideoTime =
    typeof videoCurrentTimeSec === 'number' &&
    Number.isFinite(videoCurrentTimeSec) &&
    videoCurrentTimeSec >= 0
      ? videoCurrentTimeSec
      : 0;

  const { startSec, clipDurationSec } = getClipTiming(settings, audioDurationSec);
  const offset = safeVideoTime % clipDurationSec;
  return startSec + offset;
}

export function normalizePlatformUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

export type ReelPlaybackHealthState =
  | 'idle'
  | 'playing'
  | 'paused_intentional'
  | 'autoplay_blocked'
  | 'reel_changing'
  | 'buffering'
  | 'slow_decode'
  | 'frame_frozen';

export interface VisualFrameSnapshot {
  nowMs: number;
  videoCurrentTimeSec: number;
  readyState: number;
  paused: boolean;
  ended: boolean;
  seeking: boolean;
  videoWidth: number;
  videoHeight: number;
  hasPresentedFirstFrame: boolean;
  lastFrameWallMs: number;
  lastFrameMediaTimeSec: number;
  lastVideoTimeWallMs: number;
  lastVideoTimeSec: number;
  supportsRVFC: boolean;
  totalVideoFrames?: number;
  isNetworkStalledOrWaiting?: boolean;
  isPausedIntentional?: boolean;
  isAutoplayBlocked?: boolean;
  isReelChanging?: boolean;
  isModalBlocking?: boolean;
  isDocumentHidden?: boolean;
}

export interface VisualHealthDecision {
  state: ReelPlaybackHealthState;
  shouldHoldAudio: boolean;
  reason: string;
}

export function classifyReelPlaybackState(snapshot: VisualFrameSnapshot): VisualHealthDecision {
  if (snapshot.isReelChanging) {
    return { state: 'reel_changing', shouldHoldAudio: true, reason: 'reel_changing' };
  }

  if (snapshot.isPausedIntentional || snapshot.isModalBlocking || snapshot.isDocumentHidden) {
    return { state: 'paused_intentional', shouldHoldAudio: true, reason: 'intentional_pause' };
  }

  if (snapshot.isAutoplayBlocked) {
    return { state: 'autoplay_blocked', shouldHoldAudio: true, reason: 'autoplay_blocked' };
  }

  if (snapshot.paused || snapshot.ended) {
    return { state: 'idle', shouldHoldAudio: true, reason: snapshot.ended ? 'ended' : 'video_paused' };
  }

  if (snapshot.videoWidth <= 0 || snapshot.videoHeight <= 0 || snapshot.readyState < 2) {
    return { state: 'buffering', shouldHoldAudio: true, reason: 'decoder_not_ready' };
  }

  const msSinceFrame = Math.max(0, snapshot.nowMs - snapshot.lastFrameWallMs);

  if (snapshot.seeking && msSinceFrame > 250) {
    return { state: 'buffering', shouldHoldAudio: true, reason: 'seeking' };
  }

  if (snapshot.isNetworkStalledOrWaiting || (snapshot.readyState < 3 && msSinceFrame >= 200)) {
    return { state: 'buffering', shouldHoldAudio: true, reason: 'network_buffering' };
  }

  const hasFrameTelemetry =
    snapshot.supportsRVFC ||
    (typeof snapshot.totalVideoFrames === 'number' && snapshot.totalVideoFrames > 0);
  const timeAdvancedWithoutFrameSec = snapshot.hasPresentedFirstFrame
    ? Math.max(0, snapshot.videoCurrentTimeSec - snapshot.lastFrameMediaTimeSec)
    : 0;

  if (snapshot.hasPresentedFirstFrame) {
    if (hasFrameTelemetry) {
      if (timeAdvancedWithoutFrameSec >= 0.25 && msSinceFrame >= 350) {
        return {
          state: 'frame_frozen',
          shouldHoldAudio: true,
          reason: 'currentTime_advanced_without_frames',
        };
      }
      if (msSinceFrame >= 650) {
        return {
          state: 'frame_frozen',
          shouldHoldAudio: true,
          reason: 'no_frames_presented',
        };
      }
      if (msSinceFrame >= 220) {
        return {
          state: 'slow_decode',
          shouldHoldAudio: false,
          reason: 'slow_decode',
        };
      }
      return { state: 'playing', shouldHoldAudio: false, reason: 'frames_advancing' };
    }

    // Fallback for browsers lacking RVFC and getVideoPlaybackQuality()
    const msSinceTimeMoved = Math.max(0, snapshot.nowMs - snapshot.lastVideoTimeWallMs);
    if (msSinceTimeMoved >= 650) {
      return { state: 'frame_frozen', shouldHoldAudio: true, reason: 'fallback_clock_frozen' };
    }
    if (msSinceTimeMoved >= 220) {
      return { state: 'slow_decode', shouldHoldAudio: false, reason: 'slow_decode' };
    }
    return { state: 'playing', shouldHoldAudio: false, reason: 'fallback_clock_advancing' };
  }

  // Waiting for initial painted frame after play started
  if (snapshot.supportsRVFC) {
    if (msSinceFrame >= 1800) {
      return { state: 'frame_frozen', shouldHoldAudio: true, reason: 'initial_frame_timeout' };
    }
    return { state: 'buffering', shouldHoldAudio: true, reason: 'awaiting_first_frame' };
  }

  const msSinceTimeMoved = Math.max(0, snapshot.nowMs - snapshot.lastVideoTimeWallMs);
  if (snapshot.readyState >= 3 || snapshot.videoCurrentTimeSec > 0.02) {
    if (msSinceTimeMoved >= 750) {
      return { state: 'frame_frozen', shouldHoldAudio: true, reason: 'initial_fallback_timeout' };
    }
    return { state: 'playing', shouldHoldAudio: false, reason: 'fallback_initial_ready' };
  }
  return { state: 'buffering', shouldHoldAudio: true, reason: 'awaiting_ready_state' };
}

export interface ActiveReelAudioContext {
  id: string;
  musicUrl: string | null;
  settings: ReelMusicSettings;
  musicVolume: number;
  isPaused: boolean;
  isAutoplayBlocked: boolean;
  isModalBlocking: boolean;
  isDocumentHidden: boolean;
  hasVideoError: boolean;
  isMuted: boolean;
}

export interface ReelAvSyncControllerOptions {
  getAudio: () => HTMLAudioElement | null;
  getVideo: (reelId: string) => HTMLVideoElement | null;
  getActiveReel: () => ActiveReelAudioContext | null;
  shouldSeekAudio: (params: {
    audioCurrentTimeSec: number;
    expectedSec: number;
    isSeeking: boolean;
    readyState: number;
    msSinceLastSeek: number;
    forceOnLoopWrap?: boolean;
    forceOnResume?: boolean;
  }) => boolean;
  onAudioSeeked?: (reelId: string, seekTimeSec: number, atMs: number) => void;
  onPendingSeekChange?: (pendingSec: number | null) => void;
  onStateChange?: (reelId: string, decision: VisualHealthDecision) => void;
  onAudioAutoplayBlocked?: () => void;
  onProlongedFreeze?: (reelId: string, stalledMs: number) => void;
  onFrameFrozenTelemetry?: (reelId: string, durationMs: number) => void;
  now?: () => number;
  setIntervalFn?: (cb: () => void, ms: number) => number;
  clearIntervalFn?: (id: number) => void;
}

export interface ReelAvControllerState {
  reelId: string | null;
  state: ReelPlaybackHealthState;
  reason: string;
  supportsRVFC: boolean;
  hasPresentedFirstFrame: boolean;
  lastFrameWallMs: number;
  lastFrameMediaTimeSec: number;
  frozenSinceWallMs: number | null;
}

export function createReelAudioVisualController(opts: ReelAvSyncControllerOptions) {
  const nowFn = opts.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const setIntervalImpl =
    opts.setIntervalFn ||
    ((cb: () => void, ms: number) => (typeof window !== 'undefined' ? window.setInterval(cb, ms) : 0));
  const clearIntervalImpl =
    opts.clearIntervalFn ||
    ((id: number) => {
      if (typeof window !== 'undefined' && id) window.clearInterval(id);
    });

  let currentReelId: string | null = null;
  let rvfcHandle: number | null = null;
  let rvfcVideoEl: HTMLVideoElement | null = null;
  let monitorIntervalId: number | null = null;

  let supportsRVFC = false;
  let hasPresentedFirstFrame = false;
  let lastPresentedFrames = -1;
  let lastFrameWallMs = 0;
  let lastFrameMediaTimeSec = 0;
  let lastVideoTimeWallMs = 0;
  let lastVideoTimeSec = 0;
  let lastTotalVideoFrames: number | undefined;
  let isNetworkStalledOrWaiting = false;
  let isReelChanging = false;
  let wasHeldByVisualBlock = false;
  let lastAudioSeekAtMs = 0;
  let frozenSinceWallMs: number | null = null;
  let prolongedFreezeNotified = false;
  let lastDecision: VisualHealthDecision = { state: 'idle', shouldHoldAudio: true, reason: 'uninitialized' };

  const cancelPendingRvfc = () => {
    if (rvfcHandle !== null && rvfcVideoEl) {
      const cancelFn = (rvfcVideoEl as any).cancelVideoFrameCallback;
      if (typeof cancelFn === 'function') {
        try {
          cancelFn.call(rvfcVideoEl, rvfcHandle);
        } catch {}
      }
    }
    rvfcHandle = null;
    rvfcVideoEl = null;
  };

  const stopMonitor = () => {
    if (monitorIntervalId !== null) {
      clearIntervalImpl(monitorIntervalId);
      monitorIntervalId = null;
    }
  };

  const scheduleRvfcForVideo = (reelId: string, video: HTMLVideoElement) => {
    const rvfcFn = (video as any).requestVideoFrameCallback;
    if (typeof rvfcFn !== 'function') {
      supportsRVFC = false;
      return;
    }
    supportsRVFC = true;
    cancelPendingRvfc();
    rvfcVideoEl = video;

    const onFrame = (_now: number, metadata?: { presentedFrames?: number; mediaTime?: number }) => {
      if (currentReelId !== reelId || isReelChanging || opts.getVideo(reelId) !== video) {
        return;
      }
      const wallNow = nowFn();
      const presentedFrames = typeof metadata?.presentedFrames === 'number' ? metadata.presentedFrames : -1;
      const mediaTime =
        typeof metadata?.mediaTime === 'number' && Number.isFinite(metadata.mediaTime)
          ? metadata.mediaTime
          : Number.isFinite(video.currentTime)
            ? video.currentTime
            : lastFrameMediaTimeSec;

      if (presentedFrames === -1 || presentedFrames > lastPresentedFrames) {
        lastPresentedFrames = presentedFrames;
        hasPresentedFirstFrame = true;
        lastFrameWallMs = wallNow;
        lastFrameMediaTimeSec = mediaTime;
        lastVideoTimeWallMs = wallNow;
        lastVideoTimeSec = Number.isFinite(video.currentTime) ? video.currentTime : mediaTime;
        isNetworkStalledOrWaiting = false;
        if (frozenSinceWallMs !== null) {
          opts.onFrameFrozenTelemetry?.(reelId, Math.max(0, wallNow - frozenSinceWallMs));
          frozenSinceWallMs = null;
        }
        prolongedFreezeNotified = false;
      }

      syncNow({ forceResumeSeek: wasHeldByVisualBlock });

      if (currentReelId === reelId && !isReelChanging && opts.getVideo(reelId) === video) {
        try {
          rvfcHandle = rvfcFn.call(video, onFrame);
        } catch {
          rvfcHandle = null;
        }
      }
    };

    try {
      rvfcHandle = rvfcFn.call(video, onFrame);
    } catch {
      supportsRVFC = false;
      rvfcHandle = null;
      rvfcVideoEl = null;
    }
  };

  const readPlaybackQualityFrames = (video: HTMLVideoElement | null): number | undefined => {
    if (!video) return undefined;
    try {
      const q = (video as any).getVideoPlaybackQuality?.();
      if (q && typeof q.totalVideoFrames === 'number' && Number.isFinite(q.totalVideoFrames)) {
        return q.totalVideoFrames;
      }
    } catch {}
    return undefined;
  };

  const syncNow = (syncOpts?: { forceResumeSeek?: boolean; forceLoopSeek?: boolean }): VisualHealthDecision => {
    const active = opts.getActiveReel();
    const audio = opts.getAudio();

    if (!active || active.id !== currentReelId || isReelChanging) {
      if (audio && !audio.paused) audio.pause();
      return lastDecision;
    }

    const video = opts.getVideo(active.id);
    const wallNow = nowFn();

    if (video) {
      const qFrames = readPlaybackQualityFrames(video);
      if (
        !supportsRVFC &&
        typeof qFrames === 'number' &&
        qFrames > 0 &&
        (lastTotalVideoFrames === undefined || qFrames > lastTotalVideoFrames) &&
        !video.paused &&
        video.readyState >= 2 &&
        video.videoWidth > 0
      ) {
        lastTotalVideoFrames = qFrames;
        hasPresentedFirstFrame = true;
        lastFrameWallMs = wallNow;
        lastFrameMediaTimeSec = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        if (frozenSinceWallMs !== null) {
          opts.onFrameFrozenTelemetry?.(active.id, Math.max(0, wallNow - frozenSinceWallMs));
          frozenSinceWallMs = null;
        }
        prolongedFreezeNotified = false;
      }
    }

    const snapshot: VisualFrameSnapshot = {
      nowMs: wallNow,
      videoCurrentTimeSec: video && Number.isFinite(video.currentTime) ? video.currentTime : 0,
      readyState: video ? video.readyState : 0,
      paused: video ? video.paused : true,
      ended: video ? Boolean(video.ended) : false,
      seeking: video ? Boolean(video.seeking) : false,
      videoWidth: video ? video.videoWidth || 0 : 0,
      videoHeight: video ? video.videoHeight || 0 : 0,
      hasPresentedFirstFrame,
      lastFrameWallMs,
      lastFrameMediaTimeSec,
      lastVideoTimeWallMs,
      lastVideoTimeSec,
      supportsRVFC,
      totalVideoFrames: readPlaybackQualityFrames(video),
      isNetworkStalledOrWaiting,
      isPausedIntentional: active.isPaused,
      isAutoplayBlocked: active.isAutoplayBlocked,
      isReelChanging,
      isModalBlocking: active.isModalBlocking,
      isDocumentHidden: active.isDocumentHidden,
    };

    const decision = classifyReelPlaybackState(snapshot);

    if (decision.state === 'frame_frozen') {
      if (frozenSinceWallMs === null) {
        frozenSinceWallMs = wallNow;
      }
      const frozenElapsedMs = wallNow - frozenSinceWallMs;
      if (!prolongedFreezeNotified && frozenElapsedMs >= 3800) {
        prolongedFreezeNotified = true;
        opts.onProlongedFreeze?.(active.id, frozenElapsedMs);
      }
    } else if (decision.state === 'playing') {
      frozenSinceWallMs = null;
      prolongedFreezeNotified = false;
    } else if (decision.state === 'paused_intentional' || decision.state === 'idle' || decision.state === 'autoplay_blocked') {
      frozenSinceWallMs = null;
      prolongedFreezeNotified = false;
    }

    if (decision.state !== lastDecision.state || decision.reason !== lastDecision.reason) {
      lastDecision = decision;
      opts.onStateChange?.(active.id, decision);
    } else {
      lastDecision = decision;
    }

    if (!audio) {
      if (decision.state === 'frame_frozen' || decision.state === 'buffering') {
        wasHeldByVisualBlock = true;
      } else if (decision.state === 'playing') {
        wasHeldByVisualBlock = false;
      }
      return decision;
    }

    // No external music or explicitly silent music track -> ensure <audio> stays stopped & cleared
    if (!active.musicUrl || active.musicVolume <= 0 || active.hasVideoError) {
      if (!audio.paused) audio.pause();
      audio.muted = true;
      audio.volume = 0;
      if (audio.getAttribute?.('src')) {
        audio.removeAttribute?.('src');
        audio.removeAttribute?.('data-reel-id');
      }
      return decision;
    }

    const referenceVideoTimeSec =
      hasPresentedFirstFrame && supportsRVFC
        ? lastFrameMediaTimeSec
        : video && Number.isFinite(video.currentTime)
          ? video.currentTime
          : 0;
    const finiteDuration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined;
    const expectedSec = getExpectedAudioTime(referenceVideoTimeSec, active.settings, finiteDuration);

    audio.volume = active.isMuted ? 0 : active.musicVolume;
    audio.muted = active.isMuted;

    const loadedSrc = audio.getAttribute?.('src');
    const loadedReelId = audio.getAttribute?.('data-reel-id');
    if (loadedSrc !== active.musicUrl || loadedReelId !== active.id) {
      if (!audio.paused) audio.pause();
      opts.onPendingSeekChange?.(expectedSec);
      lastAudioSeekAtMs = 0;
      audio.setAttribute?.('data-reel-id', active.id);
      audio.setAttribute?.('src', active.musicUrl);
      audio.load?.();
    }

    // Hold audio IMMEDIATELY whenever visual playback is blocked, frozen, buffering, paused, or muted
    if (decision.shouldHoldAudio || active.isMuted) {
      if (!audio.paused) {
        audio.pause();
      }
      if (decision.state === 'frame_frozen' || decision.state === 'buffering') {
        wasHeldByVisualBlock = true;
      }
      return decision;
    }

    // Visual playback is healthy ('playing' or 'slow_decode'): keep audio tightly synced without needless seeks
    if (video && Number.isFinite(video.playbackRate) && video.playbackRate > 0) {
      try {
        if (Math.abs(audio.playbackRate - video.playbackRate) > 0.01) {
          audio.playbackRate = video.playbackRate;
        }
      } catch {}
    }

    const isResumingFromBlock = Boolean(syncOpts?.forceResumeSeek || wasHeldByVisualBlock);
    if (audio.readyState >= 1) {
      const targetSec = finiteDuration
        ? Math.min(Math.max(0, expectedSec), Math.max(0, finiteDuration - 0.05))
        : Math.max(0, expectedSec);
      if (
        opts.shouldSeekAudio({
          audioCurrentTimeSec: audio.currentTime,
          expectedSec: targetSec,
          isSeeking: audio.seeking,
          readyState: audio.readyState,
          msSinceLastSeek: wallNow - lastAudioSeekAtMs,
          forceOnLoopWrap: Boolean(syncOpts?.forceLoopSeek),
          forceOnResume: isResumingFromBlock,
        })
      ) {
        try {
          audio.currentTime = targetSec;
          lastAudioSeekAtMs = wallNow;
          opts.onAudioSeeked?.(active.id, targetSec, wallNow);
        } catch {}
      }
    } else {
      opts.onPendingSeekChange?.(expectedSec);
    }

    if (audio.paused && audio.readyState >= 1 && !audio.seeking) {
      const playPromise = audio.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: any) => {
          if (err?.name === 'NotAllowedError') {
            audio.muted = true;
            audio.volume = 0;
            audio.pause();
            opts.onAudioAutoplayBlocked?.();
          }
        });
      }
    }

    wasHeldByVisualBlock = false;
    return decision;
  };

  const attachActiveReel = (reelId: string | null) => {
    cancelPendingRvfc();
    stopMonitor();
    isReelChanging = false;
    currentReelId = reelId;
    const wallNow = nowFn();
    hasPresentedFirstFrame = false;
    lastPresentedFrames = -1;
    lastFrameWallMs = wallNow;
    lastFrameMediaTimeSec = 0;
    lastVideoTimeWallMs = wallNow;
    lastVideoTimeSec = 0;
    lastTotalVideoFrames = undefined;
    isNetworkStalledOrWaiting = false;
    wasHeldByVisualBlock = false;
    frozenSinceWallMs = null;
    prolongedFreezeNotified = false;
    lastDecision = { state: 'idle', shouldHoldAudio: true, reason: 'reel_attached' };

    if (!reelId) return;

    const video = opts.getVideo(reelId);
    if (video) {
      supportsRVFC = typeof (video as any).requestVideoFrameCallback === 'function';
      if (supportsRVFC) {
        scheduleRvfcForVideo(reelId, video);
      } else {
        lastTotalVideoFrames = readPlaybackQualityFrames(video);
      }
    }

    monitorIntervalId = setIntervalImpl(() => {
      syncNow();
    }, 160);

    syncNow();
  };

  const rebindVideoElement = (reelId: string) => {
    if (currentReelId !== reelId || isReelChanging) return;
    const video = opts.getVideo(reelId);
    if (!video) return;
    if (rvfcVideoEl !== video) {
      const wallNow = nowFn();
      hasPresentedFirstFrame = false;
      lastPresentedFrames = -1;
      lastFrameWallMs = wallNow;
      lastFrameMediaTimeSec = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      lastVideoTimeWallMs = wallNow;
      lastVideoTimeSec = lastFrameMediaTimeSec;
      lastTotalVideoFrames = readPlaybackQualityFrames(video);
      scheduleRvfcForVideo(reelId, video);
    }
    syncNow();
  };

  const markReelChanging = () => {
    isReelChanging = true;
    cancelPendingRvfc();
    stopMonitor();
    const audio = opts.getAudio();
    if (audio && !audio.paused) {
      audio.pause();
    }
    lastDecision = { state: 'reel_changing', shouldHoldAudio: true, reason: 'reel_changing' };
  };

  const notifyVideoEvent = (
    reelId: string,
    event: 'waiting' | 'stalled' | 'playing' | 'canplay' | 'loadeddata' | 'pause' | 'seeked' | 'ended' | 'timeupdate'
  ) => {
    if (currentReelId !== reelId || isReelChanging) return;
    const video = opts.getVideo(reelId);
    const wallNow = nowFn();

    if (event === 'waiting' || event === 'stalled') {
      isNetworkStalledOrWaiting = true;
      syncNow();
      return;
    }

    if (event === 'pause' || event === 'ended') {
      isNetworkStalledOrWaiting = false;
      if (video && Number.isFinite(video.currentTime)) {
        lastVideoTimeSec = video.currentTime;
        lastVideoTimeWallMs = wallNow;
      }
      syncNow();
      return;
    }

    if (event === 'seeked') {
      if (video && Number.isFinite(video.currentTime)) {
        lastFrameMediaTimeSec = video.currentTime;
        lastVideoTimeSec = video.currentTime;
      }
      lastFrameWallMs = wallNow;
      lastVideoTimeWallMs = wallNow;
      syncNow({ forceLoopSeek: true });
      return;
    }

    if (event === 'playing' || event === 'canplay' || event === 'loadeddata') {
      if (video && video.readyState >= 3) {
        isNetworkStalledOrWaiting = false;
      }
      if (video && rvfcVideoEl !== video && typeof (video as any).requestVideoFrameCallback === 'function') {
        scheduleRvfcForVideo(reelId, video);
      }
      if (video && !hasPresentedFirstFrame && event === 'playing') {
        lastFrameWallMs = wallNow;
        lastVideoTimeWallMs = wallNow;
      }
      if (video && !supportsRVFC && event === 'playing' && video.readyState >= 2 && video.videoWidth > 0) {
        hasPresentedFirstFrame = true;
        lastFrameWallMs = wallNow;
        lastVideoTimeWallMs = wallNow;
        lastVideoTimeSec = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        lastFrameMediaTimeSec = lastVideoTimeSec;
      }
      syncNow({ forceResumeSeek: wasHeldByVisualBlock });
      return;
    }

    if (event === 'timeupdate' && video) {
      const cur = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const loopedBack = cur + 0.25 < lastVideoTimeSec;
      if (Math.abs(cur - lastVideoTimeSec) > 0.005) {
        lastVideoTimeSec = cur;
        lastVideoTimeWallMs = wallNow;
        if (!supportsRVFC && readPlaybackQualityFrames(video) === undefined && !video.paused && video.readyState >= 2 && video.videoWidth > 0) {
          hasPresentedFirstFrame = true;
          lastFrameWallMs = wallNow;
          lastFrameMediaTimeSec = cur;
          isNetworkStalledOrWaiting = false;
          if (frozenSinceWallMs !== null) {
            opts.onFrameFrozenTelemetry?.(reelId, Math.max(0, wallNow - frozenSinceWallMs));
            frozenSinceWallMs = null;
          }
          prolongedFreezeNotified = false;
        }
      }
      syncNow({
        forceLoopSeek: loopedBack,
        forceResumeSeek: wasHeldByVisualBlock,
      });
    }
  };

  const destroy = () => {
    cancelPendingRvfc();
    stopMonitor();
    currentReelId = null;
    isReelChanging = false;
  };

  const getState = (): ReelAvControllerState => ({
    reelId: currentReelId,
    state: lastDecision.state,
    reason: lastDecision.reason,
    supportsRVFC,
    hasPresentedFirstFrame,
    lastFrameWallMs,
    lastFrameMediaTimeSec,
    frozenSinceWallMs,
  });

  return {
    attachActiveReel,
    rebindVideoElement,
    markReelChanging,
    notifyVideoEvent,
    syncNow,
    tick: () => syncNow(),
    destroy,
    getState,
  };
}

