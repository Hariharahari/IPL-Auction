'use client';

import React, { useState, useMemo } from 'react';
import { Shield, Crown, Users, Sparkles, Gavel } from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { FRANCHISES, FRANCHISE_LIST } from '@/data/franchises';
import { FranchiseCode, RoomUser } from '@/types/auction';
import { formatIndianCurrency } from '@/lib/utils';
import { FranchiseLogo } from '@/components/common/FranchiseLogo';
import { AudioEqualizer } from '@/components/common/AudioEqualizer';
import { SquadDrawer } from './SquadDrawer';

interface FranchiseGridPanelProps {
  speakingFranchises: Set<FranchiseCode>;
  activeSpeakerIds: string[];
}

interface HoveredCardInfo {
  code: FranchiseCode;
  rect: DOMRect;
}

export const FranchiseGridPanel: React.FC<FranchiseGridPanelProps> = ({
  speakingFranchises,
  activeSpeakerIds,
}) => {
  const { room } = useAuctionStore();
  const [selectedFranchise, setSelectedFranchise] = useState<FranchiseCode | null>(null);
  const [hoveredCard, setHoveredCard] = useState<HoveredCardInfo | null>(null);

  const highestBidderTeam = room?.highestBidderTeam;

  // Group all participants assigned to each franchise
  const participantsByTeam = useMemo(() => {
    const map: Record<FranchiseCode, RoomUser[]> = {
      CSK: [],
      MI: [],
      RCB: [],
      KKR: [],
      SRH: [],
      RR: [],
      DC: [],
      PBKS: [],
      GT: [],
      LSG: [],
    };
    if (!room?.users) return map;
    Object.values(room.users).forEach((u) => {
      if (u.franchiseCode && map[u.franchiseCode]) {
        map[u.franchiseCode].push(u);
      }
    });
    return map;
  }, [room?.users]);

  if (!room) return null;

  const selectedTeamState = selectedFranchise ? room.teams[selectedFranchise] : null;
  const hoveredParticipants = hoveredCard ? participantsByTeam[hoveredCard.code] || [] : [];
  const hoveredFranchise = hoveredCard ? FRANCHISES[hoveredCard.code] : null;

  // Compute safe fixed popover coordinates (placed to the left of the hovered box on desktop, clamped safely)
  let popoverStyle: React.CSSProperties | undefined;
  if (hoveredCard && typeof window !== 'undefined') {
    const popoverWidth = 230;
    const estimatedHeight = Math.min(220, 68 + Math.max(1, hoveredParticipants.length) * 30);
    const placeLeft = hoveredCard.rect.left - popoverWidth - 10;
    const safeLeft =
      placeLeft >= 12
        ? placeLeft
        : Math.min(window.innerWidth - popoverWidth - 12, hoveredCard.rect.right + 10);
    const idealTop = hoveredCard.rect.top + hoveredCard.rect.height / 2 - estimatedHeight / 2;
    const safeTop = Math.max(64, Math.min(window.innerHeight - estimatedHeight - 72, idealTop));

    popoverStyle = {
      position: 'fixed',
      left: `${safeLeft}px`,
      top: `${safeTop}px`,
      width: `${popoverWidth}px`,
      zIndex: 70,
    };
  }

  return (
    <>
      <div className="h-full bg-[#080F32]/90 border border-amber-500/30 rounded-2xl p-3 flex flex-col gap-2.5 shadow-2xl backdrop-blur-xl overflow-hidden">
        {/* Compact Broadcast Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-400" />
            <h3 className="font-display font-black text-xs sm:text-sm tracking-wider uppercase text-white">
              10 IPL Franchises
            </h3>
          </div>
          <span className="text-[10px] text-slate-400 font-sans hidden sm:inline">
            Hover for roster • Click for squad
          </span>
        </div>

        {/* Clean 2x5 Grid of 10 Franchise Boxes Only (Zero participant list clutter) */}
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-2 auto-rows-fr overflow-y-auto pr-0.5">
          {FRANCHISE_LIST.map((franchise) => {
            const team = room.teams[franchise.code];
            if (!team) return null;

            const isSpeaking = speakingFranchises.has(franchise.code);
            const isHighest = highestBidderTeam === franchise.code;

            return (
              <button
                key={franchise.code}
                type="button"
                onClick={() => setSelectedFranchise(franchise.code)}
                onMouseEnter={(e) =>
                  setHoveredCard({
                    code: franchise.code,
                    rect: e.currentTarget.getBoundingClientRect(),
                  })
                }
                onMouseMove={(e) => {
                  if (!hoveredCard || hoveredCard.code !== franchise.code) {
                    setHoveredCard({
                      code: franchise.code,
                      rect: e.currentTarget.getBoundingClientRect(),
                    });
                  }
                }}
                onMouseLeave={() => setHoveredCard(null)}
                onFocus={(e) =>
                  setHoveredCard({
                    code: franchise.code,
                    rect: e.currentTarget.getBoundingClientRect(),
                  })
                }
                onBlur={() => setHoveredCard(null)}
                className={`relative text-left rounded-xl border p-2.5 transition-all duration-200 flex flex-col justify-between overflow-hidden cursor-pointer group ${
                  isSpeaking
                    ? 'bg-emerald-950/40 border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.65)]'
                    : isHighest
                    ? 'bg-[#0C174A] border-amber-400 ring-1 ring-amber-400/70 shadow-[0_0_14px_rgba(250,204,21,0.3)]'
                    : 'bg-[#050922]/90 border-white/10 hover:border-amber-400/50 hover:bg-[#0B1545]'
                }`}
              >
                {/* Franchise Color Accent Edge Bar */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: isSpeaking ? '#34D399' : franchise.primaryColor }}
                />

                {/* Top Row: Logo + Team Code & Active Signal */}
                <div className="pl-1.5 flex items-center justify-between gap-1.5 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative shrink-0">
                      <FranchiseLogo code={franchise.code} size="sm" />
                      {isSpeaking && (
                        <span
                          className="absolute -top-1 -right-1 flex h-2.5 w-2.5"
                          title="Franchise participant speaking live"
                        >
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] border border-slate-950" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="font-display font-black text-xs sm:text-sm text-white group-hover:text-amber-300 transition block leading-none tracking-wide truncate">
                        {franchise.shortName}
                      </span>
                      <span className="text-[10px] text-slate-400 font-sans truncate block leading-tight mt-0.5">
                        {franchise.name}
                      </span>
                    </div>
                  </div>

                  {isSpeaking ? (
                    <span className="shrink-0 bg-emerald-500/20 border border-emerald-400/60 px-1.5 py-0.5 rounded flex items-center gap-1">
                      <AudioEqualizer />
                    </span>
                  ) : isHighest ? (
                    <span className="shrink-0 bg-amber-400 text-slate-950 font-display font-black text-[9px] px-1.5 py-0.5 rounded uppercase tracking-tight flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5" />
                      TOP
                    </span>
                  ) : null}
                </div>

                {/* Bottom Row: Remaining Purse & Squad Count */}
                <div className="pl-1.5 flex items-end justify-between gap-1 pt-2 mt-1 border-t border-white/5 w-full">
                  <div>
                    <span className="text-[9px] uppercase tracking-wider text-slate-400 font-display block leading-none">
                      Purse Left
                    </span>
                    <span className="font-display font-black text-sm text-emerald-400 tabular-nums leading-tight">
                      {formatIndianCurrency(team.remainingPurse)}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[9px] uppercase tracking-wider text-slate-400 font-display block leading-none">
                      Squad
                    </span>
                    <span className="font-mono font-bold text-xs text-slate-200 tabular-nums leading-tight">
                      {team.squad.length}/25
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Fixed Hover Popover: Participants Assigned to Hovered Franchise */}
      {hoveredCard && hoveredFranchise && popoverStyle && (
        <div
          style={popoverStyle}
          className="pointer-events-none bg-[#070D28]/95 border-2 border-amber-400/60 rounded-xl p-3 shadow-[0_14px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl animate-in fade-in duration-100"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <FranchiseLogo code={hoveredFranchise.code} size="xs" />
              <div className="min-w-0">
                <span className="font-display font-black text-xs text-amber-300 uppercase tracking-wider block truncate">
                  {hoveredFranchise.name}
                </span>
                <span className="text-[10px] text-slate-400 font-sans block">
                  Franchise Representatives
                </span>
              </div>
            </div>
            <span className="bg-slate-900 text-slate-300 border border-white/10 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
              {hoveredParticipants.length}
            </span>
          </div>

          {hoveredParticipants.length === 0 ? (
            <div className="py-2 text-center text-[11px] text-slate-400 italic flex items-center justify-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>No participants assigned yet</span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-hidden">
              {hoveredParticipants.map((member) => {
                const isMemberSpeaking = activeSpeakerIds.includes(member.id);
                const isMemberAuctioneer = room.auctioneerId === member.id;
                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs border ${
                      isMemberSpeaking
                        ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-200'
                        : 'bg-[#050922]/80 border-white/5 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isMemberSpeaking
                            ? 'bg-emerald-400 animate-ping'
                            : member.isOnline
                            ? 'bg-emerald-400'
                            : 'bg-slate-600'
                        }`}
                      />
                      <span className="font-semibold truncate">{member.name}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isMemberAuctioneer && (
                        <span title="Currently Holding Auctioneer Gavel">
                          <Gavel className="w-3 h-3 text-amber-400" />
                        </span>
                      )}
                      {member.teamRole === 'CAPTAIN' && (
                        <span title="Team Captain">
                          <Crown className="w-3 h-3 text-amber-400" />
                        </span>
                      )}
                      {isMemberSpeaking && <AudioEqualizer />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Squad & Playing XI Inspector Modal when a Team Box is Clicked */}
      {selectedFranchise && selectedTeamState && (
        <SquadDrawer
          franchiseCode={selectedFranchise}
          squad={selectedTeamState.squad}
          remainingPurse={selectedTeamState.remainingPurse}
          initialPurse={room.settings.initialPurse}
          onClose={() => setSelectedFranchise(null)}
        />
      )}
    </>
  );
};
