'use client';

import React, { useState, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Video,
  VideoOff,
  Sparkles,
  Gavel,
  Pause,
  Play,
  Dice5,
  XCircle,
  SkipForward,
  Shield,
  MessageSquare,
  Zap,
  RotateCcw,
  Swords,
  Users,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { FRANCHISE_LIST, FRANCHISES } from '@/data/franchises';
import { FranchiseCode } from '@/types/auction';
import { formatIndianCurrency } from '@/lib/utils';
import { getNextBidAmount, validateBid } from '@/server/rules';
import { getOrderedSetsForPool } from '@/lib/setUtils';
import {
  startWebcamStream,
  startVirtualCamStream,
  stopMediaStream,
} from '@/lib/mediaStream';
import { livekitClient } from '@/lib/livekitClient';

interface BottomControlDockProps {
  isTeamsDrawerOpen: boolean;
  setIsTeamsDrawerOpen: (open: boolean) => void;
  isChatDrawerOpen: boolean;
  setIsChatDrawerOpen: (open: boolean) => void;
  isHuddleDrawerOpen: boolean;
  setIsHuddleDrawerOpen: (open: boolean) => void;
  onOpenAwardModal: () => void;
  onOpenCatalog: () => void;
  onOpenCustomPlayer: () => void;
  onConcludeAuction?: () => void;
  onOpenStartModeModal?: () => void;
}

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  isTeamsDrawerOpen,
  setIsTeamsDrawerOpen,
  isChatDrawerOpen,
  setIsChatDrawerOpen,
  isHuddleDrawerOpen,
  setIsHuddleDrawerOpen,
  onOpenAwardModal,
  onOpenCatalog,
  onOpenCustomPlayer,
  onConcludeAuction,
  onOpenStartModeModal,
}) => {
  const {
    room,
    userId,
    userName,
    role,
    franchiseCode,
    micRoute,
    setMicRoute,
    isCameraActive,
    setIsCameraActive,
    unreadGlobalCount,
    unreadTeamCount,
    resetUnreadChat,
    isHandRaised,
    toggleHandRaise,
    battlefieldDropOut,
    resetBid,
    startAuction,
    startNextSet,
    nominateNext,
    skipPlayer,
    hammerUnsold,
    togglePauseAuction,
    simulateBid,
  } = useAuctionStore();

  // Strict reactive role check: ONLY current room.auctioneerId holds Auctioneer controls
  const isAuctioneer = !!userId && room?.auctioneerId === userId;

  const [isResettingBid, setIsResettingBid] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [handBusy, setHandBusy] = useState(false);
  const [dockNotice, setDockNotice] = useState<string | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const activePlayer = room?.activePlayer;
  const userFranchise = franchiseCode ? FRANCHISES[franchiseCode] : null;
  const myTeamState = franchiseCode && room?.teams ? room.teams[franchiseCode] : null;

  // Incremental queue & battlefield status for user's franchise
  const sortedQueue = [...(room?.handRaiseQueue || [])].sort(
    (a, b) => a.sequenceOrder - b.sequenceOrder
  );
  const myQueueIndex = franchiseCode
    ? sortedQueue.findIndex((q) => q.teamCode === franchiseCode)
    : -1;
  const isTeamInQueue = myQueueIndex !== -1 || isHandRaised;
  const isTeamInBattlefield =
    !!franchiseCode &&
    !!room?.battlefield?.contenders?.some((c) => c.teamCode === franchiseCode);

  // Calculate next bid amount
  const hasBids = !!room?.highestBidderTeam;
  const nextBidAmount = activePlayer
    ? getNextBidAmount(room?.currentBid || 0, hasBids, activePlayer.basePrice)
    : 0;

  const handleToggleHand = async () => {
    if (handBusy) return;
    setHandBusy(true);
    setDockNotice(null);
    try {
      if (isTeamInBattlefield && franchiseCode) {
        const res = await battlefieldDropOut(franchiseCode);
        if (!res.success && res.error) {
          setDockNotice(res.error);
          setTimeout(() => setDockNotice(null), 3000);
        }
      } else {
        const res = await toggleHandRaise();
        if (!res.success && res.error) {
          setDockNotice(res.error);
          setTimeout(() => setDockNotice(null), 3000);
        }
      }
    } finally {
      setHandBusy(false);
    }
  };

  const handleResetBid = async () => {
    if (isResettingBid) return;
    setIsResettingBid(true);
    try {
      await resetBid();
    } finally {
      setIsResettingBid(false);
    }
  };

  const handleCameraToggle = async () => {
    if (isCameraActive) {
      stopMediaStream();
      setIsCameraActive(false);
      await livekitClient.unpublishVideoTrack();
    } else {
      setCameraLoading(true);
      try {
        await startWebcamStream();
        setIsCameraActive(true);
        await livekitClient.publishCurrentStream();
      } catch (err) {
        console.warn('Camera failed, switching to virtual cam:', err);
        startVirtualCamStream(userName || 'Broadcaster');
        setIsCameraActive(true);
        await livekitClient.publishCurrentStream();
      } finally {
        setCameraLoading(false);
      }
    }
  };

  const handleVirtualCam = async () => {
    startVirtualCamStream(userName || 'Broadcaster');
    setIsCameraActive(true);
    await livekitClient.publishCurrentStream();
  };

  const handleMicRoute = async (target: 'MUTED' | 'TEAM' | 'MAIN') => {
    setMicRoute(target);
    await livekitClient.setMicRoute(target);
  };

  const totalUnread = (unreadGlobalCount || 0) + (unreadTeamCount || 0);

  return (
    <footer className="h-16 bg-[#070D26]/95 border-t border-amber-500/30 backdrop-blur-xl px-3 sm:px-6 flex items-center justify-between shrink-0 z-30 shadow-2xl relative">
      {/* Championship Gold Border Glow Accent */}
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400/40 to-transparent pointer-events-none" />

      {/* LEFT GROUP: Media Controls (Mic, Camera, Virtual Cam) */}
      <div data-tour="comms-dock" className="flex items-center gap-1.5 sm:gap-2">
        {/* Mic Routing Toggle */}
        <div className="flex items-center bg-[#050922] p-1 rounded-xl border border-white/10" suppressHydrationWarning>
          <button
            onClick={() => handleMicRoute('MUTED')}
            className={`p-2 rounded-lg text-xs font-display font-bold transition flex items-center gap-1 cursor-pointer uppercase tracking-wider ${
              micRoute === 'MUTED'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-[#0E1A4A]'
            }`}
            title="Mute microphone"
          >
            <MicOff className="w-4 h-4" />
            <span className="hidden md:inline">Mute</span>
          </button>

          {!isAuctioneer && role === 'TEAM_MEMBER' && franchiseCode && (
            <button
              onClick={() => handleMicRoute('TEAM')}
              className={`p-2 rounded-lg text-xs font-display font-bold transition flex items-center gap-1 cursor-pointer uppercase tracking-wider ${
                micRoute === 'TEAM'
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400'
                  : 'text-slate-400 hover:text-white hover:bg-[#0E1A4A]'
              }`}
              title="Speak in Private Team Huddle"
            >
              <Users className="w-4 h-4 text-blue-300" />
              <span className="hidden md:inline">Huddle</span>
            </button>
          )}

          <button
            onClick={() => handleMicRoute('MAIN')}
            className={`p-2 rounded-lg text-xs font-display font-black transition flex items-center gap-1 cursor-pointer uppercase tracking-wider ${
              micRoute === 'MAIN'
                ? 'ipl-gold-gradient text-slate-950 shadow-md animate-pulse'
                : 'text-slate-400 hover:text-white hover:bg-[#0E1A4A]'
            }`}
            title="Speak on Main Stage (All Teams Hear)"
          >
            <Radio className="w-4 h-4" />
            <span className="hidden md:inline">Floor</span>
          </button>
        </div>

        {/* Camera Toggle Button */}
        <button
          onClick={handleCameraToggle}
          disabled={cameraLoading}
          className={`p-2.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 transition border cursor-pointer uppercase tracking-wider ${
            isCameraActive
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-md'
              : 'bg-[#050922] hover:bg-[#0E1A4A] text-slate-300 border-white/10'
          }`}
          title={isCameraActive ? 'Turn Camera Off' : 'Turn Camera On (Webcam)'}
        >
          {isCameraActive ? <Video className="w-4 h-4 text-white" /> : <VideoOff className="w-4 h-4 text-slate-400" />}
          <span className="hidden lg:inline">{isCameraActive ? 'Cam ON' : 'Cam OFF'}</span>
        </button>

        {/* Studio Virtual Cam */}
        <button
          onClick={handleVirtualCam}
          className="p-2.5 rounded-xl text-xs font-display font-bold bg-[#050922] hover:bg-[#0E1A4A] text-amber-300 border border-amber-500/30 transition flex items-center gap-1 cursor-pointer hidden sm:flex uppercase tracking-wider"
          title="Switch to Animated Studio Virtual Cam"
        >
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span className="hidden lg:inline">Studio Cam</span>
        </button>
      </div>

      {/* CENTER GROUP: Primary Auction Action */}
      <div data-tour="primary-action" className="flex items-center gap-2 font-display relative" suppressHydrationWarning>
        {dockNotice && (
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 whitespace-nowrap bg-rose-950/95 border border-rose-500 text-rose-200 text-xs font-sans px-3 py-1.5 rounded-lg shadow-xl z-50">
            {dockNotice}
          </div>
        )}

        {isMounted && isAuctioneer ? (
          /* AUCTIONEER ACTION SUITE (Strictly derived from room.auctioneerId === userId) */
          activePlayer ? (
            <div className="flex items-center gap-2">
              {/* Skip / Defer */}
              <button
                onClick={async () => {
                  setIsSkipping(true);
                  try {
                    await skipPlayer();
                  } finally {
                    setIsSkipping(false);
                  }
                }}
                disabled={isSkipping}
                className="bg-[#070D26] hover:bg-[#0E1A4A] text-slate-300 border border-white/15 text-xs font-bold py-2.5 px-3 rounded-xl flex items-center gap-1.5 transition cursor-pointer uppercase tracking-wider"
                title="Skip player and defer to later rounds"
              >
                <SkipForward className="w-4 h-4 text-amber-400" />
                <span className="hidden md:inline">Skip</span>
              </button>

              {/* Pause / Resume */}
              <button
                onClick={() => togglePauseAuction()}
                className={`text-xs font-bold py-2.5 px-3 rounded-xl flex items-center gap-1.5 transition cursor-pointer border uppercase tracking-wider ${
                  room?.isAuctionPaused
                    ? 'ipl-gold-gradient text-slate-950 border-amber-400 animate-pulse font-black'
                    : 'bg-[#070D26] text-slate-300 border-white/15 hover:bg-[#0E1A4A]'
                }`}
                title={room?.isAuctionPaused ? 'Resume live bidding' : 'Pause live bidding'}
              >
                {room?.isAuctionPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                <span className="hidden md:inline">{room?.isAuctionPaused ? 'Resume' : 'Pause'}</span>
              </button>

              {/* Reset Bid */}
              {(room?.currentBid || 0) > 0 && (
                <button
                  onClick={handleResetBid}
                  disabled={isResettingBid}
                  className="bg-[#070D26] hover:bg-amber-950/60 text-amber-300 border border-amber-500/40 text-xs font-bold py-2.5 px-3 rounded-xl flex items-center gap-1.5 transition cursor-pointer uppercase tracking-wider disabled:opacity-50"
                  title="Reset active player's bid back to opening base price"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden lg:inline">Reset Bid</span>
                </button>
              )}

              {/* Hammer UNSOLD */}
              <button
                onClick={() => hammerUnsold()}
                className="ipl-slant bg-rose-950/90 hover:bg-rose-900 text-rose-300 border border-rose-700 text-xs font-black py-2.5 px-4 flex items-center gap-1.5 transition cursor-pointer uppercase tracking-wider shadow-md"
                title="Hammer UNSOLD and pass player"
              >
                <XCircle className="w-4 h-4 text-rose-400" />
                <span>UNSOLD</span>
              </button>

              {/* Hammer SOLD (Opens Award Modal) */}
              <button
                onClick={onOpenAwardModal}
                className="ipl-slant bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 hover:brightness-110 text-white font-black text-xs sm:text-sm py-2.5 px-5 flex items-center gap-2 shadow-xl shadow-emerald-950/40 transition transform hover:scale-105 cursor-pointer uppercase tracking-wider"
                title="Hammer SOLD and award player to winning franchise"
              >
                <Gavel className="w-4 h-4" />
                <span>🔨 Hammer SOLD!</span>
              </button>

              {/* Solo Test Bid As Dropdown */}
              <div className="hidden xl:flex items-center gap-1 bg-[#050922] border border-amber-500/30 px-2 py-1.5 rounded-xl">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Quick Bid:</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      simulateBid(e.target.value as FranchiseCode);
                      e.target.value = '';
                    }
                  }}
                  className="bg-transparent text-slate-200 text-xs font-bold outline-none cursor-pointer uppercase font-display"
                >
                  <option value="" disabled>Franchise...</option>
                  {FRANCHISE_LIST.map((f) => (
                    <option key={f.code} value={f.code} className="bg-[#070D26] text-white">
                      {f.code} (+{formatIndianCurrency(nextBidAmount)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            /* Idle Stage Three-Stage Set Controls */
            (() => {
              const activePoolPlayers =
                room?.poolMode === 'SHORTLISTED'
                  ? (room?.allPlayers || []).filter((p) => !!p.isShortlisted)
                  : room?.allPlayers || [];
              const orderedSets =
                room?.orderedSets && room.orderedSets.length > 0
                  ? room.orderedSets
                  : getOrderedSetsForPool(activePoolPlayers);
              const setIdx = Math.max(
                0,
                Math.min(room?.currentSetIndex ?? 0, Math.max(0, orderedSets.length - 1))
              );
              const activeSet = orderedSets[setIdx] || null;
              const nextSet = setIdx + 1 < orderedSets.length ? orderedSets[setIdx + 1] : null;
              const auctionPhase =
                room?.phase === 'COMPLETED'
                  ? 'AUCTION_COMPLETE'
                  : room?.auctionPhase || 'PRE_START';

              return (
                <div className="flex items-center gap-2">
                  {auctionPhase === 'PRE_START' ? (
                    <button
                      onClick={async () => {
                        if (onOpenStartModeModal) {
                          onOpenStartModeModal();
                          return;
                        }
                        setIsDrawing(true);
                        try {
                          await startAuction({ poolMode: room?.poolMode || 'FULL' });
                        } finally {
                          setIsDrawing(false);
                        }
                      }}
                      disabled={isDrawing || !activeSet}
                      className="ipl-slant ipl-gold-gradient hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm py-2.5 px-6 flex items-center gap-2 shadow-lg shadow-amber-500/25 transition transform hover:scale-105 cursor-pointer uppercase tracking-wider disabled:opacity-40"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {isDrawing
                          ? 'Starting...'
                          : activeSet
                          ? `START AUCTION — SET ${activeSet.setNo} (${activeSet.setCode})`
                          : 'START AUCTION'}
                      </span>
                    </button>
                  ) : auctionPhase === 'SET_COMPLETE' && nextSet ? (
                    <button
                      onClick={async () => {
                        setIsDrawing(true);
                        try {
                          await startNextSet();
                        } finally {
                          setIsDrawing(false);
                        }
                      }}
                      disabled={isDrawing}
                      className="ipl-slant bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm py-2.5 px-6 flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition transform hover:scale-105 cursor-pointer uppercase tracking-wider disabled:opacity-40"
                    >
                      <ArrowRight className="w-4 h-4" />
                      <span>
                        {isDrawing
                          ? `Opening Set ${nextSet.setNo}...`
                          : `START NEXT SET → SET ${nextSet.setNo} (${nextSet.setCode})`}
                      </span>
                    </button>
                  ) : auctionPhase === 'AUCTION_COMPLETE' ? (
                    <button
                      onClick={() => onConcludeAuction?.()}
                      disabled={room?.phase === 'COMPLETED'}
                      className="ipl-slant ipl-gold-gradient hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm py-2.5 px-6 flex items-center gap-2 shadow-lg shadow-amber-500/25 transition transform hover:scale-105 cursor-pointer uppercase tracking-wider disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {room?.phase === 'COMPLETED' ? 'Auction Concluded' : 'Conclude & Save Auction'}
                      </span>
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        setIsDrawing(true);
                        try {
                          await nominateNext({ mode: 'RANDOM' });
                        } finally {
                          setIsDrawing(false);
                        }
                      }}
                      disabled={isDrawing || room?.phase === 'COMPLETED'}
                      className="ipl-slant ipl-gold-gradient hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm py-2.5 px-6 flex items-center gap-2 shadow-lg shadow-amber-500/25 transition transform hover:scale-105 cursor-pointer uppercase tracking-wider disabled:opacity-40"
                    >
                      <Dice5 className="w-4 h-4" />
                      <span>
                        {isDrawing
                          ? 'Drawing...'
                          : activeSet
                          ? `DRAW NEXT PLAYER (${activeSet.setCode})`
                          : 'DRAW NEXT PLAYER'}
                      </span>
                    </button>
                  )}

                  {auctionPhase === 'IN_SET' && (
                    <button
                      onClick={() => togglePauseAuction()}
                      className={`text-xs font-bold py-2.5 px-3 rounded-xl flex items-center gap-1.5 transition cursor-pointer border uppercase tracking-wider ${
                        room?.isAuctionPaused
                          ? 'ipl-gold-gradient text-slate-950 border-amber-400 animate-pulse font-black'
                          : 'bg-[#070D26] text-slate-300 border-white/15 hover:bg-[#0E1A4A]'
                      }`}
                    >
                      {room?.isAuctionPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                      <span className="hidden sm:inline">{room?.isAuctionPaused ? 'Resume' : 'Pause'}</span>
                    </button>
                  )}
                </div>
              );
            })()
          )
        ) : (
          /* PARTICIPANT MANUAL VOICE BIDDING SUITE (RAISE HAND <-> LOWER HAND) */
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Remaining Purse Pill */}
            {myTeamState && userFranchise && (
              <div className="hidden md:flex flex-col text-right pr-3 border-r border-white/10">
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">{userFranchise.code} Purse</span>
                <span className="text-sm font-black text-emerald-400 font-mono tabular-nums">
                  {formatIndianCurrency(myTeamState.remainingPurse)}
                </span>
              </div>
            )}

            {/* Hand Raise / Lower Hand / Battlefield Out Button */}
            {franchiseCode ? (
              <button
                type="button"
                onClick={handleToggleHand}
                disabled={handBusy || !activePlayer || !!room?.isAuctionPaused}
                className={`ipl-slant font-black text-xs sm:text-sm py-2.5 px-6 sm:px-8 flex items-center gap-2 shadow-xl transition transform cursor-pointer uppercase tracking-wider disabled:opacity-45 disabled:cursor-not-allowed ${
                  isTeamInBattlefield
                    ? 'bg-rose-600 hover:bg-rose-500 text-white ring-2 ring-rose-300 shadow-rose-500/40'
                    : isTeamInQueue
                    ? 'ipl-gold-gradient text-slate-950 ring-2 ring-amber-300 shadow-amber-500/40 scale-[1.03]'
                    : 'bg-[#070D26] hover:bg-[#0E1A4A] text-amber-300 border border-amber-500/50 hover:scale-[1.02]'
                }`}
                title={
                  isTeamInBattlefield
                    ? 'Click to bow out of the active Battlefield'
                    : isTeamInQueue
                    ? 'Click to lower your hand and leave the queue'
                    : 'Raise hand to enter the incremental voice bidding queue'
                }
              >
                {isTeamInBattlefield ? (
                  <>
                    <Swords className="w-4 h-4" />
                    <span>IN BATTLEFIELD • DROP OUT</span>
                  </>
                ) : isTeamInQueue ? (
                  <>
                    <span className="text-base">✋</span>
                    <span>
                      LOWER HAND {myQueueIndex !== -1 ? `(#${myQueueIndex + 1})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-base">✋</span>
                    <span>RAISE HAND</span>
                  </>
                )}
              </button>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-[#050922] border border-white/10 text-xs text-slate-300 uppercase tracking-wider">
                {room?.auctionPhase === 'PRE_START'
                  ? 'Waiting for Auctioneer to Start Auction'
                  : 'Spectator Mode • Watching Live Stage'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT GROUP: Drawers (Huddle, Teams & Purses, Chat) */}
      <div className="flex items-center gap-2 font-display">
        {/* Huddle Drawer Toggle Button (Only for franchise team members) */}
        {!isAuctioneer && role === 'TEAM_MEMBER' && franchiseCode && (
          <button
            onClick={() => setIsHuddleDrawerOpen(!isHuddleDrawerOpen)}
            className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border cursor-pointer uppercase tracking-wider ${
              isHuddleDrawerOpen
                ? 'bg-blue-600 text-white border-blue-400 shadow-md ring-1 ring-blue-400'
                : 'bg-[#050922] hover:bg-[#0E1A4A] text-slate-300 border-white/10'
            }`}
            title="Toggle Franchise Team Huddle Panel"
          >
            <Users className="w-4 h-4 text-blue-400" />
            <span className="hidden md:inline">Huddle</span>
          </button>
        )}

        {/* Teams & Purses Toggle Button */}
        <button
          data-tour="teams-drawer-btn"
          onClick={() => setIsTeamsDrawerOpen(!isTeamsDrawerOpen)}
          className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border cursor-pointer uppercase tracking-wider ${
            isTeamsDrawerOpen
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow'
              : 'bg-[#050922] hover:bg-[#0E1A4A] text-slate-300 border-white/10'
          }`}
          title="Toggle Teams & Purses Drawer"
        >
          <Shield className="w-4 h-4 text-amber-400" />
          <span className="hidden md:inline">Teams</span>
        </button>

        {/* Chat Drawer Toggle Button */}
        <button
          data-tour="chat-drawer-btn"
          onClick={() => {
            const nextState = !isChatDrawerOpen;
            setIsChatDrawerOpen(nextState);
            if (nextState) resetUnreadChat();
          }}
          className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border relative cursor-pointer uppercase tracking-wider ${
            isChatDrawerOpen
              ? 'bg-blue-500/20 text-blue-300 border-blue-500/50 shadow'
              : 'bg-[#050922] hover:bg-[#0E1A4A] text-slate-300 border-white/10'
          }`}
          title="Toggle Live Comms & Team Chat"
        >
          <MessageSquare className="w-4 h-4 text-blue-400" />
          <span className="hidden md:inline">Chat</span>

          {totalUnread > 0 && !isChatDrawerOpen && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center animate-pulse">
              {totalUnread}
            </span>
          )}
        </button>
      </div>
    </footer>
  );
};
