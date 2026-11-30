'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  Boxes,
  Cpu,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  RotateCcw,
  Settings,
  Store,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatRelativeTime } from '@/utils/format';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Estoque', icon: Boxes },
  { id: 'sales', label: 'Vendas', icon: Receipt },
  { id: 'returns', label: 'Devoluções', icon: RotateCcw },
  { id: 'mercadolivre', label: 'Mercado Livre', icon: Store },
  { id: 'reports', label: 'Relatórios', icon: BarChart3 },
];

const NOTIFICATION_TONES = {
  warning: 'bg-warning',
  danger: 'bg-danger',
  accent: 'bg-fg',
  success: 'bg-success',
};

function PopoverPanel({ isOpen, className, children, label }) {
  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          role="dialog"
          aria-label={label}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.14 }}
          className={cn(
            'absolute right-0 top-[calc(100%+10px)] z-50 w-[320px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-line-strong bg-card',
            className
          )}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function IconButton({ label, active, onClick, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={active}
      title={label}
      className={cn(
        'relative flex h-10 w-10 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-elevated hover:text-fg',
        active && 'bg-elevated text-fg'
      )}
    >
      {children}
      {badge ? (
        <span
          className="absolute right-2 top-2 flex h-2 w-2 rounded-full bg-danger ring-2 ring-card"
          aria-hidden="true"
        />
      ) : null}
    </button>
  );
}

export function FloatingNavbar({
  activeView,
  onViewChange,
  notifications = [],
  syncing = false,
  lastUpdatedAt,
  user,
  onLogout,
  onRefresh,
  mlStatus,
}) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [openPopoverId, setOpenPopoverId] = useState(null);
  const navRef = useRef(null);
  const initials = String(user?.displayName || user?.email || 'A')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  useEffect(() => {
    if (!openPopoverId) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (!navRef.current?.contains(event.target)) {
        setOpenPopoverId(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpenPopoverId(null);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPopoverId]);

  function togglePopover(id) {
    setOpenPopoverId((current) => (current === id ? null : id));
  }

  function closePopover() {
    setOpenPopoverId(null);
  }

  function navigate(viewId) {
    onViewChange(viewId);
    setIsMobileOpen(false);
    closePopover();
  }

  return (
    <div className="sticky top-0 z-50 px-3 pt-3 sm:px-4 sm:pt-4">
      <nav
        aria-label="Navegacao principal"
        ref={navRef}
        className="relative mx-auto flex h-14 max-w-[1400px] items-center gap-2 rounded-2xl border border-line bg-card/90 px-3 backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="flex h-10 shrink-0 items-center gap-2.5 rounded-xl pl-1.5 pr-3 transition-colors hover:bg-white/[0.05]"
          aria-label="Aletec, ir para o Dashboard"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fg text-canvas">
            <Cpu size={17} aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-fg">Aletec</span>
        </button>

        <ul className="mx-auto hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activeView;

            return (
              <li key={item.id} className="relative">
                <button
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13px] font-medium transition-colors',
                    isActive ? 'text-fg' : 'text-fg-muted hover:text-fg'
                  )}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="navbar-active-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                      className="absolute inset-0 rounded-[10px] border border-white/[0.1] bg-white/[0.08]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <item.icon size={15} aria-hidden="true" className="relative hidden xl:block" />
                  <span className="relative">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <span
            className={cn(
              'mr-1 hidden items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-fg-subtle md:flex',
              syncing && 'text-fg'
            )}
            aria-live="polite"
          >
            {syncing ? (
              <>
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                Sincronizando
              </>
            ) : lastUpdatedAt ? (
              <>Atualizado {formatRelativeTime(lastUpdatedAt)}</>
            ) : null}
          </span>

          <div className="relative">
            <IconButton
              label={`Notificacoes${notifications.length ? ` (${notifications.length})` : ''}`}
              active={openPopoverId === 'notifications'}
              onClick={() => togglePopover('notifications')}
              badge={notifications.length > 0}
            >
              <Bell size={18} aria-hidden="true" />
            </IconButton>

            <PopoverPanel isOpen={openPopoverId === 'notifications'} label="Notificacoes">
              <div className="border-b border-line px-4 py-3">
                <p className="text-sm font-semibold text-fg">Notificações</p>
                <p className="text-xs text-fg-subtle">
                  Pendências calculadas a partir dos registros.
                </p>
              </div>
              {notifications.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-fg-subtle">
                  Nenhuma pendência no momento.
                </p>
              ) : (
                <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                  {notifications.map((notification) => (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => navigate(notification.view)}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated"
                      >
                        <span
                          className={cn(
                            'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                            NOTIFICATION_TONES[notification.tone] || 'bg-fg-subtle'
                          )}
                          aria-hidden="true"
                        />
                        <span>
                          <span className="block text-sm font-medium text-fg">
                            {notification.title}
                          </span>
                          <span className="mt-0.5 block text-xs text-fg-subtle">
                            {notification.description}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </PopoverPanel>
          </div>

          <div className="relative">
            <IconButton
              label="Configuracoes"
              active={openPopoverId === 'settings'}
              onClick={() => togglePopover('settings')}
            >
              <Settings size={18} aria-hidden="true" />
            </IconButton>

            <PopoverPanel
              isOpen={openPopoverId === 'settings'}
              label="Configuracoes"
              className="w-[280px]"
            >
              <div className="border-b border-line px-4 py-3">
                <p className="text-sm font-semibold text-fg">Configurações</p>
              </div>
              <div className="space-y-1 p-2">
                <button
                  type="button"
                  onClick={() => {
                    closePopover();
                    onRefresh?.();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-fg transition-colors hover:bg-elevated"
                >
                  <RefreshCw size={16} className="text-fg-subtle" aria-hidden="true" />
                  Recarregar dados
                </button>
                <button
                  type="button"
                  onClick={() => navigate('mercadolivre')}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-fg transition-colors hover:bg-elevated"
                >
                  <span className="flex items-center gap-3">
                    <Store size={16} className="text-fg-subtle" aria-hidden="true" />
                    Integração Mercado Livre
                  </span>
                  <span
                    className={cn(
                      'text-[11px] font-semibold',
                      mlStatus?.connected ? 'text-success' : 'text-fg-subtle'
                    )}
                  >
                    {mlStatus?.connected ? 'Conectada' : 'Desconectada'}
                  </span>
                </button>
              </div>
              <p className="border-t border-line px-4 py-3 text-[11px] leading-relaxed text-fg-subtle">
                Tema escuro padrão. Credenciais e tokens permanecem no servidor.
              </p>
            </PopoverPanel>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover('profile')}
              aria-label="Perfil"
              aria-expanded={openPopoverId === 'profile'}
              className="ml-0.5 flex h-10 items-center gap-2 rounded-xl px-1.5 transition-colors hover:bg-elevated"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-elevated text-xs font-semibold text-fg">
                {initials}
              </span>
            </button>

            <PopoverPanel
              isOpen={openPopoverId === 'profile'}
              label="Perfil"
              className="w-[260px]"
            >
              <div className="border-b border-line px-4 py-3">
                <p className="truncate text-sm font-semibold text-fg">
                  {user?.displayName || 'Usuário'}
                </p>
                <p className="truncate text-xs text-fg-subtle">{user?.email}</p>
              </div>
              <div className="p-2">
                <button
                  type="button"
                  onClick={() => {
                    closePopover();
                    onLogout?.();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-danger transition-colors hover:bg-danger-soft"
                >
                  <LogOut size={16} aria-hidden="true" />
                  Sair do sistema
                </button>
              </div>
            </PopoverPanel>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileOpen((current) => !current)}
            aria-label={isMobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={isMobileOpen}
            className="ml-0.5 flex h-10 w-10 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-elevated hover:text-fg lg:hidden"
          >
            {isMobileOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>
        </div>

        <AnimatePresence>
          {isMobileOpen ? (
            <motion.ul
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-x-0 top-[calc(100%+8px)] grid grid-cols-2 gap-1 rounded-2xl border border-line-strong bg-card p-2 sm:grid-cols-3 lg:hidden"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = item.id === activeView;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                        isActive
                          ? 'border border-white/[0.1] bg-white/[0.08] text-fg'
                          : 'text-fg-muted hover:bg-elevated hover:text-fg'
                      )}
                    >
                      <item.icon size={17} aria-hidden="true" />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </motion.ul>
          ) : null}
        </AnimatePresence>
      </nav>
    </div>
  );
}
