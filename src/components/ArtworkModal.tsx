'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
import { X, ExternalLink } from 'lucide-react';

interface ArtworkModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  title: string;
}

export function ArtworkModal({ isOpen, onClose, imageUrl, title }: ArtworkModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Artwork de ${title}`}
    >
      <div
        className="relative max-w-xl w-full bg-[#121215] border border-white/[0.12] rounded-xl overflow-hidden shadow-2xl p-3.5 sm:p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-white/[0.08] text-xs font-mono text-zinc-400">
          <span className="truncate uppercase tracking-wider">{title} — Artwork Oficial</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors flex-shrink-0"
            aria-label="Cerrar artwork"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-square w-full max-h-[70vh] rounded-lg overflow-hidden bg-black">
          <Image
            src={imageUrl}
            alt={title}
            fill
            unoptimized={imageUrl.startsWith('data:')}
            sizes="(max-width: 640px) 100vw, 576px"
            className="object-contain"
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-xs font-mono text-zinc-500">
          <span>Resolución completa</span>
          <a
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-zinc-300 hover:text-white transition-colors"
          >
            <span>Abrir original</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
