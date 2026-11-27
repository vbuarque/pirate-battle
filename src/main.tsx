import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { MatchSyncProvider } from './api/MatchSyncProvider';
import { createQueryClient } from './api/queries';
import { applyScenarioFromUrl } from './mocks/scenarios';
import './index.css';

/**
 * Starts the MSW service worker before the app renders, in development AND in
 * the published build, so the ranking and history APIs always answer.
 */
async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_ENABLE_MOCKS === 'false') return;
  applyScenarioFromUrl();
  const { worker } = await import('./mocks/browser');
  await worker.start({
    onUnhandledFrame: 'bypass',
    quiet: !import.meta.env.DEV,
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  });
}

const queryClient = createQueryClient();

enableMocking()
  .catch((error: unknown) => {
    // Without the mocks the game still works; only ranking and history fail.
    console.warn('Could not start the API mocks', error);
  })
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <MatchSyncProvider>
            <App />
          </MatchSyncProvider>
        </QueryClientProvider>
      </StrictMode>,
    );
  });
