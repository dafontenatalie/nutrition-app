/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
}
interface ImportMetaEnv {
  /** Optional: point at a locally running edge function, e.g. http://localhost:8000 */
  readonly VITE_FUNCTIONS_URL?: string
}
