import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useApiVersion } from '@shared/api/version';

/** `v6.3.0 · web cd9e5df · api 5d38beb`; the api label is spelled out only when it differs from the web one. */
const VersionText = () => {
  const webLabel = import.meta.env.VITE_APP_VERSION || 'dev';
  const webSha = import.meta.env.VITE_GIT_SHA?.slice(0, 7);
  const { data: releaseId } = useApiVersion();

  const plus = releaseId?.indexOf('+') ?? -1;
  const apiSha = plus > 0 ? releaseId?.slice(plus + 1, plus + 8) : undefined;
  const apiLabel = plus > 0 ? releaseId?.slice(0, plus) : undefined;

  const text = [
    webLabel,
    webSha && `web ${webSha}`,
    apiSha && `api ${apiLabel !== webLabel ? `${apiLabel} ` : ''}${apiSha}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return <span className="shrink-0 whitespace-nowrap">{text}</span>;
};

/**
 * Copyright and build version. Signed in: a `shrink-0` row under every layout (mounted once in
 * ProtectedRoute; the layouts are `h-app-shell`), so sticky bars inside the page sit above it, with a
 * left offset that mirrors the layouts' fixed sidebar.
 * `anonymous` (the login page): copyright only, centred, no sidebar offset and no colours of its own;
 * <VersionText/> is not rendered, so its /version request is never made.
 */
const AppFooter = ({
  anonymous = false,
  className,
}: {
  anonymous?: boolean;
  className?: string;
}) => {
  const { t } = useTranslation('common');

  return (
    <footer
      className={clsx(
        'h-(--app-footer-h) shrink-0 text-xs',
        !anonymous &&
          'border-t border-(--palette-line) bg-(--app-canvas) text-(--palette-gray-500) lg:pl-[var(--cas-sidebar-w)] transition-all duration-300',
        className,
      )}
    >
      <div
        className={clsx(
          'flex h-full items-center gap-4 px-4 sm:px-6',
          anonymous ? 'justify-center' : 'justify-between',
        )}
      >
        <span className="min-w-0 truncate">
          {t('footer.copyright', { year: new Date().getFullYear() })}
        </span>
        {!anonymous && <VersionText />}
      </div>
    </footer>
  );
};

export default AppFooter;
