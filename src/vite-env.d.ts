/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the ranking/history API. Defaults to "/api" (served by MSW). */
  readonly VITE_API_BASE_URL?: string;
  /** Set to "false" to disable the MSW mocks (for a real backend). Defaults to enabled. */
  readonly VITE_ENABLE_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
