'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  Star,
  Layers,
  ChevronDown,
  ChevronRight,
  Plane,
  CheckCircle2,
} from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { AuctionPoolMode, Player, PlayerRole } from '@/types/auction';
import {
  formatSetLabel,
  normalizeSetCode,
  resolveSetMetadata,
  writeLocalShortlistKeys,
} from '@/lib/setUtils';

interface AuctionPoolDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  players?: Player[];
  activePlayerId?: string | null;
  poolMode?: AuctionPoolMode;
  canManageShortlist?: boolean;
  onToggleShortlist?: (options: {
    playerId?: string;
    setCode?: string;
    shortlisted?: boolean;
  }) => Promise<{ success?: boolean; error?: string } | void> | void;
}

const ROLE_FILTERS: Array<'ALL' | PlayerRole> = ['ALL', 'BAT', 'WK', 'AR', 'BOWL'];

export const AuctionPoolDrawer: React.FC<AuctionPoolDrawerProps> = ({
  isOpen,
  onClose,
  players: propPlayers,
  activePlayerId: propActivePlayerId,
  poolMode: propPoolMode,
  canManageShortlist: propCanManage,
  onToggleShortlist,
}) => {
  const { room, userId, isHost, toggleShortlist } = useAuctionStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [shortlistedOnly, setShortlistedOnly] = useState(false);
  const [collapsedSets, setCollapsedSets] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canManageShortlist =
    typeof propCanManage === 'boolean'
      ? propCanManage
      : !!userId && (room?.auctioneerId === userId || room?.hostId === userId || isHost);

  const allPlayers = propPlayers ?? room?.allPlayers ?? [];
  const activePlayerId = propActivePlayerId !== undefined ? propActivePlayerId : room?.activePlayer?.id;
  const effectivePoolMode = propPoolMode ?? room?.poolMode;

  const summary = useMemo(() => {
    const totalUploaded = allPlayers.length;
    const shortlisted = allPlayers.filter((p) => !!p.isShortlisted).length;
    const remaining = allPlayers.filter(
      (p) => p.status === 'UPCOMING' || p.status === 'SKIPPED' || p.status === 'NOMINATED'
    ).length;
    return { totalUploaded, shortlisted, remaining };
  }, [allPlayers]);

  const groupedSets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = allPlayers.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (shortlistedOnly && !p.isShortlisted) return false;
      if (q) {
        const pCode = normalizeSetCode(p.setCode || p.set).toLowerCase();
        const matches =
          p.name.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          pCode.includes(q);
        if (!matches) return false;
      }
      return true;
    });

    const groups = new Map<
      string,
      { setNo: number; setCode: string; label: string; players: Player[] }
    >();

    filtered.forEach((p, idx) => {
      const resolved = resolveSetMetadata(p.setCode || p.set, p.setNo, idx + 1);
      const setNo = p.setNo && p.setNo > 0 ? p.setNo : resolved.setNo;
      const setCode = resolved.setCode;
      if (!groups.has(setCode)) {
        groups.set(setCode, {
          setNo,
          setCode,
          label: formatSetLabel(setCode),
          players: [],
        });
      }
      groups.get(setCode)!.players.push(p);
    });

    return Array.from(groups.values()).sort((a, b) => a.setNo - b.setNo);
  }, [allPlayers, searchQuery, roleFilter, shortlistedOnly]);

  if (!isOpen) return null;

  const toggleCollapse = (setCode: string) => {
    setCollapsedSets((prev) => ({ ...prev, [setCode]: !prev[setCode] }));
  };

  const handleTogglePlayerStar = async (player: Player) => {
    if (!canManageShortlist || busyKey) return;
    setBusyKey(player.id);
    setNotice(null);
    try {
      if (onToggleShortlist) {
        const res = await onToggleShortlist({
          playerId: player.id,
          shortlisted: !player.isShortlisted,
        });
        if (res && res.success === false && res.error) {
          setNotice(res.error);
        }
      } else {
        const res = await toggleShortlist({ playerId: player.id });
        if (!res.success && res.error) {
          setNotice(res.error);
        } else {
          const nextList = allPlayers.map((p) =>
            p.id === player.id ? { ...p, isShortlisted: !p.isShortlisted } : p
          );
          writeLocalShortlistKeys(nextList);
          fetch('/api/global/shortlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              updates: [{ name: player.name, isShortlisted: !player.isShortlisted }],
            }),
          }).catch(() => {});
        }
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkSetStar = async (setCode: string, shortlisted: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canManageShortlist || busyKey) return;
    setBusyKey(`set_${setCode}`);
    setNotice(null);
    try {
      if (onToggleShortlist) {
        const res = await onToggleShortlist({ setCode, shortlisted });
        if (res && res.success === false && res.error) {
          setNotice(res.error);
        }
      } else {
        const res = await toggleShortlist({ setCode, shortlisted });
        if (!res.success && res.error) {
          setNotice(res.error);
        } else {
          const targetCode = normalizeSetCode(setCode);
          const nextList = allPlayers.map((p) =>
            normalizeSetCode(p.setCode || p.set) === targetCode
              ? { ...p, isShortlisted: shortlisted }
              : p
          );
          writeLocalShortlistKeys(nextList);
          fetch('/api/global/shortlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              updates: [{ setCode: targetCode, isShortlisted: shortlisted }],
            }),
          }).catch(() => {});
        }
      }
    } finally {
      setBusyKey(null);
    }
  };

  const statusBadge = (player: Player) => {
    const isActive = activePlayerId === player.id;
    if (isActive || player.status === 'NOMINATED') {
      return (
        <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider animate-pulse">
          ON BLOCK
        </span>
      );
    }
    if (player.status === 'SOLD') {
      return (
        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold text-[10px] uppercase tracking-wider">
          SOLD {player.soldTo ? `(${player.soldTo})` : ''}
        </span>
      );
    }
    if (player.status === 'UNSOLD') {
      return (
        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold text-[10px] uppercase tracking-wider">
          UNSOLD
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-bold text-[10px] uppercase tracking-wider">
        UPCOMING
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-[#070D26] border-l border-amber-500/30 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-4 bg-[#091136] border-b border-amber-500/30 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              <h2 className="text-base font-display font-black text-white uppercase tracking-wider">
                Auction Pool Catalog
              </h2>
              {effectivePoolMode === 'SHORTLISTED' && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                  Shortlisted Mode
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Organized strictly from Set 1 (BA1) through Set 39 (UAL9).
              {canManageShortlist ? ' Star players to build your Shortlist queue.' : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Counters */}
        <div className="px-4 py-2.5 bg-[#050922] border-b border-white/10 flex flex-wrap items-center gap-2 text-xs font-display">
          <span className="bg-[#0B143D] border border-white/10 text-slate-200 px-3 py-1 rounded-lg font-bold">
            Total Uploaded: <strong className="text-white tabular-nums">{summary.totalUploaded}</strong>
          </span>
          <span className="bg-amber-500/15 border border-amber-500/40 text-amber-300 px-3 py-1 rounded-lg font-bold flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            Shortlisted: <strong className="text-white tabular-nums">{summary.shortlisted}</strong>
          </span>
          <span className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-3 py-1 rounded-lg font-bold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Remaining: <strong className="text-white tabular-nums">{summary.remaining}</strong>
          </span>
        </div>

        {/* Search & Filters */}
        <div className="p-3 bg-[#081031] border-b border-white/10 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player name, country, or set code (e.g. BA1, AL1)..."
                className="w-full bg-[#050922] border border-white/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="button"
              onClick={() => setShortlistedOnly((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 ${
                shortlistedOnly
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                  : 'bg-[#050922] text-amber-300 border-amber-500/30 hover:bg-[#0D1847]'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${shortlistedOnly ? 'fill-slate-950' : 'fill-amber-400 text-amber-400'}`} />
              <span>Shortlisted Only ({summary.shortlisted})</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {ROLE_FILTERS.map((rf) => (
                <button
                  key={rf}
                  type="button"
                  onClick={() => setRoleFilter(rf)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-display font-bold uppercase tracking-wider border transition cursor-pointer ${
                    roleFilter === rf
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-[#050922] text-slate-300 border-white/10 hover:border-amber-500/40'
                  }`}
                >
                  {rf}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-400">
              {groupedSets.length} Set{groupedSets.length === 1 ? '' : 's'} shown
            </span>
          </div>

          {notice && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-300 text-xs">
              {notice}
            </div>
          )}
        </div>

        {/* Grouped Sets List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {groupedSets.length === 0 ? (
            <div className="text-center py-14 text-slate-400 text-xs">
              No players match the current search or filter settings.
            </div>
          ) : (
            groupedSets.map((group) => {
              const isCollapsed = !!collapsedSets[group.setCode];
              const setShortlistedCount = group.players.filter((p) => !!p.isShortlisted).length;
              const setAllStarred =
                group.players.length > 0 && setShortlistedCount === group.players.length;
              const setRemaining = group.players.filter(
                (p) => p.status !== 'SOLD' && p.status !== 'UNSOLD'
              ).length;

              return (
                <div
                  key={group.setCode}
                  className="bg-[#0B143D]/70 border border-white/10 rounded-xl overflow-hidden"
                >
                  {/* Set Header */}
                  <div
                    onClick={() => toggleCollapse(group.setCode)}
                    className="w-full px-3 py-2 bg-[#0E1A4E] border-b border-white/10 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#132263] transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-display font-black text-[11px] uppercase tracking-wider shrink-0">
                        Set {group.setNo} ({group.setCode})
                      </span>
                      <span className="text-xs font-bold text-slate-200 truncate">
                        {group.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                        {setRemaining}/{group.players.length} left
                      </span>
                      {canManageShortlist && (
                        <button
                          type="button"
                          onClick={(e) => handleBulkSetStar(group.setCode, !setAllStarred, e)}
                          disabled={busyKey === `set_${group.setCode}`}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                            setAllStarred
                              ? 'bg-amber-500/20 text-amber-300 border-amber-400/50 hover:bg-rose-950/60 hover:text-rose-300'
                              : 'bg-slate-900 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                          }`}
                          title={setAllStarred ? 'Clear all stars in set' : 'Star entire set'}
                        >
                          <Star className={`w-3 h-3 ${setShortlistedCount > 0 ? 'fill-amber-400 text-amber-400' : ''}`} />
                          <span>{setAllStarred ? 'Clear Set' : 'Star Set'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Player Rows */}
                  {!isCollapsed && (
                    <div className="divide-y divide-white/5">
                      {group.players.map((player) => {
                        const isStarred = !!player.isShortlisted;
                        const pCode = normalizeSetCode(player.setCode || player.set);

                        return (
                          <div
                            key={player.id}
                            className={`px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.03] transition ${
                              isStarred ? 'bg-amber-500/[0.06]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="px-1.5 py-0.5 rounded bg-[#050922] border border-amber-500/30 text-amber-300 font-mono font-bold text-[10px] shrink-0">
                                {pCode}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{player.name}</span>
                                  {player.isOverseas && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-bold uppercase shrink-0"
                                      title="Overseas Player"
                                    >
                                      <Plane className="w-2.5 h-2.5" />
                                      OS
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                  <span className="text-amber-300/90 font-semibold">{player.role}</span>
                                  <span>•</span>
                                  <span className="truncate">{player.country}</span>
                                  {player.cappedStatus && (
                                    <>
                                      <span>•</span>
                                      <span>{player.cappedStatus}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-emerald-400 text-[11px] tabular-nums">
                                ₹{player.basePrice} L
                              </span>
                              {statusBadge(player)}

                              {canManageShortlist ? (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePlayerStar(player)}
                                  disabled={busyKey === player.id}
                                  className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                    isStarred
                                      ? 'bg-amber-500/20 border-amber-400 text-amber-400 hover:bg-amber-500/30 shadow-sm shadow-amber-500/20'
                                      : 'bg-[#050922] border-white/10 text-slate-500 hover:text-amber-300 hover:border-amber-500/40'
                                  }`}
                                  title={isStarred ? 'Remove from Shortlist' : 'Add to Shortlist'}
                                >
                                  <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
                                </button>
                              ) : isStarred ? (
                                <span
                                  className="p-1 text-amber-400"
                                  title="Shortlisted by Host"
                                >
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
