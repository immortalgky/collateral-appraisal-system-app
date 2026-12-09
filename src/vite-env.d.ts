/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Release label stamped by the release build, e.g. `v6.3.0`; unset in local dev. */
  readonly VITE_APP_VERSION?: string;
  /** Full FE commit sha stamped by the release build; unset in local dev. */
  readonly VITE_GIT_SHA?: string;
}

declare module '*.svg' {
  const content: string;
  export default content;
}
