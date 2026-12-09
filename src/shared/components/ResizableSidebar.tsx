import { createContext, useContext, type HTMLAttributes, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';
import clsx from 'clsx';

interface ResizableSidebarProps extends HTMLAttributes<HTMLDivElement> {
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
  openedWidth: string;
  closedWidth?: string;
}

interface SidebarContextType {
  isOpen: boolean;
  onToggle: () => void;
  openedWidth: string;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

const ResizableSidebar = ({ isOpen, onToggle, children, openedWidth }: ResizableSidebarProps) => {
  return (
    <SidebarContext.Provider value={{ isOpen, onToggle, openedWidth }}>
      <div className="relative flex flex-row overflow-hidden">{children}</div>
    </SidebarContext.Provider>
  );
};

const Main = ({ children }: { children: ReactNode }) => {
  return (
    <div className="flex-1 min-w-0 px-3 pt-3 pb-6 overflow-y-auto overflow-x-hidden">
      {children}
    </div>
  );
};

const Sidebar = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation('common');
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('Sidebar must be used within ResizableSidebar');
  }
  const { isOpen, onToggle, openedWidth } = context;

  if (!isOpen) return null;

  return (
    <div
      className={clsx(
        'flex flex-col flex-none border-l border-(--palette-line-soft) transition-all duration-200 sticky top-0 self-start max-h-[calc(100vh-12rem-var(--app-footer-h))] overflow-y-auto',
        openedWidth,
        'p-4',
      )}
    >
      {/* Close button */}
      <button
        type="button"
        onClick={onToggle}
        className="w-6 h-6 flex items-center justify-center rounded-md text-(--palette-gray-400) hover:text-(--palette-gray-600) hover:bg-(--palette-surface-3) transition-all mb-2 shrink-0"
        title={t('actions.closePanel')}
      >
        <Icon style="solid" name="xmark" className="size-3.5" />
      </button>
      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );
};

ResizableSidebar.Sidebar = Sidebar;
ResizableSidebar.Main = Main;

export default ResizableSidebar;
