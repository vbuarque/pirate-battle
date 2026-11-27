// Test-only hook exposed by the app with ?test=1 (see src/ui/game/GameScreen.tsx).
export {};

declare global {
  interface Window {
    __pirate?: {
      controller: {
        setManualClock: (manual: boolean) => void;
        advance: (seconds: number) => void;
        pause: () => void;
      };
      state: () => unknown;
    };
  }
}
