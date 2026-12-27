'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Disc3,
  Home,
  Lock,
  Menu,
  Radio,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { UserProfile } from '@/types';

interface DrawerNavLinksProps {
  user: UserProfile | null;
  onNavigate: () => void;
}

function DrawerNavLinks({ user, onNavigate }: DrawerNavLinksProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const estado = searchParams.get('estado');

  const isInicio = pathname === '/';
  const isProximamente = pathname === '/lanzamientos' && estado === 'announced';
  const isLanzamientos = pathname === '/lanzamientos' && estado !== 'announced';
  const isPerfil = pathname.startsWith('/u/');
  const isEstudio = pathname === '/admin';

  const linkBase =
    'group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors border';
  const linkActive =
    'bg-cyan-400/12 border-cyan-400/35 text-white shadow-[0_0_20px_rgba(0,240,255,0.08)]';
  const linkIdle =
    'bg-transparent border-transparent text-[#a8a8b4] hover:text-white hover:bg-white/[0.05] hover:border-white/[0.08]';

  return (
    <div className="flex-1 px-4 py-5 space-y-6">
      {/* Bloque Explorar */}
      <div className="space-y-2">
        <p className="px-3 text-[10px] font-mono uppercase tracking-[0.2em] text-[#6e6e7a]">
          Explorar
        </p>
        <ul className="space-y-1">
          <li>
            <Link
              href="/"
              onClick={onNavigate}
              aria-current={isInicio ? 'page' : undefined}
              className={`${linkBase} ${isInicio ? linkActive : linkIdle}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Home
                  className={`w-4 h-4 flex-shrink-0 ${
                    isInicio ? 'text-cyan-400' : 'text-[#7c7c88] group-hover:text-cyan-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Inicio</span>
              </span>
            </Link>
          </li>

          <li>
            <Link
              href="/lanzamientos"
              onClick={onNavigate}
              aria-current={isLanzamientos ? 'page' : undefined}
              className={`${linkBase} ${isLanzamientos ? linkActive : linkIdle}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Disc3
                  className={`w-4 h-4 flex-shrink-0 ${
                    isLanzamientos ? 'text-cyan-400' : 'text-[#7c7c88] group-hover:text-cyan-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Lanzamientos</span>
              </span>
            </Link>
          </li>

          <li>
            <Link
              href="/lanzamientos?estado=announced"
              onClick={onNavigate}
              aria-current={isProximamente ? 'page' : undefined}
              className={`${linkBase} ${isProximamente ? linkActive : linkIdle}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Radio
                  className={`w-4 h-4 flex-shrink-0 ${
                    isProximamente ? 'text-cyan-400' : 'text-[#7c7c88] group-hover:text-cyan-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Próximamente</span>
              </span>
              <span
                className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse flex-shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        </ul>
      </div>

      {/* Bloque Curaduría */}
      <div className="space-y-2 pt-4 border-t border-white/[0.08]">
        <p className="px-3 text-[10px] font-mono uppercase tracking-[0.2em] text-[#6e6e7a]">
          Curaduría
        </p>
        <ul className="space-y-1">
          <li>
            {user ? (
              <Link
                href={`/u/${encodeURIComponent(user.username)}`}
                onClick={onNavigate}
                aria-current={isPerfil ? 'page' : undefined}
                className={`${linkBase} ${isPerfil ? linkActive : linkIdle}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {user.avatarUrl ? (
                    <span className="relative w-4 h-4 rounded-full overflow-hidden border border-white/20 flex-shrink-0">
                      <Image
                        src={user.avatarUrl}
                        alt=""
                        fill
                        unoptimized={user.avatarUrl.startsWith('data:')}
                        className="object-cover"
                      />
                    </span>
                  ) : (
                    <User
                      className={`w-4 h-4 flex-shrink-0 ${
                        isPerfil ? 'text-cyan-400' : 'text-[#7c7c88] group-hover:text-cyan-300'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">Perfil del curador</span>
                </span>
                <span className="text-[10px] font-mono text-[#6e6e7a] truncate max-w-[84px]">
                  @{user.username}
                </span>
              </Link>
            ) : (
              <Link
                href="/admin?aviso=perfil"
                onClick={onNavigate}
                className={`${linkBase} ${linkIdle}`}
                title="Inicia sesión para ver tu perfil de curador"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <User
                    className="w-4 h-4 flex-shrink-0 text-[#7c7c88] group-hover:text-cyan-300"
                    aria-hidden="true"
                  />
                  <span className="truncate">Perfil del curador</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#6e6e7a] flex-shrink-0">
                  <Lock className="w-3 h-3 text-cyan-400/70" aria-hidden="true" />
                  <span>Sesión</span>
                </span>
              </Link>
            )}
          </li>

          <li>
            <Link
              href="/admin"
              onClick={onNavigate}
              aria-current={isEstudio ? 'page' : undefined}
              className={`${linkBase} ${isEstudio ? linkActive : linkIdle}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {user ? (
                  <Sparkles
                    className={`w-4 h-4 flex-shrink-0 ${
                      isEstudio ? 'text-cyan-400' : 'text-cyan-400/80'
                    }`}
                    aria-hidden="true"
                  />
                ) : (
                  <Lock
                    className={`w-4 h-4 flex-shrink-0 ${
                      isEstudio ? 'text-cyan-400' : 'text-[#7c7c88] group-hover:text-cyan-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">Estudio</span>
              </span>
              {user && (
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300/90 flex-shrink-0">
                  Activo
                </span>
              )}
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const openBtnRef = useRef<HTMLButtonElement>(null);

  const checkUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth', { cache: 'no-store' });
      const data = await res.json();
      if (data.authenticated && data.user) {
        setUser(data.user);
        return;
      }
      localStorage.removeItem('canon_user_session');
    } catch {}

    setUser(null);
  }, []);

  useEffect(() => {
    checkUser();

    const handleStorage = () => checkUser();
    window.addEventListener('storage', handleStorage);
    window.addEventListener('canon_auth_change', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('canon_auth_change', handleStorage);
    };
  }, [pathname, checkUser]);

  const openDrawer = useCallback(async () => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    if (typeof CSS !== 'undefined' && !CSS.supports('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' as ScrollBehavior });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
    }

    scroller.scrollTo({ left: 0, behavior: 'auto' });
  }, []);

  const closeDrawer = useCallback(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !dialog.open || !scroller) return;

    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !dialog.open) return;

        if (entry.intersectionRatio < visibleThreshold) {
          dialog.close();
          setIsOpen(false);
        } else if (entry.intersectionRatio >= 0.99) {
          setIsOpen(true);
        }
      },
      { root: dialog, threshold: [visibleThreshold, 0.99] }
    );
    observer.observe(sheet);

    const supportsScrollTimeline =
      typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');

    const handleScroll = () => {
      if (supportsScrollTimeline) return;
      const width = sheet.offsetWidth || 1;
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
      dialog.style.setProperty('--drawer-backdrop', String(ratio));
    };

    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', handleScroll, { passive: true });
    }

    const handleDialogClick = (event: MouseEvent) => {
      if (!sheet.contains(event.target as Node)) {
        closeDrawer();
      }
    };

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    };

    const handleNativeClose = () => {
      setIsOpen(false);
      openBtnRef.current?.focus();
    };

    // Bloquea el scroll vertical del contenido de atrás sin alterar overflow de html/body
    const handleWheel = (event: WheelEvent) => {
      if (!dialog.open || event.deltaY === 0) return;

      const target = event.target as Node | null;
      if (!target || !sheet.contains(target)) {
        event.preventDefault();
        return;
      }

      const canScrollDown = sheet.scrollTop + sheet.clientHeight < sheet.scrollHeight - 1;
      const canScrollUp = sheet.scrollTop > 0;

      if ((event.deltaY > 0 && !canScrollDown) || (event.deltaY < 0 && !canScrollUp)) {
        event.preventDefault();
      }
    };

    dialog.addEventListener('click', handleDialogClick);
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleNativeClose);
    dialog.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      observer.disconnect();
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', handleScroll);
      }
      dialog.removeEventListener('click', handleDialogClick);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleNativeClose);
      dialog.removeEventListener('wheel', handleWheel);
    };
  }, [closeDrawer]);

  return (
    <>
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#060608]/85 border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center gap-3.5">
          <button
            ref={openBtnRef}
            type="button"
            onClick={openDrawer}
            aria-label="Abrir menú de navegación"
            aria-expanded={isOpen}
            aria-controls="molva-nav-drawer"
            className="w-10 h-10 rounded-lg bg-[#0e0e13] border border-white/[0.08] text-zinc-200 hover:text-cyan-300 hover:border-cyan-400/40 transition-colors flex items-center justify-center flex-shrink-0"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Logo estático sin efectos hover interactivos */}
          <Link
            href="/"
            className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0"
            aria-label="Ir al inicio de Molva"
          >
            <Image
              src="/icon.svg"
              alt=""
              width={30}
              height={30}
              className="rounded-[8px] ring-1 ring-cyan-400/30 shadow-[0_0_16px_rgba(0,240,255,0.12)]"
              priority
            />

            <div className="flex items-center gap-1.5">
              <span className="text-base sm:text-lg font-bold tracking-[0.22em] text-white font-sans uppercase leading-none">
                MOLVA
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,240,255,0.8)]" />
            </div>
          </Link>
        </div>
      </header>

      <dialog
        ref={dialogRef}
        id="molva-nav-drawer"
        aria-label="Menú lateral de navegación"
        className="molva-drawer"
      >
        <div ref={scrollerRef} className="molva-drawer-scroller">
          <nav
            ref={sheetRef}
            aria-label="Navegación principal"
            className="molva-drawer-sheet bg-[#08080c] border-r border-white/[0.08] text-white shadow-[16px_0_48px_rgba(0,0,0,0.85)]"
          >
            {/* Cabecera del Drawer */}
            <div className="h-16 px-5 flex items-center justify-between gap-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Image
                  src="/icon.svg"
                  alt=""
                  width={26}
                  height={26}
                  className="rounded-[7px] ring-1 ring-cyan-400/30"
                />
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-[0.22em] text-white font-sans uppercase leading-none">
                    MOLVA
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,240,255,0.8)]" />
                </div>
              </div>

              <button
                type="button"
                onClick={closeDrawer}
                autoFocus
                aria-label="Cerrar menú de navegación"
                className="w-9 h-9 rounded-lg bg-[#101016] border border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20 transition-colors flex items-center justify-center flex-shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <Suspense fallback={null}>
              <DrawerNavLinks user={user} onNavigate={closeDrawer} />
            </Suspense>
          </nav>
        </div>
      </dialog>
    </>
  );
}
