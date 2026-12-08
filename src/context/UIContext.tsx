import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef
} from 'react';
import {
  TEXT_INPUT_TYPES,
  computeBottomNavHidden,
  evaluateMobileKeyboard
} from '../lib/bottomNavVisibility';

interface ShareData {
  targetId: string;
  targetType: string;
  title: string;
  authorName: string;
  thumbnail?: string;
  videoUrl?: string;
  allowShares?: boolean;
}

interface ToastData {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

interface UIContextType {
  isCreateSheetOpen: boolean;
  setCreateSheetOpen: (open: boolean) => void;
  isShareSheetOpen: boolean;
  setShareSheetOpen: (open: boolean) => void;
  shareData: ShareData | null;
  openShareSheet: (data: ShareData) => void;
  createIntent: string | null;
  setCreateIntent: (intent: string | null) => void;
  isCreatePostModalOpen: boolean;
  setCreatePostModalOpen: (open: boolean) => void;
  isCreateStoryModalOpen: boolean;
  setCreateStoryModalOpen: (open: boolean) => void;
  toast: ToastData | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  hideToast: () => void;
  // Dynamic BottomNav visibility & keyboard/screen tracking
  currentScreen: string;
  setCurrentScreen: (screen: string) => void;
  isKeyboardOpen: boolean;
  keyboardHeight: number;
  activeModalIds: string[];
  setModalBottomNavHidden: (modalId: string, hidden: boolean) => void;
  isBottomNavHidden: boolean;
  // Focused reading mode
  isFocusedReading: boolean;
  setFocusedReading: (active: boolean) => void;
  // Menu drawer state
  isMenuOpen: boolean;
  setMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const isEditableElement = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) {
    return !target.disabled && !target.readOnly;
  }
  if (target instanceof HTMLInputElement) {
    if (target.disabled || target.readOnly) return false;
    return TEXT_INPUT_TYPES.has((target.type || 'text').toLowerCase());
  }
  return false;
};

const UIContext = createContext<UIContextType | undefined>(undefined);

export const UIProvider = ({ children }: { children: ReactNode }) => {
  const [isCreateSheetOpen, setCreateSheetOpen] = useState(false);
  const [isShareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [createIntent, setCreateIntent] = useState<string | null>(null);
  const [isCreatePostModalOpen, setCreatePostModalOpen] = useState(false);
  const [isCreateStoryModalOpen, setCreateStoryModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const [currentScreen, setCurrentScreen] = useState<string>('home');
  const [hiddenModalIds, setHiddenModalIds] = useState<string[]>([]);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);
  const [isFocusedReading, setFocusedReading] = useState<boolean>(false);
  const [isMenuOpen, setMenuOpen] = useState<boolean>(false);

  const baselineHeightRef = useRef<number>(
    typeof window !== 'undefined' ? window.visualViewport?.height || window.innerHeight : 0
  );
  const lastWidthRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerWidth : 0
  );
  const hadViewportShrinkRef = useRef<boolean>(false);
  const keyboardDismissedWhileFocusedRef = useRef<boolean>(false);
  const inputFocusedRef = useRef<boolean>(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const evaluateKeyboardState = useCallback(() => {
    if (typeof window === 'undefined') return;

    const currentWidth = window.innerWidth;
    if (currentWidth >= 1280) {
      hadViewportShrinkRef.current = false;
      keyboardDismissedWhileFocusedRef.current = false;
      setIsKeyboardOpen(false);
      setKeyboardHeight(0);
      return;
    }

    const vv = window.visualViewport;
    const currentVvHeight = vv ? vv.height : window.innerHeight;
    const scale = vv ? vv.scale : 1;

    // Reset baseline on orientation / major width changes
    if (Math.abs(currentWidth - lastWidthRef.current) > 50) {
      lastWidthRef.current = currentWidth;
      baselineHeightRef.current = currentVvHeight;
      hadViewportShrinkRef.current = false;
      keyboardDismissedWhileFocusedRef.current = false;
    }

    const editableFocused = inputFocusedRef.current || isEditableElement(document.activeElement);

    if (!editableFocused && currentVvHeight > baselineHeightRef.current) {
      baselineHeightRef.current = currentVvHeight;
    } else if (baselineHeightRef.current === 0) {
      baselineHeightRef.current = currentVvHeight;
    }

    const result = evaluateMobileKeyboard({
      viewportWidth: currentWidth,
      baselineHeight: baselineHeightRef.current,
      currentHeight: currentVvHeight,
      windowInnerHeight: window.innerHeight,
      visualViewportOffsetTop: vv ? vv.offsetTop : 0,
      scale,
      editableFocused,
      keyboardDismissedWhileFocused: keyboardDismissedWhileFocusedRef.current
    });

    if (result.viewportShrunk) {
      hadViewportShrinkRef.current = true;
      keyboardDismissedWhileFocusedRef.current = false;
    } else if (
      hadViewportShrinkRef.current &&
      baselineHeightRef.current - currentVvHeight < 40
    ) {
      hadViewportShrinkRef.current = false;
      if (editableFocused) {
        keyboardDismissedWhileFocusedRef.current = true;
      }
    }

    const finalState = evaluateMobileKeyboard({
      viewportWidth: currentWidth,
      baselineHeight: baselineHeightRef.current,
      currentHeight: currentVvHeight,
      windowInnerHeight: window.innerHeight,
      visualViewportOffsetTop: vv ? vv.offsetTop : 0,
      scale,
      editableFocused,
      keyboardDismissedWhileFocused: keyboardDismissedWhileFocusedRef.current
    });

    setKeyboardHeight(finalState.keyboardHeight);
    setIsKeyboardOpen(finalState.isKeyboardOpen);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFocusIn = (e: FocusEvent) => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (isEditableElement(e.target)) {
        inputFocusedRef.current = true;
        keyboardDismissedWhileFocusedRef.current = false;
        evaluateKeyboardState();
      }
    };

    const handleFocusOut = () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
      }
      blurTimerRef.current = setTimeout(() => {
        blurTimerRef.current = null;
        if (!isEditableElement(document.activeElement)) {
          inputFocusedRef.current = false;
          keyboardDismissedWhileFocusedRef.current = false;
        }
        evaluateKeyboardState();
      }, 120);
    };

    const handlePointerDown = (e: Event) => {
      if (isEditableElement(e.target) && document.activeElement === e.target) {
        inputFocusedRef.current = true;
        keyboardDismissedWhileFocusedRef.current = false;
        evaluateKeyboardState();
      }
    };

    const handleViewportChange = () => {
      evaluateKeyboardState();
    };

    const handleOrientationChange = () => {
      setTimeout(() => {
        baselineHeightRef.current =
          window.visualViewport?.height || window.innerHeight;
        lastWidthRef.current = window.innerWidth;
        hadViewportShrinkRef.current = false;
        evaluateKeyboardState();
      }, 250);
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleOrientationChange);

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleViewportChange);
      vv.addEventListener('scroll', handleViewportChange);
    }

    evaluateKeyboardState();

    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleOrientationChange);
      if (vv) {
        vv.removeEventListener('resize', handleViewportChange);
        vv.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, [evaluateKeyboardState]);

  const setModalBottomNavHidden = useCallback((modalId: string, hidden: boolean) => {
    setHiddenModalIds((prev) => {
      const exists = prev.includes(modalId);
      if (hidden && !exists) return [...prev, modalId];
      if (!hidden && exists) return prev.filter((id) => id !== modalId);
      return prev;
    });
  }, []);

  const isBottomNavHidden = useMemo(
    () =>
      isFocusedReading ||
      computeBottomNavHidden({
        currentScreen,
        isKeyboardOpen,
        isCreateSheetOpen,
        isShareSheetOpen,
        isCreatePostModalOpen,
        isCreateStoryModalOpen,
        hiddenModalIds
      }),
    [
      isFocusedReading,
      currentScreen,
      isKeyboardOpen,
      isCreateSheetOpen,
      isShareSheetOpen,
      isCreatePostModalOpen,
      isCreateStoryModalOpen,
      hiddenModalIds
    ]
  );

  const openShareSheet = (data: ShareData) => {
    setShareData(data);
    setShareSheetOpen(true);
  };

  const showToast = useCallback(
    (message: string, type: 'info' | 'success' | 'error' = 'info') => {
      const id = Math.random().toString(36).substring(2, 9);
      setToast({ id, message, type });
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 4500);
    },
    []
  );

  const hideToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    const handleGlobalToast = (event: Event) => {
      const detail = (
        event as CustomEvent<{ message?: string; type?: 'info' | 'success' | 'error' }>
      ).detail;
      if (detail?.message) {
        showToast(detail.message, detail.type || 'info');
      }
    };
    window.addEventListener('konecta-toast', handleGlobalToast);
    return () => window.removeEventListener('konecta-toast', handleGlobalToast);
  }, [showToast]);

  return (
    <UIContext.Provider
      value={{
        isCreateSheetOpen,
        setCreateSheetOpen,
        isShareSheetOpen,
        setShareSheetOpen,
        shareData,
        openShareSheet,
        createIntent,
        setCreateIntent,
        isCreatePostModalOpen,
        setCreatePostModalOpen,
        isCreateStoryModalOpen,
        setCreateStoryModalOpen,
        toast,
        showToast,
        hideToast,
        currentScreen,
        setCurrentScreen,
        isKeyboardOpen,
        keyboardHeight,
        activeModalIds: hiddenModalIds,
        setModalBottomNavHidden,
        isBottomNavHidden,
        isFocusedReading,
        setFocusedReading,
        isMenuOpen,
        setMenuOpen
      }}
    >
      {children}
      {toast && (
        <div
          role="alert"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-[9999] max-w-md w-[92%] sm:w-auto px-5 py-3.5 bg-konecta-navy text-white rounded-2xl shadow-2xl border border-konecta-gold/30 flex items-center justify-between gap-4 transition-all duration-200 animate-in fade-in slide-in-from-bottom-4 ${
            isBottomNavHidden
              ? 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] xl:bottom-6'
          }`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`text-sm font-bold ${
                toast.type === 'error'
                  ? 'text-red-400'
                  : toast.type === 'success'
                    ? 'text-green-400'
                    : 'text-konecta-gold'
              }`}
            >
              {toast.type === 'error' ? '!' : toast.type === 'success' ? '✓' : 'ℹ'}
            </span>
            <p className="text-xs sm:text-sm font-medium tracking-wide text-gray-100">
              {toast.message}
            </p>
          </div>
          <button
            type="button"
            onClick={hideToast}
            aria-label="Fechar"
            className="text-gray-400 hover:text-white text-xs font-bold uppercase tracking-wider ml-2 min-w-[32px] min-h-[32px] flex items-center justify-center"
          >
            ✕
          </button>
        </div>
      )}
    </UIContext.Provider>
  );
};

export const useUI = () => {
  const context = useContext(UIContext);
  if (!context) {
    throw new Error('useUI must be used within a UIProvider');
  }
  return context;
};

export const useToast = () => {
  const { showToast, hideToast } = useUI();
  return { showToast, hideToast };
};

/**
 * Declaratively hides BottomNav while a modal/drawer/overlay is active
 * and guarantees cleanup when the modal closes or component unmounts.
 */
export const useHideBottomNav = (modalId: string, active: boolean) => {
  const { setModalBottomNavHidden } = useUI();

  useEffect(() => {
    setModalBottomNavHidden(modalId, active);
    return () => {
      setModalBottomNavHidden(modalId, false);
    };
  }, [modalId, active, setModalBottomNavHidden]);
};

/**
 * Syncs global focused reading state and resets it automatically on unmount.
 */
export const useFocusedReadingCleanup = () => {
  const { setFocusedReading } = useUI();

  useEffect(() => {
    return () => {
      setFocusedReading(false);
    };
  }, [setFocusedReading]);
};
