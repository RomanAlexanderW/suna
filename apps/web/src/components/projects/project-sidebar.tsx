'use client';

import * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  FolderOpen,
  KeyRound,
  Loader2,
  MessageSquare,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  SquarePen,
  Timer,
  Webhook,
  type LucideIcon,
} from 'lucide-react';
import {
  fontWeights,
  springs,
  useProximityHover,
  useRegisterProximityItem,
} from '@kortix/design-system';

import { Kbd } from '@/components/ui/kbd';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

import { ProjectSelector } from '@/components/projects/project-selector';
import { ProjectSessionList } from '@/components/projects/project-session-list';
import { UserMenu } from '@/components/sidebar/user-menu';
import { useAdminRole } from '@/hooks/admin';
import { useAuth } from '@/components/AuthProvider';
import { useIsMobile } from '@/hooks/utils';
import { createProjectSession } from '@/lib/projects-client';
import { toast } from '@/lib/toast';

const FLOATING_SHELL_OVERRIDE =
  '[&_[data-sidebar=sidebar]]:!bg-transparent ' +
  '[&_[data-sidebar=sidebar]]:!border-0 ' +
  '[&_[data-sidebar=sidebar]]:!shadow-none ' +
  '[&_[data-sidebar=sidebar]]:!rounded-none';

interface CustomizeItem {
  slug: string;
  label: string;
  icon?: LucideIcon;
  glyph?: string;
}

const CUSTOMIZE_ITEMS: readonly CustomizeItem[] = [
  { slug: 'files',     label: 'Files',     icon: FolderOpen },
  { slug: 'skills',    label: 'Skills',    icon: Sparkles },
  { slug: 'agents',    label: 'Agents',    icon: Bot },
  { slug: 'commands',  label: 'Commands',  glyph: '/' },
  { slug: 'secrets',   label: 'Secrets',   icon: KeyRound },
  { slug: 'schedules', label: 'Schedules', icon: Timer },
  { slug: 'webhooks',  label: 'Webhooks',  icon: Webhook },
  { slug: 'channels',  label: 'Channels',  icon: MessageSquare },
];

const SETTINGS_ITEM: CustomizeItem = { slug: 'settings', label: 'Settings', icon: SettingsIcon };

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return true;
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

function isRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function ProjectSidebar({ projectId }: { projectId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const { data: adminRoleData } = useAdminRole();
  const isAdmin = adminRoleData?.isAdmin ?? false;

  const { user: authUser } = useAuth();
  const user = React.useMemo(
    () => ({
      name:
        authUser?.user_metadata?.name ||
        authUser?.email?.split('@')[0] ||
        'User',
      email: authUser?.email ?? '',
      avatar:
        authUser?.user_metadata?.avatar_url ||
        authUser?.user_metadata?.picture ||
        '',
      isAdmin,
    }),
    [authUser, isAdmin],
  );

  const createSession = useMutation({
    mutationFn: () => createProjectSession(projectId),
    onSuccess: (session) => {
      queryClient.invalidateQueries({ queryKey: ['project-sessions', projectId] });
      router.push(`/projects/${projectId}/sessions/${session.session_id}`);
      if (isMobile) setOpenMobile(false);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to start session');
    },
  });

  const handleNewSession = useCallback(() => {
    if (createSession.isPending) return;
    createSession.mutate();
  }, [createSession]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        (event.key === 'j' || event.key === 'J')
      ) {
        event.preventDefault();
        handleNewSession();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleNewSession]);

  const customizeItems = React.useMemo(
    () =>
      CUSTOMIZE_ITEMS.map((item) => ({
        ...item,
        href: `/projects/${projectId}/${item.slug}`,
      })),
    [projectId],
  );

  const settingsHref = `/projects/${projectId}/settings`;

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      className={FLOATING_SHELL_OVERRIDE}
    >
      <SidebarHeader className="gap-2 px-2 pt-2 pb-1 group-data-[collapsible=icon]:px-1">
        <div className="group-data-[collapsible=icon]:hidden">
          <ProjectSelector />
        </div>

        <div className="px-1 group-data-[collapsible=icon]:hidden">
          <SidebarSearch />
        </div>
      </SidebarHeader>

      <SidebarContent className="px-1.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
        <CompactRail
          projectId={projectId}
          handleNewSession={handleNewSession}
          isCreating={createSession.isPending}
          pathname={pathname}
        />

        <div className="flex h-full min-h-0 flex-col group-data-[collapsible=icon]:hidden">
          <NewSessionButton
            onClick={handleNewSession}
            disabled={createSession.isPending}
          />

          <SessionsSection projectId={projectId} />

          <div className="flex flex-1 flex-col pt-3">
            <SectionLabel>Customize</SectionLabel>
            <ProximityNavGroup
              items={customizeItems}
              pathname={pathname}
              tailItems={[{ ...SETTINGS_ITEM, href: settingsHref }]}
              tailLabel="Project"
            />
          </div>
        </div>
      </SidebarContent>

      <SidebarFooter className="px-2 pb-2.5 group-data-[collapsible=icon]:px-1">
        <UserMenu user={user} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pb-1.5 pt-1 font-sans text-[0.65rem] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
      {children}
    </div>
  );
}

function NewSessionButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  const [isMac, setIsMac] = React.useState(true);
  useEffect(() => {
    setIsMac(isMacPlatform());
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { activeIndex, itemRects, sessionRef, handlers, registerItem, measureItems } =
    useProximityHover<HTMLDivElement>(containerRef, { axis: 'y' });

  useRegisterProximityItem(
    registerItem,
    0,
    buttonRef as unknown as RefObject<HTMLElement | null>,
  );

  useEffect(() => {
    measureItems();
  }, [measureItems]);

  const hoverRect = activeIndex !== null ? itemRects[activeIndex] : null;

  return (
    <div ref={containerRef} className="relative" {...handlers}>
      <AnimatePresence>
        {hoverRect && !disabled ? (
          <motion.div
            key={`new-hover-${sessionRef.current}`}
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 rounded-lg bg-sidebar-accent/60"
            initial={{ top: hoverRect.top, height: hoverRect.height, opacity: 0 }}
            animate={{ top: hoverRect.top, height: hoverRect.height, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={springs.moderate}
          />
        ) : null}
      </AnimatePresence>

      <button
        ref={buttonRef}
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'group/new relative z-10 flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 font-sans text-sm text-muted-foreground transition-colors',
          'hover:text-foreground',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        {disabled ? (
          <Loader2 className="size-4 shrink-0 animate-spin" />
        ) : (
          <SquarePen className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover/new:text-foreground" />
        )}
        <span className="flex-1 text-left">
          {disabled ? 'Creating…' : 'New session'}
        </span>
        <span className="hidden items-center gap-0.5 opacity-0 transition-opacity group-hover/new:opacity-100 sm:inline-flex">
          <Kbd className="h-4 min-w-4 px-1 text-[0.6rem]">{isMac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd className="h-4 min-w-4 px-1 text-[0.6rem]">J</Kbd>
        </span>
      </button>
    </div>
  );
}

function SidebarSearch() {
  const [isMac, setIsMac] = React.useState(true);
  useEffect(() => {
    setIsMac(isMacPlatform());
  }, []);

  function open() {
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        code: 'KeyK',
        metaKey: isMac,
        ctrlKey: !isMac,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl border border-sidebar-border bg-background/40 px-3 py-2 text-left font-sans text-sm text-muted-foreground transition-colors',
        'hover:bg-background/70',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <Search className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="flex-1 truncate">Jump to…</span>
      <span className="hidden items-center gap-1 text-[0.65rem] sm:inline-flex">
        <Kbd className="h-4 min-w-4 px-1 text-[0.6rem]">{isMac ? '⌘' : 'Ctrl'}</Kbd>
        <Kbd className="h-4 min-w-4 px-1 text-[0.6rem]">K</Kbd>
      </span>
    </button>
  );
}

function SessionsSection({ projectId }: { projectId: string }) {
  return (
    <div className="flex min-h-0 flex-col pt-3">
      <SectionLabel>Sessions</SectionLabel>
      <div className="max-h-[36vh] min-h-0 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
        <ProjectSessionList projectId={projectId} />
      </div>
    </div>
  );
}

interface ProxItem {
  href: string;
  label: string;
  icon?: LucideIcon;
  glyph?: string;
}

function ProximityNavGroup({
  items,
  pathname,
  tailItems,
  tailLabel,
}: {
  items: ProxItem[];
  pathname: string | null;
  tailItems?: ProxItem[];
  tailLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { activeIndex, itemRects, sessionRef, handlers, registerItem, measureItems } =
    useProximityHover<HTMLDivElement>(containerRef, { axis: 'y' });

  const allItems = useMemo(
    () => (tailItems ? [...items, ...tailItems] : items),
    [items, tailItems],
  );
  const activeRouteIdx = allItems.findIndex((item) => isRouteActive(pathname, item.href));

  useEffect(() => {
    measureItems();
  }, [allItems.length, measureItems]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => measureItems());
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [measureItems]);

  const hoverRect = activeIndex !== null ? itemRects[activeIndex] : null;
  const activeRect = activeRouteIdx >= 0 ? itemRects[activeRouteIdx] : null;
  const hoverIsOnActive = activeIndex === activeRouteIdx;

  const hasTail = !!tailItems && tailItems.length > 0;

  return (
    <div
      ref={containerRef}
      className={cn('relative', hasTail && 'flex flex-1 flex-col')}
      {...handlers}
    >
      {activeRect ? (
        <motion.div
          aria-hidden
          className={cn(
            'pointer-events-none absolute left-0 right-0 rounded-lg transition-colors duration-150',
            activeIndex !== null && !hoverIsOnActive
              ? 'bg-muted-foreground/[0.04]'
              : 'bg-muted-foreground/10',
          )}
          initial={false}
          animate={{ top: activeRect.top, height: activeRect.height }}
          transition={springs.moderate}
        />
      ) : null}

      <AnimatePresence>
        {hoverRect && !hoverIsOnActive ? (
          <motion.div
            key={`hover-${sessionRef.current}`}
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 rounded-lg bg-sidebar-accent/60"
            initial={{
              top: hoverRect.top,
              height: hoverRect.height,
              opacity: 0,
            }}
            animate={{
              top: hoverRect.top,
              height: hoverRect.height,
              opacity: 1,
            }}
            exit={{ opacity: 0 }}
            transition={springs.moderate}
          />
        ) : null}
      </AnimatePresence>

      {items.map((item, index) => (
        <ProximityNavLink
          key={item.href}
          item={item}
          index={index}
          isActive={index === activeRouteIdx}
          isHovered={index === activeIndex}
          registerItem={registerItem}
        />
      ))}

      {hasTail ? (
        <div className="mt-auto pt-3">
          {tailLabel ? <SectionLabel>{tailLabel}</SectionLabel> : null}
          {tailItems!.map((item, i) => {
            const index = items.length + i;
            return (
              <ProximityNavLink
                key={item.href}
                item={item}
                index={index}
                isActive={index === activeRouteIdx}
                isHovered={index === activeIndex}
                registerItem={registerItem}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function ProximityNavLink({
  item,
  index,
  isActive,
  isHovered,
  registerItem,
}: {
  item: ProxItem;
  index: number;
  isActive: boolean;
  isHovered: boolean;
  registerItem: (index: number, element: HTMLElement | null) => void;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  useRegisterProximityItem(
    registerItem,
    index,
    linkRef as unknown as RefObject<HTMLElement | null>,
  );

  const emphasized = isActive || isHovered;
  const Icon = item.icon;

  return (
    <Link
      ref={linkRef}
      href={item.href}
      className={cn(
        'relative z-10 flex items-center gap-2.5 rounded-lg px-3 py-1.5 font-sans text-xs transition-[color,font-variation-settings] duration-150',
        emphasized ? 'text-foreground' : 'text-muted-foreground',
      )}
      style={{
        fontVariationSettings: isActive ? fontWeights.semibold : fontWeights.normal,
      }}
    >
      {item.glyph ? (
        <span
          aria-hidden
          className={cn(
            'inline-flex size-3.5 shrink-0 items-center justify-center font-mono text-[0.75rem] leading-none transition-colors duration-150',
            emphasized ? 'text-foreground' : 'text-muted-foreground/40',
          )}
        >
          {item.glyph}
        </span>
      ) : Icon ? (
        <Icon
          className="size-3.5 shrink-0 text-muted-foreground/40 transition-[stroke-width] duration-150"
          strokeWidth={emphasized ? 2 : 1.5}
          aria-hidden="true"
        />
      ) : null}
      <span className="flex-1">{item.label}</span>
    </Link>
  );
}

function CompactRail({
  projectId,
  handleNewSession,
  isCreating,
  pathname,
}: {
  projectId: string;
  handleNewSession: () => void;
  isCreating: boolean;
  pathname: string | null;
}) {
  return (
    <div className="hidden flex-col items-center gap-0.5 px-1 pt-1 group-data-[collapsible=icon]:flex">
      <RailIconButton
        icon={isCreating ? <Loader2 className="size-4 animate-spin" /> : <SquarePen className="size-4" />}
        label="New session"
        onClick={handleNewSession}
        disabled={isCreating}
      />
      <div className="my-1 h-px w-full bg-sidebar-border/60" />
      {CUSTOMIZE_ITEMS.map((item) => {
        const href = `/projects/${projectId}/${item.slug}`;
        const active = isRouteActive(pathname, href);
        const Icon = item.icon;
        return (
          <RailIconButton
            key={item.slug}
            icon={
              item.glyph ? (
                <span className="font-mono text-[0.85rem] leading-none">{item.glyph}</span>
              ) : Icon ? (
                <Icon className="size-4" />
              ) : null
            }
            label={item.label}
            href={href}
            isActive={active}
          />
        );
      })}
      <div className="my-1 h-px w-full bg-sidebar-border/60" />
      <RailIconButton
        icon={<SettingsIcon className="size-4" />}
        label="Settings"
        href={`/projects/${projectId}/settings`}
        isActive={isRouteActive(pathname, `/projects/${projectId}/settings`)}
      />
    </div>
  );
}

function RailIconButton({
  icon,
  label,
  onClick,
  href,
  isActive,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  href?: string;
  isActive?: boolean;
  disabled?: boolean;
}) {
  const className = cn(
    'flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150',
    isActive
      ? 'bg-sidebar-accent text-foreground'
      : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
    disabled && 'cursor-not-allowed opacity-50',
  );
  const inner = href ? (
    <Link href={href} className={className} aria-label={label}>
      {icon}
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={className}
      aria-label={label}
    >
      {icon}
    </button>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{inner}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={12} className="text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
