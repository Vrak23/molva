import type { Metadata } from 'next';
import { Roboto_Condensed } from 'next/font/google';
import { ArrowUpRight } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { PlayerProvider } from '@/components/PlayerContext';
import { FloatingPlayerDock } from '@/components/FloatingPlayerDock';
import { PageShell } from '@/components/PageShell';
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration';
import './globals.css';

const robotoCondensed = Roboto_Condensed({
  subsets: ['latin'],
  variable: '--font-roboto-condensed',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Molva',
  description: 'Visualizador y repositorio discográfico de playlists curadas en Tune Tracker.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Molva',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`dark scroll-smooth ${robotoCondensed.variable}`}>
      <body className={`${robotoCondensed.className} bg-[#060608] text-white flex flex-col min-h-screen selection:bg-white selection:text-black antialiased font-sans overflow-x-clip`}>
        <ServiceWorkerRegistration />
        <PlayerProvider>
          {/* Barra de Navegación Tidal */}
          <Navbar />

          {/* Contenedor principal desplazado a la derecha del sidebar en escritorio */}
          <PageShell>
            {/* Contenido Principal con espaciado fluido y responsive */}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10 relative">
              {children}
            </main>

            {/* Pie de Página Estilo Tidal */}
            <footer className="w-full border-t border-white/[0.07] bg-[#060608]/90 py-7 sm:py-8 mt-14 sm:mt-20 text-xs font-mono text-[#8c8c96]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-center sm:text-left">
                  <span className="inline-block w-2 h-2 rounded-[2px] bg-white rotate-45 shadow-[0_0_8px_rgba(255,255,255,0.4)] flex-shrink-0" />
                  <span className="tracking-[0.2em] uppercase text-zinc-200 font-semibold text-[11px]">Molva</span>
                  <span className="text-zinc-700 hidden xs:inline">•</span>
                  <span className="text-zinc-400">Repositorio de Curadurías Tune Tracker</span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-zinc-400">
                  <a
                    href="https://spotify.com"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white inline-flex items-center gap-1 transition-colors"
                  >
                    Spotify <ArrowUpRight className="w-3 h-3 text-zinc-500" />
                  </a>
                  <span className="text-zinc-700">•</span>
                  <a
                    href="https://youtube.com"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white inline-flex items-center gap-1 transition-colors"
                  >
                    YouTube <ArrowUpRight className="w-3 h-3 text-zinc-500" />
                  </a>
                </div>
              </div>
            </footer>
          </PageShell>

          {/* Reproductor flotante global para pistas individuales */}
          <FloatingPlayerDock />
        </PlayerProvider>
      </body>
    </html>
  );
}
