'use client';

import React, { useState, useEffect } from 'react';
import {
  Flame,
  Gavel,
  Dice5,
  Layers,
  UserPlus,
  Radio,
  Plane,
  Sparkles,
  Trophy,
  Shield,
  Play,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { FRANCHISES } from '@/data/franchises';
import { formatIndianCurrency } from '@/lib/utils';
import { FranchiseLogo } from '@/components/common/FranchiseLogo';
import { getFranchiseTheme, BroadcastCricketSilhouette } from '@/lib/franchiseThemes';
import { getOrderedSetsForPool, normalizeSetCode, formatSetLabel } from '@/lib/setUtils';
import { LaunchPoolModeModal } from './LaunchPoolModeModal';
import { AuctionPoolMode } from '@/types/auction';
import {
  playGavelHammer,
} from '@/lib/auctionSounds';

interface HeroPlayerStageProps {
  onOpenCatalog?: () => void;
  onOpenCustomPlayer?: () => void;
  onConcludeAuction?: () => void;
  onOpenPoolDrawer?: () => void;
  isLaunchModeModalOpen?: boolean;
  setIsLaunchModeModalOpen?: (open: boolean) => void;
}

export const HeroPlayerStage: React.FC<HeroPlayerStageProps> = ({
  onOpenCatalog,
  onOpenCustomPlayer,
  onConcludeAuction,
  onOpenPoolDrawer,
  isLaunchModeModalOpen: externalLaunchOpen,
  setIsLaunchModeModalOpen: setExternalLaunchOpen,
}) => {
  const { room, userId, startAuction, startNextSet, nominateNext } = useAuctionStore();

  // Strict single-authoritative reactive role check
  const isAuctioneer = !!userId && room?.auctioneerId === userId;

  const [isDrawing, setIsDrawing] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [internalLaunchOpen, setInternalLaunchOpen] = useState(false);
  const isLaunchModeModalOpen = externalLaunchOpen ?? internalLaunchOpen;
  const setIsLaunchModeModalOpen = setExternalLaunchOpen ?? setInternalLaunchOpen;

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const activePlayer = room?.activePlayer;
  const highestTeam = room?.highestBidderTeam ? FRANCHISES[room.highestBidderTeam] : null;
  const franchiseTheme = getFranchiseTheme(room?.highestBidderTeam);

  // Check if player was just hammered
  const lastAction = room?.lastActionMessage || '';
  const isJustSold =
    room?.phase === 'SOLD' ||
    (lastAction.includes('SOLD to') && lastAction.includes(activePlayer?.name || '---'));
  const isJustUnsold =
    room?.phase === 'UNSOLD' ||
    (lastAction.includes('UNSOLD') && lastAction.includes(activePlayer?.name || '---'));

  // Audio: play pure wooden gavel hammer strike on sold or unsold hammer down
  const hasHammeredRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!activePlayer) return;
    const hammerKey = `${activePlayer.id}-${isJustSold ? 'SOLD' : isJustUnsold ? 'UNSOLD' : 'NONE'}`;
    if ((isJustSold || isJustUnsold) && hasHammeredRef.current !== hammerKey) {
      hasHammeredRef.current = hammerKey;
      playGavelHammer();
    }
  }, [isJustSold, isJustUnsold, activePlayer?.id]);

  // Paddle-Raise Feed: Last 4 bids for active player
  const recentBids = (room?.bidHistory || [])
    .filter((b) => !b.playerId || b.playerId === activePlayer?.id)
    .slice(0, 4);

  const activePoolPlayers =
    room?.poolMode === 'SHORTLISTED'
      ? (room?.allPlayers || []).filter((p) => !!p.isShortlisted)
      : room?.allPlayers || [];

  const orderedSets =
    room?.orderedSets && room.orderedSets.length > 0
      ? room.orderedSets
      : getOrderedSetsForPool(activePoolPlayers);
  const currentSetIndex = Math.max(
    0,
    Math.min(room?.currentSetIndex ?? 0, Math.max(0, orderedSets.length - 1))
  );
  const activeSet = orderedSets[currentSetIndex] || null;
  const nextSet = currentSetIndex + 1 < orderedSets.length ? orderedSets[currentSetIndex + 1] : null;
  const playersInActiveSet = activeSet
    ? activePoolPlayers.filter(
        (p) => normalizeSetCode(p.setCode || p.set) === activeSet.setCode
      )
    : [];
  const remainingInActiveSet = playersInActiveSet.filter(
    (p) => p.status !== 'SOLD' && p.status !== 'UNSOLD'
  ).length;
  const soldInActiveSet = playersInActiveSet.filter((p) => p.status === 'SOLD').length;
  const unsoldInActiveSet = playersInActiveSet.filter((p) => p.status === 'UNSOLD').length;
  const auctionPhase =
    room?.phase === 'COMPLETED'
      ? 'AUCTION_COMPLETE'
      : room?.auctionPhase || (room?.activePlayer ? 'IN_SET' : 'PRE_START');

  const handleStartAuction = async (chosenMode?: AuctionPoolMode) => {
    setIsDrawing(true);
    setStageError(null);
    try {
      const res = await startAuction({ poolMode: chosenMode || room?.poolMode || 'FULL' });
      if (!res.success && res.error) {
        setStageError(res.error);
      } else {
        setIsLaunchModeModalOpen(false);
      }
    } catch (err: unknown) {
      setStageError(err instanceof Error ? err.message : 'Failed to start auction');
    } finally {
      setIsDrawing(false);
    }
  };

  const handleStartNextSet = async () => {
    setIsDrawing(true);
    setStageError(null);
    try {
      const res = await startNextSet();
      if (!res.success && res.error) {
        setStageError(res.error);
      }
    } catch (err: unknown) {
      setStageError(err instanceof Error ? err.message : 'Failed to start next set');
    } finally {
      setIsDrawing(false);
    }
  };

  const handleDrawNext = async () => {
    setIsDrawing(true);
    setStageError(null);
    try {
      const res = await nominateNext({
        mode: 'RANDOM',
      });
      if (!res.success && res.error) {
        setStageError(res.error);
      }
    } catch (err: unknown) {
      setStageError(err instanceof Error ? err.message : 'Failed to nominate next player');
    } finally {
      setIsDrawing(false);
    }
  };

  // Derive role label format
  const getRoleBadge = (roleStr?: string) => {
    switch (roleStr?.toUpperCase()) {
      case 'BAT':
        return 'BATTER';
      case 'WK':
        return 'WICKETKEEPER';
      case 'AR':
        return 'ALL-ROUNDER';
      case 'BOWL':
        return 'BOWLER';
      default:
        return roleStr || 'PLAYER';
    }
  };

  return (
    <div className="h-full w-full relative flex items-center justify-center">
      {activePlayer ? (
        /* HERO ACTIVE PLAYER TV LOWER-THIRD CARD (LEFT COLUMN) */
        <div className="relative w-full h-full bg-[#0A1138]/90 border border-amber-500/30 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col justify-between overflow-hidden backdrop-blur-xl gap-2">
          {/* Dynamic Radial Ambient Spotlight */}
          <div
            className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-72 rounded-full blur-3xl pointer-events-none opacity-30 transition-all duration-700"
            style={{
              backgroundColor: highestTeam ? franchiseTheme.primaryColor : '#F59E0B',
            }}
          />

          {/* Diagonal Watermark Stripes */}
          <div
            className="absolute inset-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(255,255,255,0.06) 12px, rgba(255,255,255,0.06) 24px)',
            }}
          />

          {/* OVERLAY: TV BROADCAST STAMP SLAM (SOLD / UNSOLD) */}
          {isJustSold && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-none">
              <div className="animate-stamp-slam border-8 border-emerald-400 bg-emerald-950/95 text-emerald-400 font-display font-black text-4xl sm:text-6xl px-10 py-4 rounded-3xl tracking-widest uppercase shadow-2xl drop-shadow-[0_15px_30px_rgba(16,185,129,0.6)] text-center">
                <span>SOLD • {highestTeam?.name || 'FRANCHISE'}</span>
                <span className="block text-2xl sm:text-3xl font-mono text-white mt-1 tabular-nums">
                  {formatIndianCurrency(room?.currentBid || activePlayer.basePrice)}
                </span>
              </div>
            </div>
          )}

          {isJustUnsold && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-none">
              <div className="animate-stamp-slam border-8 border-rose-500 bg-rose-950/95 text-rose-400 font-display font-black text-4xl sm:text-6xl px-12 py-4 rounded-3xl tracking-widest uppercase shadow-2xl drop-shadow-[0_15px_30px_rgba(244,63,94,0.6)]">
                UNSOLD
              </div>
            </div>
          )}

          {/* Split Stage: Portrait + Broadcast Stack */}
          <div className="flex flex-col sm:flex-row items-center sm:items-stretch gap-3.5 relative z-10 my-auto min-w-0">
            {/* Left Framed Portrait / Silhouette Stage */}
            <div className="relative shrink-0 flex items-center justify-center">
              <div className="relative w-28 h-36 xl:w-34 xl:h-42 rounded-2xl bg-gradient-to-b from-[#121E5C] via-[#091136] to-[#04081E] border-2 border-amber-500/40 p-2 shadow-2xl flex flex-col items-center justify-center overflow-hidden group">
                {/* Glowing radial spotlight behind player */}
                <div
                  className="absolute inset-0 rounded-full blur-xl opacity-40 transition-colors duration-500"
                  style={{
                    backgroundColor: highestTeam ? franchiseTheme.primaryColor : '#F59E0B',
                  }}
                />

                {activePlayer.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activePlayer.imageUrl}
                    alt={activePlayer.name}
                    className="w-full h-full object-contain relative z-10 drop-shadow-2xl transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <BroadcastCricketSilhouette
                    code={highestTeam?.code || 'CSK'}
                    size="md"
                    className="relative z-10"
                  />
                )}

                {/* Country / Overseas Badge */}
                <div className="absolute top-1.5 left-1.5 z-20">
                  {activePlayer.isOverseas ? (
                    <div className="ipl-slant bg-amber-400 text-slate-950 font-display font-extrabold text-[9px] px-2 py-0.5 tracking-wider flex items-center gap-1 shadow-md">
                      <Plane className="w-2.5 h-2.5" />
                      <span>OVERSEAS</span>
                    </div>
                  ) : (
                    <div className="ipl-slant bg-emerald-500 text-slate-950 font-display font-extrabold text-[9px] px-2 py-0.5 tracking-wider shadow-md">
                      <span>INDIA</span>
                    </div>
                  )}
                </div>

                {/* Set Tag Bottom Ribbon */}
                <div className="absolute bottom-1 right-2 z-20 text-[9px] font-display font-bold uppercase tracking-wider text-amber-300">
                  {activePlayer.set}
                </div>
              </div>
            </div>

            {/* Right Broadcast Data Stack (min-w-0 prevents flex clipping!) */}
            <div className="flex-1 min-w-0 w-full flex flex-col justify-between gap-2.5">
              {/* Row 1: Role, Country & Base Price */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="ipl-slant bg-amber-500 text-slate-950 font-display font-extrabold text-[11px] px-2.5 py-0.5 uppercase tracking-wider shadow shrink-0">
                    {getRoleBadge(activePlayer.role)}
                  </span>
                  <span className="text-xs font-semibold text-slate-300 font-sans truncate">
                    {activePlayer.country}
                  </span>
                  {activePlayer.previousTeam && (
                    <span className="text-[11px] text-slate-400 font-sans whitespace-nowrap">
                      • Prev: <strong className="text-white">{activePlayer.previousTeam}</strong>
                    </span>
                  )}
                </div>

                {/* Base Price Crisp White Angled Slab */}
                <div className="ipl-slant bg-white text-[#070D26] px-3 py-0.5 shadow-lg shrink-0 flex items-center gap-1.5 whitespace-nowrap">
                  <span className="font-display font-bold text-[10px] uppercase tracking-wider text-slate-600">
                    BASE PRICE
                  </span>
                  <span className="font-display font-extrabold text-sm xl:text-base tabular-nums">
                    {formatIndianCurrency(activePlayer.basePrice)}
                  </span>
                </div>
              </div>

              {/* Row 2: Responsive Barlow Condensed Player Name */}
              <div className="min-w-0">
                <h1
                  className="font-display font-extrabold text-white tracking-tight uppercase leading-[1.02] drop-shadow-md break-words"
                  style={{ fontSize: 'clamp(1.65rem, 2.35vw, 2.75rem)' }}
                >
                  {activePlayer.name}
                </h1>
                {activePlayer.statsSummary && (
                  <p className="text-[11px] text-amber-300/80 font-mono mt-1 truncate">
                    {activePlayer.statsSummary}
                  </p>
                )}
              </div>

              {/* Row 3: Dynamic Leading Team TV Banner */}
              <div className="flex items-stretch min-w-0">
                <div
                  className="ipl-slant w-full min-w-0 px-3.5 py-2.5 shadow-xl transition-all duration-300 flex items-center justify-between gap-2.5"
                  style={{
                    background: highestTeam
                      ? franchiseTheme.bannerGradient
                      : 'linear-gradient(90deg, #1E293B 0%, #0F172A 100%)',
                    color: highestTeam ? franchiseTheme.textColor : '#FFFFFF',
                  }}
                >
                  {/* Left: Leader Info */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {highestTeam ? (
                      <FranchiseLogo code={highestTeam.code} size="sm" className="shrink-0" />
                    ) : (
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                        <Flame className="w-4 h-4 text-amber-400 animate-bounce" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-[9px] uppercase font-bold tracking-widest block opacity-85 truncate">
                        {room?.currentBid && room.currentBid > 0
                          ? 'LEADING FRANCHISE BID'
                          : 'OPENING STAGE PRICE'}
                      </span>
                      <strong className="font-display font-extrabold text-sm xl:text-base tracking-tight uppercase block leading-tight truncate">
                        {highestTeam ? highestTeam.name : 'AWAITING OPENING BID'}
                      </strong>
                    </div>
                  </div>

                  {/* Right: Big Price Figure (Never clips outside card) */}
                  <div className="text-right shrink-0 whitespace-nowrap pl-1">
                    <span
                      className="font-display font-black tracking-tight tabular-nums block leading-none drop-shadow-md"
                      style={{ fontSize: 'clamp(1.25rem, 1.9vw, 2rem)' }}
                    >
                      {room?.currentBid && room.currentBid > 0
                        ? formatIndianCurrency(room.currentBid)
                        : formatIndianCurrency(activePlayer.basePrice)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 4: Live Paddle-Raise Bid History Strip (Last 4 Bids) */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 min-w-0">
                <div className="flex items-center gap-1 shrink-0 text-[10px] font-display font-black text-amber-400 uppercase tracking-widest">
                  <Gavel className="w-3 h-3 text-amber-400" />
                  <span>PADDLE FEED:</span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1 min-w-0">
                  {recentBids.length > 0 ? (
                    recentBids.map((bid, idx) => {
                      const teamTheme = getFranchiseTheme(bid.teamCode);
                      const isLatest = idx === 0;

                      return (
                        <div
                          key={bid.id || `${bid.teamCode}-${bid.amount}-${idx}`}
                          className={`ipl-slant flex items-center gap-1.5 px-2 py-0.5 shrink-0 transition-all ${
                            isLatest
                              ? 'border-2 border-amber-400 shadow-lg ring-1 ring-amber-400/50'
                              : 'border border-white/20 opacity-80'
                          }`}
                          style={{
                            background: teamTheme.bannerGradient,
                            color: teamTheme.textColor,
                          }}
                        >
                          <FranchiseLogo code={bid.teamCode} size="xs" />
                          <span className="font-display font-black text-[11px] uppercase tracking-wider">
                            {bid.teamCode}
                          </span>
                          <span className="font-display font-extrabold text-[11px] tabular-nums">
                            {formatIndianCurrency(bid.amount)}
                          </span>
                          {isLatest && (
                            <span className="bg-amber-400 text-slate-950 font-display font-black text-[8px] px-1 py-0.2 rounded uppercase tracking-tight">
                              LATEST
                            </span>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <span className="text-[11px] font-display font-medium text-slate-400 italic truncate">
                      Awaiting opening bid raise ({formatIndianCurrency(activePlayer.basePrice)})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Live Action Ribbon */}
          <div className="bg-[#050922]/90 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-300 relative z-10 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Radio className="w-3.5 h-3.5 text-amber-400 animate-pulse shrink-0" />
              <span className="font-display font-bold text-amber-400 tracking-wide uppercase shrink-0 text-[11px]">
                TATA IPL LIVE:
              </span>
              <span className="text-slate-300 text-xs truncate min-w-0">
                {room?.lastActionMessage || 'Franchises actively bidding • Auctioneer controlling gavel'}
              </span>
            </div>
            <span className="font-display font-bold text-slate-400 uppercase text-[10px] shrink-0 whitespace-nowrap">
              {activePlayer.set} • {getRoleBadge(activePlayer.role)}
            </span>
          </div>
        </div>
      ) : (
        /* IDLE STAGE: TATA IPL 2027 AUCTION CENTERPIECE */
        <div className="w-full h-full bg-gradient-to-b from-[#101A4F]/95 via-[#0A1138]/95 to-[#060A22]/95 border-2 border-amber-500/40 rounded-2xl p-6 shadow-2xl flex flex-col items-center justify-center text-center relative overflow-hidden backdrop-blur-xl">
          {/* Ambient Floodlight Beams */}
          <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-56 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

          {/* Stadium Diagonal Watermark Stripes */}
          <div
            className="absolute inset-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(255,255,255,0.06) 12px, rgba(255,255,255,0.06) 24px)',
            }}
          />

          {/* TATA IPL Podium Crest */}
          <div className="relative mb-3 flex items-center justify-center">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 p-0.5 shadow-2xl shadow-amber-500/30">
              <div className="w-full h-full bg-[#070D26] rounded-2xl flex flex-col items-center justify-center">
                <Gavel className="w-9 h-9 text-amber-400 animate-pulse" />
              </div>
            </div>
            <div className="absolute -bottom-2 bg-amber-400 text-slate-950 font-display font-black text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider shadow">
              OFFICIAL GAVEL
            </div>
          </div>

          <span className="text-xs font-display font-bold uppercase tracking-widest text-amber-400 mb-1">
            TATA IPL 2027 • STRICT SET-BY-SET ARENA
          </span>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-white tracking-tight uppercase drop-shadow">
            {auctionPhase === 'PRE_START'
              ? 'TATA IPL 2027 AUCTION READY'
              : auctionPhase === 'SET_COMPLETE' && activeSet
              ? `SET ${activeSet.setNo} (${activeSet.setCode}) COMPLETE`
              : auctionPhase === 'AUCTION_COMPLETE'
              ? 'AUCTION POOL COMPLETE'
              : activeSet
              ? `SET ${activeSet.setNo} (${activeSet.setCode}) LIVE`
              : 'LIVE AUCTION STAGE'}
          </h2>
          <p className="text-xs text-slate-300 max-w-md mt-1 leading-relaxed font-sans">
            {auctionPhase === 'PRE_START' && activeSet
              ? `Set ${activeSet.setNo} (${activeSet.setCode}) • ${playersInActiveSet.length} players ready. Click Start Auction to begin Set ${activeSet.setNo}.`
              : auctionPhase === 'SET_COMPLETE' && activeSet && nextSet
              ? `${soldInActiveSet} sold, ${unsoldInActiveSet} unsold in ${activeSet.setCode}. Up next: Set ${nextSet.setNo} (${nextSet.setCode} — ${formatSetLabel(nextSet.setCode)}).`
              : auctionPhase === 'AUCTION_COMPLETE'
              ? 'All scheduled sets have concluded. Review final totals or click Conclude & Save Auction to archive results.'
              : activeSet
              ? `${formatSetLabel(activeSet.setCode)} • ${remainingInActiveSet} of ${playersInActiveSet.length} players remaining in this set.`
              : 'Ready for next player nomination onto the auction block.'}
          </p>

          {/* Set / Session Stats Badges */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs font-display">
            {activeSet && (
              <span className="bg-[#050922] border border-amber-500/40 text-amber-300 font-bold px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1.5">
                <span>🎯 SET:</span>
                <strong className="text-white tabular-nums font-black">
                  {currentSetIndex + 1}/{orderedSets.length} ({activeSet.setCode})
                </strong>
              </span>
            )}
            <span className="bg-[#050922] border border-emerald-500/40 text-emerald-300 font-bold px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1.5">
              <span>⭐ SOLD:</span>
              <strong className="text-white tabular-nums font-black">{room?.soldHistory?.length || 0}</strong>
            </span>
            <span className="bg-[#050922] border border-cyan-500/40 text-cyan-300 font-bold px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1.5">
              <span>📦 SET LEFT:</span>
              <strong className="text-white tabular-nums font-black">{remainingInActiveSet}</strong>
            </span>
            <span className="bg-[#050922] border border-rose-500/40 text-rose-300 font-bold px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1.5">
              <span>❌ UNSOLD:</span>
              <strong className="text-white tabular-nums font-black">{room?.unsoldHistory?.length || 0}</strong>
            </span>
          </div>

          {stageError && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-300 text-xs font-medium max-w-md">
              {stageError}
            </div>
          )}

          {/* Auctioneer Three-Stage Controls / Waiting State */}
          <div className="w-full mt-5 max-w-md mx-auto" suppressHydrationWarning>
            {isMounted && isAuctioneer ? (
              <div className="flex flex-col gap-3">
                {auctionPhase === 'PRE_START' ? (
                  <button
                    onClick={() => setIsLaunchModeModalOpen(true)}
                    disabled={isDrawing || !activeSet}
                    className="ipl-slant w-full ipl-gold-gradient hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black py-3.5 px-6 text-base tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-amber-500/25 transition transform hover:scale-[1.01] cursor-pointer uppercase"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>
                      {isDrawing
                        ? 'STARTING SET 1...'
                        : activeSet
                        ? `START AUCTION — SET ${activeSet.setNo} (${activeSet.setCode})`
                        : 'START AUCTION'}
                    </span>
                  </button>
                ) : auctionPhase === 'SET_COMPLETE' && nextSet ? (
                  <button
                    onClick={handleStartNextSet}
                    disabled={isDrawing}
                    className="ipl-slant w-full bg-gradient-to-r from-emerald-400 via-emerald-300 to-teal-300 hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black py-3.5 px-6 text-base tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/25 transition transform hover:scale-[1.01] cursor-pointer uppercase"
                  >
                    <ArrowRight className="w-5 h-5" />
                    <span>
                      {isDrawing
                        ? `OPENING SET ${nextSet.setNo}...`
                        : `START NEXT SET → SET ${nextSet.setNo} (${nextSet.setCode})`}
                    </span>
                  </button>
                ) : auctionPhase === 'AUCTION_COMPLETE' ? (
                  <button
                    onClick={() => onConcludeAuction?.()}
                    disabled={room?.phase === 'COMPLETED'}
                    className="ipl-slant w-full ipl-gold-gradient hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black py-3.5 px-6 text-base tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-amber-500/25 transition transform hover:scale-[1.01] cursor-pointer uppercase"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {room?.phase === 'COMPLETED' ? 'Auction Concluded & Saved' : 'Conclude & Save Auction'}
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={handleDrawNext}
                    disabled={isDrawing || room?.phase === 'COMPLETED'}
                    className="ipl-slant w-full ipl-gold-gradient hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-black py-3.5 px-6 text-base tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-amber-500/25 transition transform hover:scale-[1.01] cursor-pointer uppercase"
                  >
                    <Dice5 className="w-5 h-5" />
                    <span>
                      {isDrawing
                        ? 'DRAWING FROM SET...'
                        : activeSet
                        ? `DRAW NEXT PLAYER (${activeSet.setCode})`
                        : 'DRAW NEXT PLAYER'}
                    </span>
                  </button>
                )}

                {/* Secondary Actions */}
                <div className="flex items-center justify-center gap-2 pt-1 font-display">
                  {onOpenCatalog && (
                    <button
                      onClick={onOpenCatalog}
                      className="bg-[#070D26] hover:bg-[#0E1B4D] text-slate-200 border border-white/15 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow cursor-pointer uppercase tracking-wider"
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Set Catalog ({remainingInActiveSet}/{playersInActiveSet.length})</span>
                    </button>
                  )}

                  {onOpenCustomPlayer && auctionPhase === 'IN_SET' && (
                    <button
                      onClick={onOpenCustomPlayer}
                      className="bg-[#070D26] hover:bg-[#0E1B4D] text-slate-200 border border-white/15 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow cursor-pointer uppercase tracking-wider"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Add Custom Player</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-[#050922] border border-amber-500/30 text-xs text-slate-300 flex items-center justify-center gap-2.5 text-center">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping shrink-0" />
                <span className="font-display font-bold uppercase tracking-wide text-amber-300">
                  {auctionPhase === 'PRE_START' && activeSet
                    ? `WAITING FOR AUCTIONEER TO START AUCTION (SET ${activeSet.setNo}: ${activeSet.setCode})`
                    : auctionPhase === 'SET_COMPLETE' && activeSet && nextSet
                    ? `SET ${activeSet.setNo} (${activeSet.setCode}) COMPLETE — WAITING FOR AUCTIONEER TO START SET ${nextSet.setNo} (${nextSet.setCode})`
                    : auctionPhase === 'AUCTION_COMPLETE'
                    ? 'ALL SETS COMPLETE — WAITING FOR AUCTIONEER TO CONCLUDE & SAVE AUCTION'
                    : activeSet
                    ? `AWAITING AUCTIONEER TO DRAW NEXT PLAYER IN SET ${activeSet.setNo} (${activeSet.setCode})...`
                    : 'AWAITING AUCTIONEER TO NOMINATE NEXT PLAYER...'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Launch Pool Mode Modal in PRE_START */}
      {isAuctioneer && (
        <LaunchPoolModeModal
          isOpen={isLaunchModeModalOpen}
          onClose={() => setIsLaunchModeModalOpen(false)}
          allPlayers={room?.allPlayers || []}
          initialMode={room?.poolMode || 'FULL'}
          confirmLabel="Start Auction"
          onOpenPoolDrawer={onOpenPoolDrawer}
          onConfirm={async (chosenMode) => {
            await handleStartAuction(chosenMode);
          }}
        />
      )}
    </div>
  );
};
