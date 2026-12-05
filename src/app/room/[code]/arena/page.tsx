'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Gavel,
  Shield,
  ArrowLeft,
  Crown,
  Sparkles,
  Users,
  X,
  PowerOff,
  MessageSquare,
  ChevronRight,
  ExternalLink,
  Key,
  LogOut,
  Loader2,
  Trophy,
  Volume2,
  VolumeX,
  HelpCircle,
  Layers,
} from 'lucide-react';
import { useAuctionStore, syncConductedSessionsLocalStorage } from '@/store/auctionStore';
import { ArenaErrorBoundary } from '@/components/ArenaErrorBoundary';
import { ArenaTour } from '@/components/ArenaTour';
import { HeroPlayerStage } from '@/components/arena/HeroPlayerStage';
import { BattlefieldPanel } from '@/components/arena/BattlefieldPanel';
import { FranchiseGridPanel } from '@/components/arena/FranchiseGridPanel';
import { BottomControlDock } from '@/components/arena/BottomControlDock';
import { TeamsDrawer } from '@/components/arena/TeamsDrawer';
import { ChatDrawer } from '@/components/arena/ChatDrawer';
import { HuddleDrawer } from '@/components/arena/HuddleDrawer';
import { AuctionPoolDrawer } from '@/components/AuctionPoolDrawer';
import { CatalogModal } from '@/components/arena/CatalogModal';
import { CustomPlayerModal } from '@/components/arena/CustomPlayerModal';
import { AuctioneerAwardModal } from '@/components/arena/AuctioneerAwardModal';
import { ShareTeamCodesModal } from '@/components/arena/ShareTeamCodesModal';
import { TempAuctioneerModal } from '@/components/arena/TempAuctioneerModal';
import { AuctionCompletionModal } from '@/components/arena/AuctionCompletionModal';
import { FRANCHISES, FRANCHISE_LIST } from '@/data/franchises';
import { FranchiseCode } from '@/types/auction';
import { FranchiseLogo } from '@/components/common/FranchiseLogo';
import { livekitClient, useLiveKitActiveSpeakers } from '@/lib/livekitClient';
import { getOrderedSetsForPool, normalizeSetCode } from '@/lib/setUtils';
import { getStoredUser } from '@/lib/utils';
import { isSfxMuted, toggleSfxMuted, getSharedAudioContext } from '@/lib/auctionSounds';
import { AudioEqualizer } from '@/components/common/AudioEqualizer';

export default function AuctionArenaPage() {
  const params = useParams();
  const router = useRouter();
  const roomCode = (params.code as string)?.toUpperCase();

  const isEndingRef = React.useRef(false);

  const {
    room,
    userId,
    userName,
    role,
    franchiseCode,
    hasHydratedRoom,
    hasJoinedSocket,
    initSocket,
    resyncRoom,
    claimRole,
    leaveAuction,
    endAuction,
    unreadGlobalCount,
    unreadTeamCount,
  } = useAuctionStore();

  // Strict reactive derivation: ONLY roomState.auctioneerId holds Auctioneer powers
  const isAuctioneer = !!userId && room?.auctioneerId === userId;

  const [isTeamsDrawerOpen, setIsTeamsDrawerOpen] = useState(false);
  const [isPoolDrawerOpen, setIsPoolDrawerOpen] = useState(false);
  const [isLaunchModeModalOpen, setIsLaunchModeModalOpen] = useState(false);
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);
  const [isHuddleDrawerOpen, setIsHuddleDrawerOpen] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [isAwardModalOpen, setIsAwardModalOpen] = useState(false);
  const [isShareCodesOpen, setIsShareCodesOpen] = useState(false);
  const [isTempAuctioneerOpen, setIsTempAuctioneerOpen] = useState(false);
  const [showFranchiseModal, setShowFranchiseModal] = useState(false);
  const [hasPromptedModal, setHasPromptedModal] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isConcluding, setIsConcluding] = useState(false);
  const [isEndConfirmOpen, setIsEndConfirmOpen] = useState(false);
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [sfxMuted, setSfxMutedState] = useState(false);
  const [chatToast, setChatToast] = useState<{ senderName: string; text: string; channel: string } | null>(null);

  const tourRole: 'AUCTIONEER' | 'TEAM' | 'SPECTATOR' = isAuctioneer
    ? 'AUCTIONEER'
    : franchiseCode
    ? 'TEAM'
    : 'SPECTATOR';

  // Immediately revoke & close all auctioneer-only modals if gavel was transferred away
  useEffect(() => {
    if (!isAuctioneer) {
      setIsShareCodesOpen(false);
      setIsTempAuctioneerOpen(false);
      setIsAwardModalOpen(false);
      setIsCatalogOpen(false);
      setIsCustomOpen(false);
      setIsLaunchModeModalOpen(false);
      setIsEndConfirmOpen(false);
    }
  }, [isAuctioneer]);

  // Auto-launch walkthrough tour on first visit (after 600ms mount delay)
  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydratedRoom || !room) return;
    try {
      const hasSeen = localStorage.getItem(`ipl_arena_tour_seen_${tourRole}`);
      if (!hasSeen) {
        const timer = setTimeout(() => {
          setIsTourOpen(true);
        }, 600);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, [tourRole, hasHydratedRoom, room]);

  useEffect(() => {
    setSfxMutedState(isSfxMuted());
    const handleMuteChange = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setSfxMutedState(custom.detail);
    };
    window.addEventListener('ipl_sfx_mute_changed', handleMuteChange);
    return () => window.removeEventListener('ipl_sfx_mute_changed', handleMuteChange);
  }, []);

  // Track active speakers across Main Stage and Team Huddle
  const activeSpeakers = useLiveKitActiveSpeakers();
  const [activeSpeakerData, setActiveSpeakerData] = useState<{
    badge: string;
    name: string;
    franchiseCode?: FranchiseCode | null;
    isAuctioneer: boolean;
    extraCount?: number;
  } | null>(null);

  const hideTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (activeSpeakers.length > 0) {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      const primaryId = activeSpeakers[0];
      const isAuctioneer =
        primaryId === room?.auctioneerId ||
        primaryId === room?.hostId ||
        room?.users[primaryId]?.role === 'AUCTIONEER';
      const user = room?.users[primaryId];
      const name = user?.name || (primaryId === userId ? `${userName} (You)` : 'Speaker');
      const fCode = (user?.franchiseCode as FranchiseCode) || null;
      const badge = isAuctioneer ? 'AUCTIONEER' : fCode || 'BROADCAST';

      setActiveSpeakerData({
        badge,
        name,
        franchiseCode: fCode,
        isAuctioneer,
        extraCount: activeSpeakers.length - 1,
      });
    } else {
      // Automatically hide smoothly 600ms after speech stops so top bar stays clean during silence
      if (activeSpeakerData && !hideTimerRef.current) {
        hideTimerRef.current = setTimeout(() => {
          setActiveSpeakerData(null);
          hideTimerRef.current = null;
        }, 600);
      }
    }

    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, [activeSpeakers, room?.users, room?.auctioneerId, room?.hostId, userId, userName, activeSpeakerData]);

  // Set of currently speaking franchises for TeamsDrawer
  const speakingFranchises = React.useMemo(() => {
    const set = new Set<FranchiseCode>();
    activeSpeakers.forEach((speakerId) => {
      const u = room?.users[speakerId];
      if (u?.franchiseCode) {
        set.add(u.franchiseCode as FranchiseCode);
      }
    });
    return set;
  }, [activeSpeakers, room?.users]);

  const latestIncomingMessage = useAuctionStore((s) => s.latestIncomingMessage);
  const clearLatestIncomingMessage = useAuctionStore((s) => s.clearLatestIncomingMessage);
  const resetUnreadChat = useAuctionStore((s) => s.resetUnreadChat);

  // Soft Web Audio API notification chime for new chat messages (reuses shared AudioContext)
  const playChatChime = () => {
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {}
  };

  useEffect(() => {
    if (!latestIncomingMessage) return;
    if (latestIncomingMessage.senderName === userName) {
      clearLatestIncomingMessage();
      return;
    }

    if (!isChatDrawerOpen) {
      playChatChime();
      setChatToast({
        senderName: latestIncomingMessage.senderName,
        text: latestIncomingMessage.content,
        channel: latestIncomingMessage.channel,
      });

      const timer = setTimeout(() => {
        setChatToast(null);
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [latestIncomingMessage, isChatDrawerOpen, userName, clearLatestIncomingMessage]);

  const handleLeaveAuction = async (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const isAuctioneer = role === 'AUCTIONEER' || room?.auctioneerId === userId;
    const confirmMsg = isAuctioneer
      ? 'Leave the auction room? The designated Deputy Auctioneer will take over the gavel, and you will return to the dashboard.'
      : 'Are you sure you want to leave this live auction session and return to the dashboard?';

    if (confirm(confirmMsg)) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('ipl_active_room_code');
      }
      await leaveAuction();
      router.push('/');
    }
  };

  const handleConcludeAuction = async (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();

    if (!isAuctioneer) return;
    if (isEndingRef.current) return;
    isEndingRef.current = true;
    setIsEndConfirmOpen(false);
    setIsConcluding(true);

    try {
      const user = getStoredUser();
      const finalSold = (room?.soldHistory || []).filter((p) => !p.isRetained);
      const finalUnsold = room?.unsoldHistory || [];
      const totalSpentLakhs = finalSold.reduce((sum, p) => sum + (p.soldAmount || 0), 0);
      const isSolo = roomCode.startsWith('SOLO') || room?.hostId?.startsWith('solo_');

      // Prevent floating mini auction widget from ever mounting & backup session locally
      if (typeof window !== 'undefined') {
        localStorage.removeItem('ipl_active_room_code');
        localStorage.setItem('ipl_auction_ended', roomCode);
      }
      if (room) {
        syncConductedSessionsLocalStorage(room, true);
      }

      // Strictly await the dedicated HTTP persistence endpoint with explicit confirmation flag
      const res = await fetch(`/api/auctions/${roomCode}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          explicitConfirm: true,
          mode: isSolo ? 'SOLO' : 'MULTIPLAYER',
          hostEmail: user.userEmail || null,
          hostName: user.userName || userName || 'Auctioneer',
          soldPlayers: finalSold,
          unsoldPlayers: finalUnsold,
          squads: room?.teams || {},
          bidHistory: room?.bidHistory || [],
          totalSpent: totalSpentLakhs,
          lastActionMessage: '🏆 LIVE AUCTION OFFICIALLY CONCLUDED! All franchises and final squad rosters are locked.',
        }),
      });

      if (!res.ok) {
        console.warn('[Complete] HTTP persistence endpoint returned non-200, continuing...');
      }

      // Emit explicitly confirmed socket event for peers and show completion modal
      await endAuction({ confirmed: true });
      setIsCompletionModalOpen(true);
    } catch (err) {
      console.error('Error concluding auction:', err);
      setIsCompletionModalOpen(true);
    } finally {
      setIsConcluding(false);
    }
  };

  const handleViewReportFromCompletion = async () => {
    setIsCompletionModalOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ipl_active_room_code');
      localStorage.setItem('ipl_auction_ended', roomCode || '');
    }
    if (room) {
      syncConductedSessionsLocalStorage(room, true);
    }
    await leaveAuction();
    router.refresh();
    router.push('/conducted-auctions');
  };

  const handleExitDashboardFromCompletion = async () => {
    setIsCompletionModalOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ipl_active_room_code');
      localStorage.setItem('ipl_auction_ended', roomCode || '');
    }
    if (room) {
      syncConductedSessionsLocalStorage(room, true);
    }
    await leaveAuction();
    router.push('/');
  };

  useEffect(() => {
    if (room) {
      syncConductedSessionsLocalStorage(room, room.phase === 'COMPLETED');
    }
    if (room?.phase === 'COMPLETED') {
      setIsCompletionModalOpen(true);
    }
  }, [room?.phase, room?.soldHistory?.length, room?.unsoldHistory?.length]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (roomCode) {
      initSocket(roomCode);
    }
  }, [roomCode, initSocket]);

  // Decouple live auction from tab visibility / background idling:
  // Never end or leave when hidden; cleanly re-sync state & socket when returning to visible tab.
  useEffect(() => {
    if (typeof document === 'undefined' || !roomCode) return;

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        resyncRoom(roomCode);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
    };
  }, [roomCode, resyncRoom]);

  const livekitIdentityRef = React.useRef<string>('');
  const effectiveRole = isAuctioneer ? 'AUCTIONEER' : role;
  const effectiveFranchise = isAuctioneer ? null : franchiseCode;

  // Connect Broadcast-Grade LiveKit WebRTC AFTER authoritative hydration, and re-sync cleanly on role/franchise change
  useEffect(() => {
    if (!hasHydratedRoom || !room || !roomCode || !userId || !userName) return;
    const identityKey = `${roomCode}:${userId}:${effectiveRole}:${effectiveFranchise || 'NONE'}`;
    if (livekitIdentityRef.current === identityKey) return;
    livekitIdentityRef.current = identityKey;

    livekitClient.connect({
      roomCode,
      userId,
      userName,
      role: effectiveRole,
      franchiseCode: effectiveFranchise,
    });
  }, [hasHydratedRoom, room, roomCode, userId, userName, effectiveRole, effectiveFranchise]);

  // Clean disconnect on unmount
  useEffect(() => {
    return () => {
      livekitIdentityRef.current = '';
      livekitClient.disconnect();
    };
  }, []);

  // Only prompt team picker modal after full hydration + socket join confirm user is a pure spectator
  useEffect(() => {
    if (
      hasHydratedRoom &&
      hasJoinedSocket &&
      room &&
      !franchiseCode &&
      !isAuctioneer &&
      role === 'SPECTATOR' &&
      !hasPromptedModal
    ) {
      setShowFranchiseModal(true);
      setHasPromptedModal(true);
    }
  }, [hasHydratedRoom, hasJoinedSocket, room, franchiseCode, isAuctioneer, role, hasPromptedModal]);

  const handleSelectFranchise = async (code: FranchiseCode) => {
    if (franchiseCode && franchiseCode !== code) {
      alert(`You are permanently locked to ${franchiseCode}. You cannot switch teams.`);
      setShowFranchiseModal(false);
      return;
    }
    await claimRole('TEAM_MEMBER', code);
    setShowFranchiseModal(false);
  };

  const franchise = franchiseCode ? FRANCHISES[franchiseCode] : null;
  const activePlayer = room?.activePlayer;
  const totalUnread = (unreadGlobalCount || 0) + (unreadTeamCount || 0);

  // Set progression telemetry for the top broadcast bar (respects poolMode)
  const activePoolPlayers =
    room?.poolMode === 'SHORTLISTED'
      ? (room?.allPlayers || []).filter((p) => !!p.isShortlisted)
      : room?.allPlayers || [];
  const orderedSets =
    room?.orderedSets && room.orderedSets.length > 0
      ? room.orderedSets
      : getOrderedSetsForPool(activePoolPlayers);
  const currentSetIdx = Math.max(0, Math.min(room?.currentSetIndex ?? 0, Math.max(0, orderedSets.length - 1)));
  const activeSetInfo = orderedSets[currentSetIdx] || null;
  const playersInActiveSet = activeSetInfo
    ? activePoolPlayers.filter(
        (p) => normalizeSetCode(p.setCode || p.set) === activeSetInfo.setCode
      )
    : [];
  const activeSetTotal = playersInActiveSet.length;
  const activeSetRemaining = playersInActiveSet.filter(
    (p) => p.status !== 'SOLD' && p.status !== 'UNSOLD'
  ).length;
  const effectiveAuctionPhase = room?.auctionPhase || (activePlayer ? 'IN_SET' : 'PRE_START');

  // Authoritative Hydration Guard: Do not render interactive controls before authoritative state hydrates
  if (!isMounted || !hasHydratedRoom || !room) {
    return (
      <ArenaErrorBoundary roomCode={roomCode}>
        <div className="h-screen min-h-screen flex flex-col items-center justify-center ipl-stadium-bg text-slate-100 gap-4 px-4 select-none">
          <div className="w-16 h-16 rounded-full border-4 border-amber-500/20 border-t-amber-400 animate-spin flex items-center justify-center shadow-2xl">
            <Trophy className="w-7 h-7 text-amber-400 animate-pulse" />
          </div>
          <div className="text-center">
            <div className="ipl-slant inline-block px-4 py-1 ipl-gold-gradient text-slate-950 font-display font-black text-xs uppercase tracking-widest mb-2">
              TATA IPL 2027 STUDIO
            </div>
            <h2 className="text-xl font-display font-extrabold text-white tracking-wide uppercase">
              Synchronizing Live Room State...
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Restoring player on the block, hand-raise sequence, Battlefield contenders & franchise purses.
            </p>
          </div>
        </div>
      </ArenaErrorBoundary>
    );
  }

  return (
    <ArenaErrorBoundary roomCode={roomCode}>
      <div className="h-screen max-h-screen min-h-screen overflow-hidden flex flex-col ipl-stadium-bg text-slate-100 select-none">
        {/* 0. PERSISTENCE & FINALIZING OVERLAY (STAGE REMAINS OPEN, NEVER MINIMIZES) */}
      {isConcluding && (
        <div className="fixed inset-0 z-[100] bg-[#070D26]/95 backdrop-blur-md flex flex-col items-center justify-center gap-4 animate-in fade-in select-none">
          <div className="w-16 h-16 rounded-full border-4 border-amber-500/20 border-t-amber-400 animate-spin flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
          </div>
          <div className="text-center px-4">
            <h2 className="text-xl font-display font-extrabold text-white tracking-wide uppercase">Finalizing & Saving Auction Results...</h2>
            <p className="text-sm text-slate-300 mt-1 max-w-md font-sans">
              Persisting completed squad rosters, calculating hammer expenditures & archiving session to Conducted Auctions.
            </p>
          </div>
        </div>
      )}

      {/* 1. TOP TV SCOREBUG BROADCAST BAR (h-14) */}
      <header className="h-14 border-b border-amber-500/30 bg-[#091136]/95 backdrop-blur-xl px-3 sm:px-4 flex items-center justify-between shrink-0 z-40 shadow-xl relative">
        {/* Subtle Championship Gold Edge Glow */}
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400/50 to-transparent pointer-events-none" />

        {/* Left: TATA IPL 2027 Crest Badge, Room Code Pill, Current Set */}
        <div className="flex items-center gap-2 sm:gap-3 overflow-hidden">
          {/* TATA IPL 2027 Broadcast Crest Badge */}
          <div className="ipl-slant flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-slate-950 font-display font-black text-xs sm:text-sm tracking-wider uppercase shadow-md shrink-0">
            <Trophy className="w-3.5 h-3.5" />
            <span>TATA IPL 2027</span>
          </div>

          {/* Room Code Pill */}
          <div className="flex items-center gap-1.5 shrink-0 bg-[#050922] px-2.5 py-1 rounded-lg border border-amber-500/30 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-mono text-xs font-black text-amber-300 tracking-wider">
              {roomCode}
            </span>
          </div>

          {/* Current Set Progression Pill */}
          <div className="hidden sm:flex items-center gap-1.5 bg-[#050922] border border-amber-500/30 px-2.5 py-1 rounded-lg text-xs font-display shrink-0 shadow-sm">
            {activeSetInfo ? (
              effectiveAuctionPhase === 'PRE_START' ? (
                <>
                  <span className="text-slate-400 uppercase tracking-wider text-[11px] font-bold">UP FIRST:</span>
                  <strong className="text-amber-400 tracking-wide uppercase font-extrabold">
                    SET {currentSetIdx + 1}/{orderedSets.length}: {activeSetInfo.setCode}
                  </strong>
                </>
              ) : effectiveAuctionPhase === 'SET_COMPLETE' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <strong className="text-emerald-300 tracking-wide uppercase font-extrabold">
                    SET {currentSetIdx + 1}/{orderedSets.length}: {activeSetInfo.setCode} • COMPLETE
                  </strong>
                </>
              ) : effectiveAuctionPhase === 'AUCTION_COMPLETE' || room?.phase === 'COMPLETED' ? (
                <strong className="text-amber-400 tracking-wide uppercase font-extrabold">
                  ALL {orderedSets.length} SETS COMPLETE
                </strong>
              ) : (
                <>
                  <strong className="text-amber-400 tracking-wide uppercase font-extrabold">
                    SET {currentSetIdx + 1}/{orderedSets.length}: {activeSetInfo.setCode}
                  </strong>
                  <span className="text-slate-500 font-bold">•</span>
                  <span className="text-emerald-300 font-bold uppercase tabular-nums">
                    {activeSetRemaining} OF {activeSetTotal} REMAINING
                  </span>
                </>
              )
            ) : (
              <>
                <span className="text-slate-400 uppercase tracking-wider text-[11px] font-bold">STAGE:</span>
                <strong className="text-amber-400 tracking-wide uppercase font-extrabold">ON DECK</strong>
              </>
            )}
          </div>
        </div>

        {/* Center: Live Speaker Pill OR TV Angled Lower-Third Sports Ticker */}
        <div className="flex items-center mx-2 sm:mx-3 flex-1 max-w-md lg:max-w-lg overflow-hidden justify-center md:justify-start">
          {activeSpeakerData ? (
            <div className="ipl-slant w-full bg-[#05172A]/95 border-2 border-emerald-400 px-3 py-1 flex items-center justify-between gap-2 text-xs shadow-[0_0_18px_rgba(52,211,153,0.45)] transition-all duration-300 animate-in fade-in">
              <div className="flex items-center gap-2 truncate">
                {activeSpeakerData.isAuctioneer ? (
                  <span className="bg-amber-400 text-slate-950 font-display font-black text-[10px] px-1.5 py-0.2 rounded uppercase tracking-wider flex items-center gap-1 shadow shrink-0">
                    <Gavel className="w-2.5 h-2.5" />
                    AUCTIONEER
                  </span>
                ) : activeSpeakerData.franchiseCode ? (
                  <div className="flex items-center gap-1 bg-slate-900 px-1.5 py-0.2 rounded border border-white/10 shrink-0">
                    <FranchiseLogo code={activeSpeakerData.franchiseCode} size="xs" />
                    <span className="font-display font-black text-xs text-white uppercase tracking-wider">
                      {activeSpeakerData.franchiseCode}
                    </span>
                  </div>
                ) : (
                  <span className="bg-slate-800 text-slate-300 font-display font-bold text-[10px] px-1.5 py-0.2 rounded uppercase shrink-0">
                    {activeSpeakerData.badge}
                  </span>
                )}

                <span className="text-slate-400 font-bold">•</span>

                <span className="font-display font-bold text-xs text-white truncate flex items-center gap-1">
                  <span>{activeSpeakerData.name}</span>
                  {activeSpeakerData.extraCount && activeSpeakerData.extraCount > 0 ? (
                    <span className="text-slate-400 font-normal">+{activeSpeakerData.extraCount}</span>
                  ) : null}
                  <span className="text-emerald-400 font-sans font-normal text-[11px] lowercase opacity-95">
                    speaking
                  </span>
                </span>
              </div>

              {/* Animated 3-bar green waveform equalizer */}
              <AudioEqualizer />
            </div>
          ) : (
            <div className="hidden md:flex ipl-slant w-full bg-[#050922]/90 border border-amber-500/30 px-4 py-1 items-center gap-2 text-xs shadow-inner transition-all duration-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-ping" />
              <span className="font-display font-black text-amber-400 uppercase tracking-widest text-[11px] shrink-0">
                LATEST:
              </span>
              <span className="text-slate-200 font-sans truncate text-xs">
                {room?.lastActionMessage || 'LIVE STAGE ACTIVE • READY FOR FRANCHISE BIDS'}
              </span>
            </div>
          )}
        </div>

        {/* Right: Controls & Identity */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Share Team PINs & Direct Links (Strictly Auctioneer only) */}
          {isAuctioneer && (
            <button
              data-tour="team-pins-btn"
              onClick={() => setIsShareCodesOpen(true)}
              className="ipl-slant flex items-center gap-1.5 px-3 py-1 text-xs font-display font-black ipl-gold-gradient text-slate-950 shadow-md transition transform hover:brightness-110 cursor-pointer uppercase tracking-wider"
              title="Share Franchise Access PINs & Direct Invite Links"
            >
              <Key className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Team PINs</span>
            </button>
          )}

          {/* Transfer Role & Deputy Auctioneer (Strictly Auctioneer only) */}
          {isAuctioneer && (
            <button
              data-tour="transfer-role-btn"
              onClick={() => setIsTempAuctioneerOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-display font-bold bg-[#070D26] hover:bg-[#0E1A4A] text-amber-300 border border-amber-500/30 transition cursor-pointer uppercase tracking-wider"
              title="Transfer Auctioneer Role or Appoint Standby Deputy"
            >
              <Gavel className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden lg:inline">Transfer Role</span>
              {room?.tempAuctioneerId && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          )}

          {/* Hand Raise Notice for Auctioneer in Top Bar */}
          {isAuctioneer && (room?.handRaiseQueue?.length || 0) > 0 && (
            <div className="flex items-center gap-1 bg-amber-400 text-slate-950 font-display font-black text-xs px-2.5 py-0.5 rounded-md animate-bounce shadow">
              <span>✋</span>
              <span>{room.handRaiseQueue.length} Queued</span>
            </div>
          )}

          {/* Auction Pool Drawer Toggle Button (Visible to Auctioneer, Teams & Spectators) */}
          <button
            type="button"
            onClick={() => setIsPoolDrawerOpen(!isPoolDrawerOpen)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-display font-bold transition border cursor-pointer uppercase tracking-wider ${
              isPoolDrawerOpen
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-lg'
                : 'bg-[#050922] hover:bg-[#0D1847] text-amber-300 border-amber-500/30'
            }`}
            title="View Auction Pool organized by Set & Shortlist stars"
          >
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Auction Pool</span>
            {(room?.allPlayers?.filter((p) => !!p.isShortlisted).length || 0) > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-black text-[10px] leading-tight">
                ★{room?.allPlayers?.filter((p) => !!p.isShortlisted).length}
              </span>
            )}
          </button>

          {/* Teams & Purses Drawer Toggle Button */}
          <button
            data-tour="teams-drawer-btn"
            onClick={() => setIsTeamsDrawerOpen(!isTeamsDrawerOpen)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-display font-bold transition border cursor-pointer uppercase tracking-wider ${
              isTeamsDrawerOpen
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-lg'
                : 'bg-[#050922] hover:bg-[#0D1847] text-slate-300 border-white/10'
            }`}
            title="Open Franchise Purses & Squads Drawer"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Squads</span>
          </button>

          {/* User Identity Pill */}
          <div
            className="hidden sm:flex items-center gap-1.5 bg-[#050922] border border-white/10 px-2.5 py-1 rounded-lg text-xs"
            suppressHydrationWarning
          >
            {franchise ? (
              <FranchiseLogo code={franchise.code} size="xs" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            )}
            <span className="font-bold text-slate-200" suppressHydrationWarning>
              {isMounted ? userName || 'Connecting...' : 'Connecting...'}
            </span>
            <span className="text-amber-400 font-display font-bold uppercase text-[10px]" suppressHydrationWarning>
              ({isMounted ? (isAuctioneer ? 'AUCTIONEER' : franchise ? franchise.code : role) : 'SPECTATOR'})
            </span>
          </div>

          {/* Audio SFX Mute/Unmute Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = toggleSfxMuted();
              setSfxMutedState(next);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-display font-bold border transition cursor-pointer uppercase tracking-wider ${
              sfxMuted
                ? 'bg-slate-900/80 text-slate-400 border-slate-700 hover:bg-slate-800'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 shadow'
            }`}
            title={sfxMuted ? 'Auction SFX Muted (Click to Unmute)' : 'Auction SFX Active (Click to Mute)'}
          >
            {sfxMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            )}
            <span className="hidden md:inline">{sfxMuted ? 'SFX OFF' : 'SFX'}</span>
          </button>

          {/* Interactive Guided Arena Tour Replay Button */}
          <button
            type="button"
            onClick={() => setIsTourOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-display font-bold bg-[#050922] hover:bg-[#0E1A4A] text-amber-300 border border-amber-500/30 transition cursor-pointer uppercase tracking-wider shadow"
            title="Replay Interactive Guided Arena Tour"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden lg:inline">Tour</span>
          </button>

          {/* Leave Auction Button (All participants) */}
          <button
            type="button"
            onClick={(e) => handleLeaveAuction(e)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-display font-bold bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 transition cursor-pointer uppercase tracking-wider"
            title="Leave this auction room and return to dashboard"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>

          {/* Conclude Auction Button (Strictly Auctioneer only, opens confirmation modal) */}
          {isAuctioneer && (
            <button
              type="button"
              onClick={() => setIsEndConfirmOpen(true)}
              disabled={isConcluding}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-950/90 hover:bg-rose-900 text-rose-300 border border-rose-700 transition cursor-pointer font-display font-black text-xs shadow disabled:opacity-50 uppercase tracking-wider"
              title="Conclude live auction and save final squads to PostgreSQL"
            >
              {isConcluding ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                  <span className="inline">Finalizing...</span>
                </>
              ) : (
                <>
                  <PowerOff className="w-3.5 h-3.5 text-rose-400" />
                  <span className="hidden sm:inline">End Auction</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* 2. MAIN 3-COLUMN ARENA STAGE (100vh Viewport-Fit, No Top Participant Strip) */}
      <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden px-3 sm:px-5 py-2.5">
        {/* Main Arena Grid: Left Player Stage | Center Battlefield & Hand Queue | Right 10 Franchises */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-y-auto lg:overflow-hidden">
          {/* LEFT COLUMN: Active Player on the Block */}
          <div data-tour="stage" className="lg:col-span-5 min-h-[340px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden">
            <HeroPlayerStage
              onOpenCatalog={() => setIsCatalogOpen(true)}
              onOpenCustomPlayer={() => setIsCustomOpen(true)}
              onConcludeAuction={() => setIsEndConfirmOpen(true)}
              onOpenPoolDrawer={() => setIsPoolDrawerOpen(true)}
              isLaunchModeModalOpen={isLaunchModeModalOpen}
              setIsLaunchModeModalOpen={setIsLaunchModeModalOpen}
            />
          </div>

          {/* CENTER STAGE: Battlefield (Top 2 Voice Battle) & Hand-Raise Sequence Queue */}
          <div data-tour="battlefield" className="lg:col-span-3 min-h-[300px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden">
            <BattlefieldPanel
              speakingFranchises={speakingFranchises}
              onOpenAwardModal={() => setIsAwardModalOpen(true)}
            />
          </div>

          {/* RIGHT COLUMN: 10 IPL Franchise Hover Cards Only */}
          <div data-tour="team-grid" className="lg:col-span-4 min-h-[340px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden">
            <FranchiseGridPanel
              speakingFranchises={speakingFranchises}
              activeSpeakerIds={activeSpeakers}
            />
          </div>
        </div>
      </main>

      {/* 3. FLOATING BOTTOM CONTROL DOCK (Zoom/Meet Style h-16) */}
      <BottomControlDock
        isTeamsDrawerOpen={isTeamsDrawerOpen}
        setIsTeamsDrawerOpen={setIsTeamsDrawerOpen}
        isChatDrawerOpen={isChatDrawerOpen}
        setIsChatDrawerOpen={setIsChatDrawerOpen}
        isHuddleDrawerOpen={isHuddleDrawerOpen}
        setIsHuddleDrawerOpen={setIsHuddleDrawerOpen}
        onOpenAwardModal={() => setIsAwardModalOpen(true)}
        onOpenCatalog={() => setIsCatalogOpen(true)}
        onOpenCustomPlayer={() => setIsCustomOpen(true)}
        onConcludeAuction={() => setIsEndConfirmOpen(true)}
        onOpenStartModeModal={() => setIsLaunchModeModalOpen(true)}
      />

      {/* 4. SLIDE-OVER DRAWERS */}
      {/* Left Drawer: Teams & Purses */}
      <TeamsDrawer
        isOpen={isTeamsDrawerOpen}
        onClose={() => setIsTeamsDrawerOpen(false)}
        speakingFranchises={speakingFranchises}
      />

      {/* Auction Pool Drawer (All Participants View / Host Star Shortlist) */}
      <AuctionPoolDrawer
        isOpen={isPoolDrawerOpen}
        onClose={() => setIsPoolDrawerOpen(false)}
      />

      {/* Right Drawer: Live Chat */}
      <ChatDrawer
        isOpen={isChatDrawerOpen}
        onClose={() => setIsChatDrawerOpen(false)}
      />

      {/* Franchise Team Huddle Drawer */}
      <HuddleDrawer
        isOpen={isHuddleDrawerOpen}
        onClose={() => setIsHuddleDrawerOpen(false)}
        onOpenTeamChat={() => setIsChatDrawerOpen(true)}
        onSwitchTeam={!franchiseCode ? () => setShowFranchiseModal(true) : undefined}
      />

      {/* 5. MODALS */}
      {/* Auctioneer Award & Sold Modal (Strictly Auctioneer Only) */}
      {isAuctioneer && activePlayer && isAwardModalOpen && (
        <AuctioneerAwardModal
          player={activePlayer}
          onClose={() => setIsAwardModalOpen(false)}
        />
      )}

      {/* Player Nomination Catalog Modal (Strictly Auctioneer Only) */}
      {isAuctioneer && (
        <CatalogModal
          isOpen={isCatalogOpen}
          onClose={() => setIsCatalogOpen(false)}
        />
      )}

      {/* Add Custom Player Modal (Strictly Auctioneer Only) */}
      {isAuctioneer && (
        <CustomPlayerModal
          isOpen={isCustomOpen}
          onClose={() => setIsCustomOpen(false)}
        />
      )}

      {/* Mid-Auction Franchise Table Selector Modal */}
      {showFranchiseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl bg-slate-900 border border-amber-500/40 rounded-2xl p-6 shadow-2xl flex flex-col gap-4 max-h-[85vh] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-400" />
                  Select Your Franchise Table
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Join a franchise table to participate in private team huddles & live floor bidding.
                </p>
              </div>
              <button
                onClick={() => setShowFranchiseModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto p-1 max-h-[50vh]">
              {FRANCHISE_LIST.map((team) => {
                const teamState = room?.teams[team.code];
                const isSelected = franchiseCode === team.code;
                const members = room
                  ? Object.values(room.users).filter(
                      (u) => u.franchiseCode === team.code && u.isOnline
                    )
                  : [];

                return (
                  <button
                    key={team.code}
                    onClick={() => handleSelectFranchise(team.code)}
                    className={`p-3 rounded-xl border text-left transition flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/10 shadow-md ring-1 ring-amber-400'
                        : 'border-slate-800 bg-slate-950 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <FranchiseLogo code={team.code} size="md" className="shadow" />
                      <div>
                        <span className="font-bold text-sm text-white block">
                          {team.name}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {members.length} member{members.length === 1 ? '' : 's'} online
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-black text-emerald-400 font-mono block">
                        ₹{teamState ? ((teamState.remainingPurse || 0) / 100).toFixed(2) : '100.00'} Cr
                      </span>
                      <span className="text-[10px] text-slate-500">Purse</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Host Share Team Codes Modal */}
      {isAuctioneer && (
        <ShareTeamCodesModal
          isOpen={isShareCodesOpen}
          onClose={() => setIsShareCodesOpen(false)}
        />
      )}

      {/* Appoint Deputy & Transfer Auctioneer Role Modal */}
      {isAuctioneer && (
        <TempAuctioneerModal
          isOpen={isTempAuctioneerOpen}
          onClose={() => setIsTempAuctioneerOpen(false)}
        />
      )}

      {/* Floating Real-Time Chat Notification Toast */}
      {chatToast && !isChatDrawerOpen && (
        <div
          onClick={() => {
            setIsChatDrawerOpen(true);
            resetUnreadChat();
            setChatToast(null);
          }}
          className="fixed bottom-16 right-4 z-50 max-w-xs sm:max-w-sm bg-slate-900/95 border border-amber-500/60 text-slate-100 p-3 rounded-2xl shadow-2xl backdrop-blur-md flex items-start gap-3 cursor-pointer hover:bg-slate-900 animate-slide-in-up transition-all group ring-1 ring-amber-400/20"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="flex-1 overflow-hidden">
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <span className="text-xs font-black text-amber-400 truncate">
                {chatToast.senderName}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded uppercase bg-slate-800 text-slate-400 border border-slate-700">
                {chatToast.channel === 'GLOBAL' ? 'Global' : chatToast.channel}
              </span>
            </div>
            <p className="text-xs text-slate-300 truncate font-medium">
              {chatToast.text}
            </p>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setChatToast(null);
            }}
            className="text-slate-500 hover:text-white text-xs font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Explicit End Auction Confirmation Modal (Auctioneer must click & confirm) */}
      {isAuctioneer && isEndConfirmOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md bg-[#091136] border-2 border-rose-500/60 rounded-2xl p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/50 flex items-center justify-center shrink-0">
                <PowerOff className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="font-display font-black text-lg text-white uppercase tracking-wide">
                  Confirm End Live Auction?
                </h3>
                <p className="text-xs text-slate-300 font-sans">
                  This action is final for room <strong className="text-amber-300 font-mono">{roomCode}</strong>.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 bg-[#050922] border border-white/10 rounded-xl p-3 leading-relaxed font-sans">
              Are you sure you want to conclude the live auction now? All remaining players in the pool will stop and all 10 franchise squads & purses will be permanently locked.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsEndConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-display font-bold uppercase tracking-wider border border-white/10 transition cursor-pointer"
              >
                Cancel (Keep Live)
              </button>
              <button
                type="button"
                onClick={(e) => handleConcludeAuction(e)}
                disabled={isConcluding}
                className="ipl-slant px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-display font-black uppercase tracking-wider shadow-lg shadow-rose-600/30 transition cursor-pointer disabled:opacity-50"
              >
                {isConcluding ? 'Concluding...' : 'Confirm End Auction'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Auction Completion & Squad Download Modal */}
      <AuctionCompletionModal
        isOpen={isCompletionModalOpen || room?.phase === 'COMPLETED'}
        room={room}
        franchiseCode={franchiseCode}
        userName={userName || 'Participant'}
        isAuctioneer={isAuctioneer}
        onViewReport={handleViewReportFromCompletion}
        onExitDashboard={handleExitDashboardFromCompletion}
      />

      {/* Interactive Guided Arena Tour */}
      <ArenaTour
        role={tourRole}
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        franchiseCode={franchiseCode}
      />
    </div>
    </ArenaErrorBoundary>
  );
}
