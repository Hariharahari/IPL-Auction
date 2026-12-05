'use client';

import React, { useState } from 'react';
import { Layers, Star, Play, X, Sparkles, Lock, SlidersHorizontal } from 'lucide-react';
import { AuctionPoolMode, Player } from '@/types/auction';
import { getOrderedSetsForPool } from '@/lib/setUtils';

export interface PoolLaunchModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  allPlayers: Player[];
  initialMode?: AuctionPoolMode;
  title?: string;
  confirmLabel?: string;
  onConfirm: (poolMode: AuctionPoolMode) => Promise<void> | void;
  onOpenPoolDrawer?: () => void;
}

export const PoolLaunchModeModal: React.FC<PoolLaunchModeModalProps> = ({
  isOpen,
  onClose,
  allPlayers,
  initialMode = 'FULL',
  title = 'Select Auction Pool Mode',
  confirmLabel = 'Launch Auction',
  onConfirm,
  onOpenPoolDrawer,
}) => {
  const shortlistedPlayers = allPlayers.filter((p) => !!p.isShortlisted);
  const fullSets = getOrderedSetsForPool(allPlayers);
  const shortlistedSets =
    shortlistedPlayers.length > 0 ? getOrderedSetsForPool(shortlistedPlayers) : [];

  const canUseShortlisted = shortlistedPlayers.length > 0;
  const [selectedMode, setSelectedMode] = useState<AuctionPoolMode>(
    initialMode === 'SHORTLISTED' && canUseShortlisted ? 'SHORTLISTED' : 'FULL'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const effectiveMode: AuctionPoolMode =
    selectedMode === 'SHORTLISTED' && canUseShortlisted ? 'SHORTLISTED' : 'FULL';

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onConfirm(effectiveMode);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-xl bg-[#091136] border-2 border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="p-5 bg-[#050922] border-b border-amber-500/30 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-display font-bold uppercase tracking-widest text-amber-400 block">
              TATA IPL 2027 • POOL QUEUE SELECTION
            </span>
            <h2 className="text-lg font-display font-black text-white uppercase tracking-wide flex items-center gap-2 mt-0.5">
              <Sparkles className="w-5 h-5 text-amber-400" />
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two Mode Cards */}
        <div className="p-5 space-y-3">
          {/* Option 1: Full Uploaded List */}
          <button
            type="button"
            onClick={() => setSelectedMode('FULL')}
            className={`w-full text-left p-4 rounded-xl border-2 transition cursor-pointer flex items-start justify-between gap-3 ${
              effectiveMode === 'FULL'
                ? 'bg-amber-500/10 border-amber-400 shadow-lg shadow-amber-500/15'
                : 'bg-[#050922]/80 border-white/10 hover:border-amber-500/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  effectiveMode === 'FULL'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-amber-400 border-white/10'
                }`}
              >
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display font-black text-sm text-white uppercase tracking-wide">
                    Full Uploaded List
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
                    All {allPlayers.length} Players
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Auctions every uploaded player across all {fullSets.length} sets in strict order (
                  {fullSets[0]?.setCode || 'BA1'} → {fullSets[fullSets.length - 1]?.setCode || 'UAL9'}).
                </p>
              </div>
            </div>
            <div
              className={`w-5 h-5 rounded-full border-2 mt-1 shrink-0 flex items-center justify-center ${
                effectiveMode === 'FULL' ? 'border-amber-400 bg-amber-400' : 'border-slate-600'
              }`}
            >
              {effectiveMode === 'FULL' && <span className="w-2 h-2 rounded-full bg-slate-950" />}
            </div>
          </button>

          {/* Option 2: Shortlisted Players Only */}
          <div
            className={`w-full rounded-xl border-2 transition ${
              !canUseShortlisted
                ? 'bg-[#050922]/40 border-white/5'
                : effectiveMode === 'SHORTLISTED'
                ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/15'
                : 'bg-[#050922]/80 border-white/10 hover:border-amber-500/40'
            }`}
          >
            <button
              type="button"
              disabled={!canUseShortlisted}
              onClick={() => canUseShortlisted && setSelectedMode('SHORTLISTED')}
              className={`w-full text-left p-4 flex items-start justify-between gap-3 ${
                !canUseShortlisted ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    !canUseShortlisted
                      ? 'bg-slate-900 text-slate-600 border-white/5'
                      : effectiveMode === 'SHORTLISTED'
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-amber-400 border-white/10'
                  }`}
                >
                  {canUseShortlisted ? (
                    <Star className="w-5 h-5 fill-current" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-black text-sm text-white uppercase tracking-wide">
                      Shortlisted Players Only
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                        canUseShortlisted
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {shortlistedPlayers.length} Shortlisted Players
                    </span>
                  </div>
                  {canUseShortlisted ? (
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Runs only your {shortlistedPlayers.length} starred players across{' '}
                      {shortlistedSets.length} active set{shortlistedSets.length === 1 ? '' : 's'} (
                      {shortlistedSets.map((s) => s.setCode).slice(0, 4).join(' → ')}
                      {shortlistedSets.length > 4 ? ' …' : ''}), keeping original Set numbers &amp;
                      random draw within each set.
                    </p>
                  ) : (
                    <p className="text-xs text-amber-300/90 mt-1 font-semibold">
                      Star players in Auction Pool first to enable Shortlisted Players Only mode.
                    </p>
                  )}
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-full border-2 mt-1 shrink-0 flex items-center justify-center ${
                  effectiveMode === 'SHORTLISTED'
                    ? 'border-amber-400 bg-amber-400'
                    : 'border-slate-600'
                }`}
              >
                {effectiveMode === 'SHORTLISTED' && (
                  <span className="w-2 h-2 rounded-full bg-slate-950" />
                )}
              </div>
            </button>

            {onOpenPoolDrawer && (
              <div className="px-4 pb-3 pt-1 flex items-center justify-between border-t border-white/5">
                <span className="text-[11px] text-slate-400">
                  {canUseShortlisted
                    ? `${shortlistedPlayers.length} players currently starred`
                    : 'No players starred yet'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPoolDrawer();
                  }}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Edit Shortlist in Auction Pool</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[#050922] border-t border-white/10 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting || allPlayers.length === 0}
            className="ipl-slant ipl-gold-gradient hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black px-5 py-2.5 text-xs sm:text-sm uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isSubmitting ? 'Launching...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
