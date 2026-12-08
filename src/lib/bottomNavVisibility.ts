export const SCREENS_WITHOUT_BOTTOM_NAV = new Set(['login', 'register']);

export const TEXT_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'email',
  'password',
  'url',
  'tel',
  'number'
]);

export interface BottomNavVisibilityInput {
  currentScreen: string;
  isKeyboardOpen: boolean;
  isCreateSheetOpen: boolean;
  isShareSheetOpen: boolean;
  isCreatePostModalOpen: boolean;
  isCreateStoryModalOpen?: boolean;
  hiddenModalIds: string[];
}

export function computeBottomNavHidden({
  currentScreen,
  isKeyboardOpen,
  isCreateSheetOpen,
  isShareSheetOpen,
  isCreatePostModalOpen,
  isCreateStoryModalOpen = false,
  hiddenModalIds
}: BottomNavVisibilityInput): boolean {
  return (
    SCREENS_WITHOUT_BOTTOM_NAV.has(currentScreen) ||
    isKeyboardOpen ||
    isCreateSheetOpen ||
    isShareSheetOpen ||
    isCreatePostModalOpen ||
    isCreateStoryModalOpen ||
    hiddenModalIds.length > 0
  );
}

export interface ViewportKeyboardInput {
  viewportWidth: number;
  baselineHeight: number;
  currentHeight: number;
  windowInnerHeight: number;
  visualViewportOffsetTop?: number;
  scale?: number;
  editableFocused: boolean;
  keyboardDismissedWhileFocused: boolean;
}

export function evaluateMobileKeyboard({
  viewportWidth,
  baselineHeight,
  currentHeight,
  windowInnerHeight,
  visualViewportOffsetTop = 0,
  scale = 1,
  editableFocused,
  keyboardDismissedWhileFocused
}: ViewportKeyboardInput): {
  isKeyboardOpen: boolean;
  viewportShrunk: boolean;
  keyboardHeight: number;
} {
  if (viewportWidth >= 1280) {
    return {
      isKeyboardOpen: false,
      viewportShrunk: false,
      keyboardHeight: 0
    };
  }

  const heightDeltaFromBaseline = baselineHeight - currentHeight;
  const viewportShrunk = scale <= 1.05 && heightDeltaFromBaseline > 140;

  const overlayOffset =
    scale <= 1.05
      ? Math.max(0, Math.round(windowInnerHeight - (currentHeight + visualViewportOffsetTop)))
      : 0;
  const keyboardHeight = overlayOffset > 40 ? overlayOffset : 0;

  const isKeyboardOpen =
    viewportShrunk || (editableFocused && !keyboardDismissedWhileFocused);

  return {
    isKeyboardOpen,
    viewportShrunk,
    keyboardHeight
  };
}
