'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Trophy,
  ChevronRight,
  ChevronLeft,
  X,
  Compass,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';

export type TourRole = 'AUCTIONEER' | 'TEAM' | 'SPECTATOR';

export interface TourStep {
  target: string; // matches data-tour attribute value
  title: string;
  description: string;
  badge?: string;
}

interface ArenaTourProps {
  role: TourRole;
  isOpen: boolean;
  onClose: () => void;
  franchiseCode?: string | null;
}

const TOUR_STEPS_BY_ROLE: Record<TourRole, TourStep[]> = {
  TEAM: [
    {
      target: 'stage',
      title: 'Player on the Block',
      description:
        'Left column shows the live player card, base price, current highest bid, and leading franchise.',
      badge: 'LEFT STAGE',
    },
    {
      target: 'battlefield',
      title: 'Voice Queue & Battlefield',
      description:
        'Click Raise Hand to enter the ordered queue (#1, #2, #3...). Top 2 contenders enter the 1v1 Voice Battlefield!',
      badge: 'VOICE BIDDING ARENA',
    },
    {
      target: 'team-grid',
      title: '10 Franchise Hover Cards',
      description:
        'Right column displays all 10 teams. Hover any team to see participants; green borders light up whenever a team speaks!',
      badge: '10 FRANCHISE GRID',
    },
    {
      target: 'primary-action',
      title: 'Raise / Lower Hand Control',
      description:
        'Raise Hand adds your team to the atomic sequence queue; click Lower Hand anytime to step out.',
      badge: 'FRANCHISE BIDDING',
    },
    {
      target: 'comms-dock',
      title: 'Voice Routing & Camera',
      description:
        'Switch between Muted, private Team Huddle, and Main Floor to speak to the Auctioneer.',
      badge: 'LIVE VOICE & VIDEO',
    },
    {
      target: 'chat-drawer-btn',
      title: 'Private Huddle & Global Chat',
      description:
        'Coordinate bids secretly in your Team Chat or message the whole room in Global Chat.',
      badge: 'ROOM & TEAM CHAT',
    },
  ],
  AUCTIONEER: [
    {
      target: 'team-pins-btn',
      title: 'Share Franchise Access Codes',
      description:
        "Copy and send each franchise's locked Team PIN or invite link so owners join directly into their team.",
      badge: 'ACCESS SECURITY',
    },
    {
      target: 'stage',
      title: 'Player Broadcast Stage',
      description:
        'Filter by player pool and nominate players onto the left stage.',
      badge: 'STAGE CONTROLS',
    },
    {
      target: 'battlefield',
      title: 'Battlefield Voice Bidding',
      description:
        'Launch the top 2 hand-raised teams into 1v1 voice battle, log verbal bids quickly, and auto-promote when a team drops out.',
      badge: '1v1 BATTLEFIELD',
    },
    {
      target: 'team-grid',
      title: '10 Franchise Purse Monitor',
      description:
        'Track all 10 purses and squad sizes at a glance, hover for participants, and see live green active-speaker rings.',
      badge: '10 FRANCHISE GRID',
    },
    {
      target: 'primary-action',
      title: 'Auctioneer Hammer Controls',
      description:
        'Nominate, Pause, Reset Bid, or drop the gavel with Hammer SOLD / UNSOLD.',
      badge: 'TACTICAL GAVEL',
    },
    {
      target: 'chat-drawer-btn',
      title: 'Global Floor Chat',
      description:
        'Send announcements to all franchises during the live auction.',
      badge: 'OFFICIAL ANNOUNCEMENTS',
    },
  ],
  SPECTATOR: [
    {
      target: 'stage',
      title: 'Live Auction Broadcast',
      description:
        'Follow every player nomination, live bid war, and hammer drop in real time on the left stage.',
      badge: 'LIVE STAGE',
    },
    {
      target: 'battlefield',
      title: 'Voice Queue & Battlefield',
      description:
        'Watch the ordered hand-raise queue and 1v1 Battlefield battles unfold live.',
      badge: 'VOICE BATTLEFIELD',
    },
    {
      target: 'team-grid',
      title: 'Franchise Purses & Speakers',
      description:
        'Hover any of the 10 team cards to see team representatives or click to view rosters.',
      badge: '10 TEAM CARDS',
    },
    {
      target: 'chat-drawer-btn',
      title: 'Global Room Chat',
      description:
        'Chat live with spectators and participants on the global floor.',
      badge: 'FLOOR CHAT',
    },
  ],
};

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const ArenaTour: React.FC<ArenaTourProps> = ({
  role,
  isOpen,
  onClose,
  franchiseCode,
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [isTargetVisible, setIsTargetVisible] = useState(false);

  const steps = useMemo(() => {
    return TOUR_STEPS_BY_ROLE[role] || TOUR_STEPS_BY_ROLE.SPECTATOR;
  }, [role]);

  const currentStep = steps[currentStepIndex] || steps[0];

  // Reset to step 0 whenever tour is opened
  useEffect(() => {
    if (isOpen) {
      setCurrentStepIndex(0);
    }
  }, [isOpen]);

  // Handle Complete or Skip
  const handleCompleteOrSkip = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`ipl_arena_tour_seen_${role}`, 'true');
      } catch {}
    }
    onClose();
  }, [role, onClose]);

  // Locate and measure the target DOM element
  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep) return;

    const selector = `[data-tour="${currentStep.target}"]`;
    const element = document.querySelector(selector);

    if (element) {
      const rect = element.getBoundingClientRect();
      const padding = 6;
      setTargetRect({
        top: Math.max(0, rect.top - padding),
        left: Math.max(0, rect.left - padding),
        width: rect.width + padding * 2,
        height: rect.height + padding * 2,
      });
      setIsTargetVisible(true);
    } else {
      setTargetRect(null);
      setIsTargetVisible(false);
    }
  }, [isOpen, currentStep]);

  // Recalculate on step change, resize, and scroll
  useEffect(() => {
    if (!isOpen) return;

    measureTarget();

    // Small delay to allow any drawer or stage re-renders to settle
    const timer = setTimeout(measureTarget, 100);

    const handleResizeOrScroll = () => {
      measureTarget();
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [isOpen, currentStepIndex, measureTarget]);

  // Keyboard navigation: Escape to skip, ArrowRight/Enter to advance, ArrowLeft to go back
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCompleteOrSkip();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (currentStepIndex < steps.length - 1) {
          setCurrentStepIndex((prev) => prev + 1);
        } else {
          handleCompleteOrSkip();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentStepIndex > 0) {
          setCurrentStepIndex((prev) => prev - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentStepIndex, steps.length, handleCompleteOrSkip]);

  if (!isOpen) return null;

  // Compute Tooltip Card Position with collision avoidance
  const cardWidth = 380;
  const estimatedCardHeight = 220;
  const margin = 14;

  let cardStyle: React.CSSProperties = {
    position: 'fixed',
    width: `min(${cardWidth}px, calc(100vw - 32px))`,
    zIndex: 100,
  };

  if (targetRect && isTargetVisible) {
    // Horizontal center on target, clamped within viewport
    const idealLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    const maxLeft = typeof window !== 'undefined' ? window.innerWidth - cardWidth - 16 : 800;
    const clampedLeft = Math.max(16, Math.min(maxLeft, idealLeft));

    // Vertical placement logic: prefer placing above if near bottom (e.g. bottom docks)
    const windowH = typeof window !== 'undefined' ? window.innerHeight : 900;
    const spaceBelow = windowH - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    if (spaceBelow < estimatedCardHeight + margin && spaceAbove >= estimatedCardHeight + margin) {
      // Place above target
      cardStyle.top = `${Math.max(12, targetRect.top - estimatedCardHeight - margin)}px`;
      cardStyle.left = `${clampedLeft}px`;
    } else if (spaceBelow >= estimatedCardHeight + margin) {
      // Place below target
      cardStyle.top = `${targetRect.top + targetRect.height + margin}px`;
      cardStyle.left = `${clampedLeft}px`;
    } else {
      // Fallback: place in view center
      cardStyle.top = '50%';
      cardStyle.left = '50%';
      cardStyle.transform = 'translate(-50%, -50%)';
    }
  } else {
    // Dead center modal fallback if target element is hidden
    cardStyle.top = '50%';
    cardStyle.left = '50%';
    cardStyle.transform = 'translate(-50%, -50%)';
  }

  const roleBadgeText =
    role === 'AUCTIONEER'
      ? 'AUCTIONEER TOUR'
      : role === 'TEAM'
      ? `${franchiseCode ? franchiseCode + ' • ' : ''}TEAM TOUR`
      : 'SPECTATOR TOUR';

  const isLastStep = currentStepIndex === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[90] overflow-hidden select-none animate-in fade-in duration-200">
      {/* 1. Backdrop Spotlight / Cutout */}
      {targetRect && isTargetVisible ? (
        <div
          className="fixed pointer-events-none transition-all duration-300 ease-out z-[92] rounded-xl"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            boxShadow:
              '0 0 0 9999px rgba(5, 9, 34, 0.85), 0 0 24px rgba(250, 204, 21, 0.55)',
            border: '2px solid #FACC15',
          }}
        >
          {/* Stadium Corner Notches */}
          <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-amber-300" />
          <div className="absolute -top-1 -right-1 w-3 h-3 border-t-2 border-r-2 border-amber-300" />
          <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b-2 border-l-2 border-amber-300" />
          <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-amber-300" />

          {/* Subtle gold beacon dot */}
          <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-400 text-slate-950 font-display font-black text-[9px] px-2 py-0.5 rounded uppercase tracking-wider shadow">
            SPOTLIGHT
          </div>
        </div>
      ) : (
        <div className="fixed inset-0 bg-[#050922]/85 backdrop-blur-sm z-[92] pointer-events-none" />
      )}

      {/* Click-through preventer backdrop */}
      <div
        className="fixed inset-0 z-[94] pointer-events-auto"
        onClick={(e) => {
          e.stopPropagation();
        }}
      />

      {/* 2. Floating TATA IPL Broadcast Tour Card */}
      <div
        style={cardStyle}
        className="z-[99] bg-[#091136]/95 border-2 border-amber-500/50 backdrop-blur-2xl rounded-2xl shadow-[0_16px_50px_rgba(0,0,0,0.85)] p-5 text-white transition-all duration-300 pointer-events-auto"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <span className="ipl-slant px-2.5 py-0.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-display font-black text-[10px] tracking-wider uppercase shadow">
              {roleBadgeText}
            </span>
            <span className="text-[11px] font-mono text-amber-300 font-bold tabular-nums">
              STEP {currentStepIndex + 1} OF {steps.length}
            </span>
          </div>

          <button
            onClick={handleCompleteOrSkip}
            className="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            title="Skip Tour (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Badge & Title */}
        {currentStep.badge && (
          <div className="flex items-center gap-1.5 text-[10px] font-display font-black text-amber-400 uppercase tracking-widest mb-1">
            <Compass className="w-3.5 h-3.5 text-amber-400 animate-spin-slow" />
            <span>{currentStep.badge}</span>
          </div>
        )}

        <h3 className="font-display font-black text-lg text-white uppercase tracking-wide leading-tight mb-2">
          {currentStep.title}
        </h3>

        <p className="text-xs sm:text-sm text-slate-300 font-sans leading-relaxed mb-5">
          {currentStep.description}
        </p>

        {/* Footer Navigation Bar */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          {/* Left: Skip Tour Link */}
          <button
            onClick={handleCompleteOrSkip}
            className="text-xs font-display font-bold text-slate-400 hover:text-amber-300 transition cursor-pointer uppercase tracking-wider"
          >
            Skip Tour
          </button>

          {/* Center: Step Dots */}
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentStepIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === currentStepIndex
                    ? 'w-5 bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.6)]'
                    : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
                title={`Go to step ${idx + 1}`}
              />
            ))}
          </div>

          {/* Right: Back & Next / Finish */}
          <div className="flex items-center gap-2">
            {currentStepIndex > 0 && (
              <button
                onClick={() => setCurrentStepIndex((prev) => prev - 1)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 text-xs font-display font-bold border border-white/10 transition flex items-center gap-1 cursor-pointer uppercase tracking-wider"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}

            <button
              onClick={() => {
                if (isLastStep) {
                  handleCompleteOrSkip();
                } else {
                  setCurrentStepIndex((prev) => prev + 1);
                }
              }}
              className="px-3.5 py-1.5 rounded-xl ipl-gold-gradient hover:brightness-110 text-slate-950 font-display font-black text-xs transition shadow-lg shadow-amber-500/20 flex items-center gap-1 cursor-pointer uppercase tracking-wider"
            >
              <span>{isLastStep ? 'Finish' : 'Next'}</span>
              {isLastStep ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-950" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-950" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
