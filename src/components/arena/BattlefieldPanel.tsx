'use client';

import React, { useState } from 'react';
import {
  Swords,
  Hand,
  LogOut,
  Gavel,
  Sparkles,
  Trophy,
  X,
  ArrowUpRight,
  Mic,
} from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { FRANCHISES } from '@/data/franchises';
import { FranchiseCode, HandRaiseEntry } from '@/types/auction';
import { formatIndianCurrency } from '@/lib/utils';
import { getNextBidAmount } from '@/server/rules';
import { FranchiseLogo } from '@/components/common/FranchiseLogo';
import { AudioEqualizer } from '@/components/common/AudioEqualizer';

interface BattlefieldPanelProps {
  speakingFranchises: Set<FranchiseCode>;
  onOpenAwardModal?: () => void;
}

export const BattlefieldPanel: React.FC<BattlefieldPanelProps> = ({
  speakingFranchises,
  onOpenAwardModal,
}) => {
  const {
    room,
    userId,
    franchiseCode,
    launchBattlefield,
    battlefieldDropOut,
    battlefieldBid,
    closeBattlefield,
    hammerSold,
  } = useAuctionStore();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  if (!room) return null;

  // Strict reactive role check
  const isAuctioneer = !!userId && room.auctioneerId === userId;
  const activePlayer = room.activePlayer;
  const queue: HandRaiseEntry[] = [...(room.handRaiseQueue || [])].sort(
    (a, b) => a.sequenceOrder - b.sequenceOrder
  );
  const battlefield = room.battlefield || {
    isActive: false,
    contenders: [],
    eliminatedTeams: [],
  };

  const hasBids = !!room.highestBidderTeam && room.currentBid > 0;
  const nextBidLakhs = activePlayer
    ? getNextBidAmount(room.currentBid || 0, hasBids, activePlayer.basePrice)
    : 0;

  const showError = (msg?: string) => {
    if (!msg) return;
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 3500);
  };

  const handleLaunchBattlefield = async () => {
    setBusyAction('launch');
    setErrorBanner(null);
    try {
      const res = await launchBattlefield();
      if (!res.success) showError(res.error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDropOut = async (teamCode: FranchiseCode) => {
    setBusyAction(`drop_${teamCode}`);
    setErrorBanner(null);
    try {
      const res = await battlefieldDropOut(teamCode);
      if (!res.success) showError(res.error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogBid = async (teamCode: FranchiseCode, incrementLakhs?: number) => {
    setBusyAction(`bid_${teamCode}_${incrementLakhs || 'next'}`);
    setErrorBanner(null);
    try {
      const res = await battlefieldBid(teamCode, incrementLakhs);
      if (!res.success) showError(res.error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCloseBattlefield = async () => {
    setBusyAction('close');
    setErrorBanner(null);
    try {
      const res = await closeBattlefield();
      if (!res.success) showError(res.error);
    } finally {
      setBusyAction(null);
    }
  };

  const isSingleSurvivor =
    battlefield.isActive && battlefield.contenders.length === 1 && queue.length === 0;

  return (
    <div className="h-full bg-[#080F32]/90 border border-amber-500/30 rounded-2xl p-3 flex flex-col gap-2.5 shadow-2xl backdrop-blur-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {battlefield.isActive ? (
            <Swords className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
          ) : (
            <Hand className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <h3 className="font-display font-black text-xs sm:text-sm tracking-wider uppercase text-white truncate">
            {battlefield.isActive ? 'Voice Battlefield (1v1)' : 'Voice Hand-Raise Queue'}
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {battlefield.isActive && isAuctioneer && (
            <button
              type="button"
              onClick={handleCloseBattlefield}
              disabled={busyAction === 'close'}
              className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 text-[10px] font-display font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
              title="Return contenders to waiting queue"
            >
              <X className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
          <span className="bg-[#050922] border border-amber-500/30 text-amber-300 font-mono text-[10px] font-bold px-2 py-0.5 rounded">
            #{queue.length} Waiting
          </span>
        </div>
      </div>

      {errorBanner && (
        <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/60 text-rose-200 text-[11px] font-semibold shrink-0">
          {errorBanner}
        </div>
      )}

      {/* BODY: Active Battlefield + Waiting Queue */}
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto pr-0.5">
        {/* 1. ACTIVE BATTLEFIELD CONTENDERS */}
        {battlefield.isActive && battlefield.contenders.length > 0 && (
          <div className="bg-gradient-to-b from-[#121F5E]/85 to-[#060B28]/95 border-2 border-amber-400/60 rounded-xl p-2.5 flex flex-col gap-2 shadow-lg shrink-0 relative">
            <div className="flex items-center justify-between text-[10px] font-display font-black uppercase tracking-widest text-amber-400">
              <span className="flex items-center gap-1">
                <Mic className="w-3 h-3 text-emerald-400 animate-pulse" />
                LIVE VOICE CONTENDERS
              </span>
              {isSingleSurvivor && (
                <span className="bg-emerald-500 text-slate-950 px-1.5 py-0.2 rounded text-[9px]">
                  LAST STANDING
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {battlefield.contenders.map((contender, idx) => {
                const franchise = FRANCHISES[contender.teamCode];
                const teamState = room.teams[contender.teamCode];
                const isSpeaking = speakingFranchises.has(contender.teamCode);
                const isHighest = room.highestBidderTeam === contender.teamCode;
                const canDropOut = isAuctioneer || franchiseCode === contender.teamCode;
                const canAffordNext = (teamState?.remainingPurse || 0) >= nextBidLakhs;

                return (
                  <React.Fragment key={contender.teamCode}>
                    {idx === 1 && (
                      <div className="flex items-center justify-center gap-2 -my-1">
                        <div className="h-px flex-1 bg-amber-500/30" />
                        <span className="ipl-slant bg-amber-400 text-slate-950 font-display font-black text-[10px] px-2.5 py-0.2 shadow">
                          VS
                        </span>
                        <div className="h-px flex-1 bg-amber-500/30" />
                      </div>
                    )}

                    <div
                      className={`rounded-xl border p-2.5 transition-all relative overflow-hidden ${
                        isSpeaking
                          ? 'bg-emerald-950/50 border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.7)]'
                          : isHighest
                          ? 'bg-[#101C52] border-amber-400 ring-1 ring-amber-400/60'
                          : 'bg-[#050922]/90 border-white/15'
                      }`}
                    >
                      {/* Top Strip: Franchise Logo, Name, Purse, Drop Out */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FranchiseLogo code={contender.teamCode} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display font-black text-sm text-white uppercase tracking-wide">
                                {franchise.shortName}
                              </span>
                              <span className="text-[9px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1 rounded">
                                Seq #{contender.sequenceOrder}
                              </span>
                              {isHighest && (
                                <span className="bg-amber-400 text-slate-950 font-display font-black text-[9px] px-1.5 rounded uppercase flex items-center gap-0.5">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  HIGHEST
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-300">
                              <span className="truncate">{contender.userName}</span>
                              <span>•</span>
                              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                                {teamState ? formatIndianCurrency(teamState.remainingPurse) : '₹0'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isSpeaking && (
                            <span
                              className="bg-emerald-500/20 border border-emerald-400/70 px-1.5 py-0.5 rounded flex items-center gap-1"
                              title="Team speaking on voice"
                            >
                              <AudioEqualizer />
                            </span>
                          )}

                          {canDropOut && (
                            <button
                              type="button"
                              onClick={() => handleDropOut(contender.teamCode)}
                              disabled={busyAction === `drop_${contender.teamCode}`}
                              className="px-2 py-1 rounded-lg bg-rose-950/90 hover:bg-rose-800 text-rose-200 border border-rose-600/70 font-display font-black text-[10px] uppercase tracking-wider flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                              title="Bow out of this player's bidding battle (auto-promotes next team from queue)"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Out</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Auctioneer Verbal Bid Callout Controls (Strictly Auctioneer Only) */}
                      {isAuctioneer && activePlayer && (
                        <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLogBid(contender.teamCode)}
                            disabled={isHighest || !canAffordNext || !!busyAction}
                            className="ipl-slant flex-1 min-w-[95px] ipl-gold-gradient hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black text-[11px] py-1 px-2.5 uppercase tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
                            title={
                              isHighest
                                ? `${contender.teamCode} already holds highest bid`
                                : `Log ${contender.teamCode} voice bid at ${formatIndianCurrency(nextBidLakhs)}`
                            }
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>
                              {isHighest
                                ? 'Leading'
                                : `Bid ${formatIndianCurrency(nextBidLakhs)}`}
                            </span>
                          </button>

                          {[25, 50, 100].map((inc) => (
                            <button
                              key={inc}
                              type="button"
                              onClick={() => handleLogBid(contender.teamCode, inc)}
                              disabled={!!busyAction}
                              className="px-2 py-1 rounded bg-[#070D26] hover:bg-[#112060] text-amber-300 border border-amber-500/30 font-display font-bold text-[10px] cursor-pointer disabled:opacity-40"
                              title={`Log verbal +${inc >= 100 ? '1 Cr' : `${inc}L`} bid for ${contender.teamCode}`}
                            >
                              +{inc >= 100 ? '1Cr' : `${inc}L`}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Single Survivor Action for Auctioneer */}
            {isSingleSurvivor && isAuctioneer && activePlayer && (
              <button
                type="button"
                onClick={() => {
                  const survivor = battlefield.contenders[0];
                  if (room.highestBidderTeam === survivor.teamCode && room.currentBid > 0) {
                    hammerSold({
                      winningTeam: survivor.teamCode,
                      finalPrice: room.currentBid,
                    });
                  } else if (onOpenAwardModal) {
                    onOpenAwardModal();
                  }
                }}
                className="w-full ipl-slant bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110 text-white font-display font-black text-xs py-2 px-3 uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg cursor-pointer mt-1"
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>
                  Hammer SOLD to {battlefield.contenders[0].teamCode}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Auctioneer Trigger Button to Launch Battlefield / Fill Open Slot */}
        {isAuctioneer &&
          activePlayer &&
          queue.length > 0 &&
          (!battlefield.isActive || battlefield.contenders.length < 2) && (
            <button
              type="button"
              onClick={handleLaunchBattlefield}
              disabled={busyAction === 'launch'}
              className="w-full ipl-slant ipl-gold-gradient hover:brightness-110 disabled:opacity-50 text-slate-950 font-display font-black text-xs py-2.5 px-3 uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20 cursor-pointer shrink-0 transition transform hover:scale-[1.01]"
            >
              <Swords className="w-4 h-4" />
              <span>
                {battlefield.isActive
                  ? `Bring Next Contender (#1 ${queue[0]?.teamCode})`
                  : queue.length >= 2
                  ? `Launch Battlefield (${queue[0]?.teamCode} vs ${queue[1]?.teamCode})`
                  : `Send ${queue[0]?.teamCode} to Battlefield`}
              </span>
            </button>
          )}

        {/* 2. INCREMENTAL HAND-RAISE QUEUE LIST */}
        <div className="flex-1 min-h-0 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-display font-bold uppercase tracking-widest text-slate-400 px-0.5 shrink-0">
            <span>
              {battlefield.isActive ? 'UP NEXT IN QUEUE (AUTO-PROMOTES)' : 'ORDERED HAND-RAISE QUEUE'}
            </span>
            {room.handRaiseCounter > 0 && (
              <span className="font-mono text-amber-400/80">Seq #{room.handRaiseCounter}</span>
            )}
          </div>

          {queue.length === 0 ? (
            <div className="flex-1 min-h-[110px] rounded-xl bg-[#050922]/70 border border-dashed border-white/10 p-4 flex flex-col items-center justify-center text-center gap-1.5">
              <Hand className="w-5 h-5 text-slate-500" />
              <p className="text-xs font-display font-bold uppercase tracking-wider text-slate-400">
                {battlefield.isActive ? 'Waiting queue empty' : 'No hands raised yet'}
              </p>
              <p className="text-[11px] text-slate-500 font-sans leading-snug max-w-[220px]">
                {activePlayer
                  ? 'Franchises click "Raise Hand" below to queue #1, #2, #3... for voice bidding.'
                  : 'Waiting for Auctioneer to nominate a player onto the block.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto pr-0.5">
              {queue.map((entry, idx) => {
                const franchise = FRANCHISES[entry.teamCode];
                const teamState = room.teams[entry.teamCode];
                const isSpeaking = speakingFranchises.has(entry.teamCode);
                const queueRank = idx + 1;
                const isTopTwo = !battlefield.isActive && queueRank <= 2;

                return (
                  <div
                    key={`${entry.teamCode}-${entry.sequenceOrder}`}
                    className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 transition-all ${
                      isSpeaking
                        ? 'bg-emerald-950/40 border-emerald-400 ring-1 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)]'
                        : isTopTwo
                        ? 'bg-[#0E1A4D] border-amber-400/50'
                        : 'bg-[#050922]/85 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {/* Re-indexed Visual Rank (#1, #2, #3...) */}
                      <div
                        className={`w-6 h-6 rounded-lg font-display font-black text-xs flex items-center justify-center shrink-0 ${
                          isTopTwo
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'bg-slate-800 text-amber-300 border border-white/10'
                        }`}
                        title={`Queue Position #${queueRank} (Atomic Sequence #${entry.sequenceOrder})`}
                      >
                        #{queueRank}
                      </div>

                      <FranchiseLogo code={entry.teamCode} size="xs" />

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-black text-xs text-white uppercase tracking-wide">
                            {franchise.shortName}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400">
                            (Seq #{entry.sequenceOrder})
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 truncate block">
                          {entry.userName}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSpeaking && <AudioEqualizer />}
                      <span className="font-mono font-bold text-[11px] text-emerald-400 tabular-nums">
                        {teamState ? formatIndianCurrency(teamState.remainingPurse) : '₹0'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
