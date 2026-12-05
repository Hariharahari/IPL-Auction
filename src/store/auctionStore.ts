import { create } from 'zustand';
import {
  AuctionPoolMode,
  AuctionRoomState,
  AuctionSetInfo,
  BoughtPlayer,
  ChatMessage,
  FranchiseCode,
  MemberRole,
  Player,
  PlayerRole,
  RoomSettings,
  RoomUser,
  UserRole,
} from '@/types/auction';
import { getSocket } from '@/lib/socketClient';
import { getStoredUser } from '@/lib/utils';
import { livekitClient } from '@/lib/livekitClient';

export type MicRouting = 'MUTED' | 'TEAM' | 'MAIN';

interface AuctionStoreState {
  // Current client identity
  userId: string;
  userName: string;
  role: UserRole;
  franchiseCode: FranchiseCode | null;
  teamRole?: MemberRole;
  isHost: boolean;

  // Room state
  roomCode: string | null;
  room: AuctionRoomState | null;
  isConnected: boolean;
  hasHydratedRoom: boolean;
  hasJoinedSocket: boolean;
  connectionError: string | null;

  // Real-time chat
  messages: ChatMessage[];
  unreadTeamCount: number;
  unreadGlobalCount: number;
  activeChatTab: 'GLOBAL' | 'TEAM';
  latestIncomingMessage: ChatMessage | null;
  clearLatestIncomingMessage: () => void;
  resetUnreadChat: () => void;

  // Audio / Comms routing
  micRoute: MicRouting;
  isTeammateSpeaking: boolean;
  activeSpeakers: Set<string>;
  isCameraActive: boolean;
  activeCameras: Array<{
    userId: string;
    userName: string;
    role: string;
    franchiseCode?: FranchiseCode | null;
    isCameraActive: boolean;
  }>;
  latestSoldPlayer: {
    player: BoughtPlayer;
    winningTeam: FranchiseCode;
    finalAmount: number;
    message?: string;
  } | null;
  isHandRaised: boolean;

  // Actions
  setIdentity: (name: string) => void;
  clearLatestSoldPlayer: () => void;
  setActiveChatTab: (tab: 'GLOBAL' | 'TEAM') => void;
  setMicRoute: (route: MicRouting) => void;
  setIsTeammateSpeaking: (speaking: boolean) => void;
  setIsCameraActive: (active: boolean) => void;
  addActiveSpeaker: (identity: string) => void;
  removeActiveSpeaker: (identity: string) => void;

  // Socket action triggers
  initSocket: (roomCode: string) => void;
  resyncRoom: (roomCode: string) => Promise<void>;
  createRoom: (
    hostName: string,
    settings?: Partial<RoomSettings>
  ) => Promise<{ success: boolean; roomCode?: string; error?: string }>;
  joinRoom: (
    roomCode: string,
    userName: string,
    userEmail?: string,
    teamAccessCode?: string
  ) => Promise<{ success: boolean; error?: string }>;
  removeUser: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  toggleHandRaise: () => Promise<{ success: boolean; handRaised?: boolean; sequenceOrder?: number | null; error?: string }>;
  launchBattlefield: () => Promise<{ success: boolean; error?: string }>;
  battlefieldDropOut: (teamCode?: FranchiseCode) => Promise<{ success: boolean; error?: string }>;
  battlefieldBid: (teamCode: FranchiseCode, incrementLakhs?: number) => Promise<{ success: boolean; error?: string }>;
  closeBattlefield: () => Promise<{ success: boolean; error?: string }>;
  resetBid: () => Promise<{ success: boolean; error?: string }>;
  claimRole: (
    role: 'AUCTIONEER' | 'SPECTATOR' | 'TEAM_MEMBER',
    franchiseCode?: FranchiseCode | null
  ) => Promise<{ success: boolean; error?: string }>;
  appointTempAuctioneer: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  transferGavel: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  leaveAuction: () => Promise<{ success: boolean }>;
  setCaptain: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  enterArena: (options?: { poolMode?: AuctionPoolMode }) => Promise<{ success: boolean; error?: string }>;
  startAuction: (options?: {
    autoNominate?: boolean;
    mode?: 'RANDOM' | 'SEQUENTIAL';
    set?: string;
    poolMode?: AuctionPoolMode;
  }) => Promise<{ success: boolean; error?: string; player?: Player }>;
  toggleShortlist: (options: {
    playerId?: string;
    setCode?: string;
    shortlisted?: boolean;
  }) => Promise<{ success: boolean; error?: string; shortlistedCount?: number }>;
  setPoolMode: (poolMode: AuctionPoolMode) => Promise<{ success: boolean; error?: string }>;
  startNextSet: () => Promise<{ success: boolean; error?: string; player?: Player }>;
  endAuction: (options?: { confirmed?: boolean }) => Promise<{ success: boolean; error?: string }>;
  nominatePlayer: (playerId: string) => Promise<{ success: boolean; error?: string }>;
  nominateNext: (options?: {
    mode?: 'RANDOM' | 'SEQUENTIAL';
    set?: string;
  }) => Promise<{ success: boolean; error?: string; player?: Player }>;
  skipPlayer: (
    playerId?: string,
    options?: { autoNext?: boolean; mode?: 'RANDOM' | 'SEQUENTIAL'; set?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  placeBid: () => Promise<{ success: boolean; error?: string }>;
  hammerSold: (options?: {
    winningTeam?: FranchiseCode;
    finalPrice?: number;
  }) => Promise<{ success: boolean; error?: string }>;
  hammerUnsold: () => Promise<{ success: boolean; error?: string }>;
  pauseTimer: () => Promise<{ success: boolean; error?: string }>;
  resumeTimer: () => Promise<{ success: boolean; error?: string }>;
  togglePauseAuction: () => Promise<{ success: boolean; isPaused?: boolean; error?: string }>;
  resetTimer: (seconds?: number) => Promise<{ success: boolean; error?: string }>;
  triggerRTM: () => Promise<{ success: boolean; error?: string }>;
  resolveRTM: (exercised: boolean) => Promise<{ success: boolean; error?: string }>;
  simulateBid: (teamCode: FranchiseCode) => Promise<{ success: boolean; error?: string }>;
  uploadPlayerPool: (
    players: Array<Omit<Player, 'id' | 'status'>>,
    mode?: 'REPLACE' | 'APPEND'
  ) => Promise<{ success: boolean; count?: number; error?: string }>;
  uploadRetainedSquads: (
    retainedPlayers: Array<{
      name: string;
      team: FranchiseCode;
      role: PlayerRole;
      country: string;
      isOverseas: boolean;
      price?: number;
      imageUrl?: string;
      statsSummary?: string;
      remainingPurse?: number;
    }>,
    mode?: 'REPLACE' | 'APPEND'
  ) => Promise<{ success: boolean; count?: number; error?: string }>;
  uploadMasterExcel: (
    fileBuffer: ArrayBuffer | string,
    mode?: 'REPLACE' | 'APPEND'
  ) => Promise<{
    success: boolean;
    summary?: { pursesCount: number; retainedCount: number; poolCount: number };
    error?: string;
  }>;
  addCustomPlayer: (
    playerData: Omit<Player, 'id' | 'status' | 'isCustom'>
  ) => Promise<{ success: boolean; error?: string }>;
  sendChatMessage: (content: string, channel: 'GLOBAL' | FranchiseCode) => void;
}

export function syncConductedSessionsLocalStorage(
  room: AuctionRoomState | null | undefined,
  isCompletedExplicit?: boolean
): void {
  if (typeof window === 'undefined' || !room) return;
  const code = (room.roomCode || room.code || '').trim().toUpperCase();
  if (!code) return;

  try {
    const isRetainedStar = (p: { isRetained?: boolean; set?: string; id?: string }) =>
      p.isRetained === true || p.set === 'Retained' || p.id?.startsWith('ret_');
    const cleanSold = (room.soldHistory || []).filter((p) => !isRetainedStar(p));
    const cleanUnsold = room.unsoldHistory || [];
    const totalSpentLakhs = cleanSold.reduce((sum, p) => sum + (p.soldAmount || 0), 0);
    const isSolo = code.startsWith('SOLO') || room.hostId?.startsWith('solo_');
    const isCompleted = isCompletedExplicit || room.phase === 'COMPLETED';

    const existingRaw = localStorage.getItem('ipl_conducted_sessions') || '[]';
    let existingList: any[] = [];
    try {
      existingList = JSON.parse(existingRaw);
      if (!Array.isArray(existingList)) existingList = [];
    } catch {
      existingList = [];
    }

    const participatingTeams = Array.from(
      new Set([
        ...Object.keys(room.teams || {}),
        ...cleanSold.map((p) => p.soldTo).filter(Boolean),
      ])
    );

    const user = getStoredUser();

    const sessionSummary = {
      roomCode: code,
      mode: isSolo ? 'Solo Test' : 'Multiplayer',
      status: isCompleted ? 'Completed' : 'In Progress',
      phase: isCompleted ? 'COMPLETED' : room.phase,
      soldCount: cleanSold.length,
      unsoldCount: cleanUnsold.length,
      totalAuctioned: cleanSold.length + cleanUnsold.length,
      totalSpentLakhs,
      totalPlayers: room.allPlayers?.length || cleanSold.length + cleanUnsold.length,
      participatingTeams: participatingTeams.length > 0 ? participatingTeams : ['CSK', 'MI', 'RCB', 'KKR', 'SRH'],
      lastActionMessage: room.lastActionMessage || 'Live auction active',
      updatedAt: Date.now(),
      createdAt: Date.now(),
      formattedDate: new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hour12: true,
      }).format(new Date()),
      soldPlayers: cleanSold,
      unsoldPlayers: cleanUnsold,
      squads: room.teams || {},
      bidHistory: room.bidHistory || [],
      hostEmail: user.userEmail || null,
      hostName: user.userName || 'Auctioneer',
    };

    const existingIndex = existingList.findIndex((s) => s.roomCode?.toUpperCase() === code);
    if (existingIndex >= 0) {
      const existing = existingList[existingIndex];
      sessionSummary.createdAt = existing.createdAt || sessionSummary.createdAt;
      if (existing.status === 'Completed' && !isCompletedExplicit && room.phase !== 'COMPLETED') {
        sessionSummary.status = 'Completed';
        sessionSummary.phase = 'COMPLETED';
      }
      existingList[existingIndex] = sessionSummary;
    } else {
      existingList.unshift(sessionSummary);
    }

    localStorage.setItem('ipl_conducted_sessions', JSON.stringify(existingList));
  } catch (err) {
    console.warn('[syncConductedSessionsLocalStorage] error:', err);
  }
}

export const useAuctionStore = create<AuctionStoreState>((set, get) => {
  const session = getStoredUser();

  return {
    userId: session.userId,
    userName: session.userName,
    role: 'SPECTATOR',
    franchiseCode: null,
    teamRole: undefined,
    isHost: false,

    roomCode: null,
    room: null,
    isConnected: false,
    hasHydratedRoom: false,
    hasJoinedSocket: false,
    connectionError: null,

    messages: [],
    unreadTeamCount: 0,
    unreadGlobalCount: 0,
    activeChatTab: 'GLOBAL',
    latestIncomingMessage: null,

    micRoute: 'MUTED',
    isTeammateSpeaking: false,
    activeSpeakers: new Set(),
    isCameraActive: false,
    activeCameras: [],
    latestSoldPlayer: null,
    isHandRaised: false,

    setIdentity: (name: string) => {
      set({ userName: name });
    },

    clearLatestSoldPlayer: () => {
      set({ latestSoldPlayer: null });
    },

    setIsCameraActive: (active: boolean) => {
      set({ isCameraActive: active });
      const socket = getSocket();
      const { roomCode, userId, userName, role, franchiseCode } = get();
      if (roomCode) {
        socket.emit('room:camera_toggle', {
          roomCode,
          userId,
          userName,
          role,
          franchiseCode,
          isCameraActive: active,
        });
      }
    },

    setActiveChatTab: (tab: 'GLOBAL' | 'TEAM') => {
      if (tab === 'GLOBAL') {
        set({ activeChatTab: 'GLOBAL', unreadGlobalCount: 0 });
      } else {
        set({ activeChatTab: 'TEAM', unreadTeamCount: 0 });
      }
    },

    clearLatestIncomingMessage: () => {
      set({ latestIncomingMessage: null });
    },

    resetUnreadChat: () => {
      set({ unreadGlobalCount: 0, unreadTeamCount: 0 });
    },

    setMicRoute: (route: MicRouting) => {
      set({ micRoute: route });
      livekitClient.setMicRoute(route);
    },

    setIsTeammateSpeaking: (speaking: boolean) => {
      set({ isTeammateSpeaking: speaking });
    },

    addActiveSpeaker: (identity: string) => {
      set((state) => {
        const next = new Set(state.activeSpeakers);
        next.add(identity);
        return { activeSpeakers: next };
      });
    },

    removeActiveSpeaker: (identity: string) => {
      set((state) => {
        const next = new Set(state.activeSpeakers);
        next.delete(identity);
        return { activeSpeakers: next };
      });
    },

    initSocket: (targetRoomCode: string) => {
      const socket = getSocket();
      const code = targetRoomCode.toUpperCase();
      const prevCode = get().roomCode;
      const storedSession = getStoredUser();
      const resolvedUserId = get().userId || storedSession.userId;
      const resolvedUserName = get().userName || storedSession.userName;

      set({
        roomCode: code,
        userId: resolvedUserId,
        userName: resolvedUserName,
        ...(prevCode !== code ? { hasHydratedRoom: false, hasJoinedSocket: false } : {}),
      });

      const applyAuthoritativeRoom = (updatedRoom: AuctionRoomState) => {
        const currentUserId = get().userId || getStoredUser().userId;
        const myUser = updatedRoom.users?.[currentUserId];
        // Strict reactive derivation from live roomState.auctioneerId
        const isAuctioneer = !!currentUserId && updatedRoom.auctioneerId === currentUserId;
        const isHost = updatedRoom.hostId === currentUserId || !!myUser?.isHost;

        let derivedRole: UserRole = get().role;
        if (isAuctioneer) {
          derivedRole = 'AUCTIONEER';
        } else if (myUser) {
          derivedRole =
            myUser.role === 'AUCTIONEER'
              ? myUser.franchiseCode
                ? 'TEAM_MEMBER'
                : 'SPECTATOR'
              : myUser.role;
        }

        const derivedFranchise = myUser ? (myUser.franchiseCode ?? null) : get().franchiseCode;
        const isMyHandRaised = myUser
          ? !!myUser.handRaised ||
            (!!derivedFranchise &&
              (updatedRoom.handRaiseQueue?.some((q) => q.teamCode === derivedFranchise) ||
                updatedRoom.battlefield?.contenders?.some((c) => c.teamCode === derivedFranchise)))
          : false;

        syncConductedSessionsLocalStorage(updatedRoom);

        set({
          room: updatedRoom,
          hasHydratedRoom: true,
          role: derivedRole,
          franchiseCode: derivedFranchise,
          teamRole: myUser ? myUser.teamRole : get().teamRole,
          isHost: !!isHost,
          isHandRaised: !!isMyHandRaised,
        });
      };

      // Clean up previous listeners to prevent duplicates
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('state:sync');
      socket.off('chat:message');
      socket.off('bid:accepted');
      socket.off('auction:bid');
      socket.off('player:nominated');
      socket.off('auction:nominated');
      socket.off('player:sold');
      socket.off('auction:sold');
      socket.off('player:unsold');
      socket.off('auction:unsold');
      socket.off('teams:updated');
      socket.off('pool:shortlist_updated');
      socket.off('auction:started');
      socket.off('auction:next_set');
      socket.off('auction:ended');
      socket.off('auctioneer:transferred');
      socket.off('battlefield:updated');
      socket.off('room:participant_camera');
      socket.off('user:hand_raised');
      socket.off('user:removed');
      socket.off('lobby:state_updated');
      socket.off('room:participants_updated');
      socket.off('user:joined');
      socket.off('user:left');

      socket.on(
        'room:participant_camera',
        (data: {
          userId: string;
          userName: string;
          role: string;
          franchiseCode?: FranchiseCode | null;
          isCameraActive: boolean;
        }) => {
          set((state) => {
            const list = state.activeCameras.filter((c) => c.userId !== data.userId);
            if (data.isCameraActive) {
              list.push(data);
            }
            return { activeCameras: list };
          });
        }
      );

      socket.on('user:hand_raised', (data: { userId: string; handRaised: boolean; userName: string }) => {
        set((state) => {
          if (!state.room) return {};
          const users = { ...state.room.users };
          if (users[data.userId]) {
            users[data.userId] = { ...users[data.userId], handRaised: data.handRaised };
          }
          const isMe = data.userId === state.userId;
          return {
            room: { ...state.room, users },
            ...(isMe ? { isHandRaised: data.handRaised } : {}),
          };
        });
      });

      socket.on('user:removed', (data: { userId: string; userName: string }) => {
        if (data.userId === get().userId) {
          set({ connectionError: 'You have been removed from this auction room by the Host.' });
        }
        set((state) => {
          if (!state.room) return {};
          const users = { ...state.room.users };
          delete users[data.userId];
          return { room: { ...state.room, users } };
        });
      });

      const performJoin = () => {
        const stored = getStoredUser();
        let { userId, userName } = get();
        if (!userId && stored.userId) {
          userId = stored.userId;
          set({ userId });
        }
        if (!userName && stored.userName) {
          userName = stored.userName;
          set({ userName });
        }
        if (code) {
          socket.emit('room:subscribe', { roomCode: code, userId });

          const storedPin =
            typeof window !== 'undefined'
              ? sessionStorage.getItem(`ipl_team_pin_${code}`) ||
                localStorage.getItem(`ipl_team_pin_${code}`) ||
                undefined
              : undefined;
          get().joinRoom(code, userName || stored.userName || 'Spectator', stored.userEmail, storedPin);
        }
      };

      // 1. If socket is already connected, join immediately
      if (socket.connected) {
        set({ isConnected: true, connectionError: null });
        performJoin();
      }

      // 2. On connect / reconnect, join
      socket.on('connect', () => {
        set({ isConnected: true, connectionError: null });
        performJoin();
      });

      socket.on('disconnect', () => {
        set({ isConnected: false });
      });

      socket.on('connect_error', (err) => {
        set({ connectionError: err.message, isConnected: false });
      });

      // Synchronize full room state
      socket.on('state:sync', (updatedRoom: AuctionRoomState) => {
        applyAuthoritativeRoom(updatedRoom);
      });

      // Authoritative real-time lobby and participant sync without manual page refresh
      socket.on('lobby:state_updated', (data: { room?: AuctionRoomState; user?: RoomUser }) => {
        if (data?.room) {
          applyAuthoritativeRoom(data.room);
        }
      });

      // Immediate reaction on Auctioneer Gavel Transfer
      socket.on(
        'auctioneer:transferred',
        (data: { previousAuctioneerId: string; newAuctioneerId: string; newAuctioneerName: string }) => {
          set((state) => {
            if (!state.room) return {};
            const myId = state.userId;
            const prevUser = state.room.users[data.previousAuctioneerId];
            const nextUser = state.room.users[data.newAuctioneerId];
            const updatedUsers = { ...state.room.users };
            if (prevUser) {
              updatedUsers[data.previousAuctioneerId] = {
                ...prevUser,
                role: prevUser.franchiseCode ? 'TEAM_MEMBER' : 'SPECTATOR',
              };
            }
            if (nextUser) {
              updatedUsers[data.newAuctioneerId] = {
                ...nextUser,
                role: 'AUCTIONEER',
                handRaised: false,
                handRaiseOrder: null,
              };
            }

            const amINew = myId === data.newAuctioneerId;
            const amIPrev = myId === data.previousAuctioneerId;
            const myUpdated = updatedUsers[myId];

            return {
              room: {
                ...state.room,
                auctioneerId: data.newAuctioneerId,
                users: updatedUsers,
              },
              ...(amINew
                ? { role: 'AUCTIONEER' as const, isHandRaised: false }
                : amIPrev && myUpdated
                ? { role: myUpdated.role }
                : {}),
            };
          });
        }
      );

      // Immediate battlefield patch
      socket.on('battlefield:updated', (battlefield: AuctionRoomState['battlefield']) => {
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              battlefield,
            },
          };
        });
      });

      socket.on('room:participants_updated', (data: { users?: Record<string, RoomUser>; room?: AuctionRoomState }) => {
        if (data?.room) {
          set({ room: data.room });
        } else if (data?.users) {
          set((state) => {
            if (!state.room) return {};
            return {
              room: {
                ...state.room,
                users: data.users!,
              },
            };
          });
        }
      });

      socket.on('user:joined', (user: RoomUser) => {
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              users: {
                ...state.room.users,
                [user.id]: user,
              },
            },
          };
        });
      });

      socket.on('user:left', (data: { userId: string; userName: string }) => {
        set((state) => {
          if (!state.room || !state.room.users[data.userId]) return {};
          const updatedUsers = { ...state.room.users };
          updatedUsers[data.userId] = {
            ...updatedUsers[data.userId],
            isOnline: false,
          };
          return {
            room: {
              ...state.room,
              users: updatedUsers,
            },
          };
        });
      });

      // Real-time instant bid event (0ms update for bidding block)
      const handleBid = (payload: {
        bid?: any;
        currentBid: number;
        highestBidderTeam: FranchiseCode;
        timerEndsAt?: number | null;
        message?: string;
      }) => {
        set((state) => {
          if (!state.room) return {};
          const currentBids = state.room.bidHistory || [];
          const exists = payload.bid?.id ? currentBids.some((b) => b.id === payload.bid?.id) : false;
          const newBids = payload.bid ? (exists ? currentBids : [payload.bid, ...currentBids]) : currentBids;

          return {
            room: {
              ...state.room,
              currentBid: payload.currentBid,
              highestBidderTeam: payload.highestBidderTeam,
              highestBidderUserId: payload.bid?.userId || state.room.highestBidderUserId,
              phase: 'BIDDING_OPEN',
              timerEndsAt: null,
              lastActionMessage: payload.message || `Bid of ₹${payload.currentBid}L by ${payload.highestBidderTeam}`,
              bidHistory: newBids,
            },
          };
        });
      };
      socket.on('bid:accepted', handleBid);
      socket.on('auction:bid', handleBid);

      // Shortlist updated broadcast
      socket.on(
        'pool:shortlist_updated',
        (payload: {
          allPlayers?: Player[];
          poolMode?: AuctionPoolMode;
          orderedSets?: AuctionSetInfo[];
        }) => {
          set((state) => {
            if (!state.room) return {};
            return {
              room: {
                ...state.room,
                ...(payload.allPlayers ? { allPlayers: payload.allPlayers } : {}),
                ...(payload.poolMode ? { poolMode: payload.poolMode } : {}),
                ...(payload.orderedSets ? { orderedSets: payload.orderedSets } : {}),
              },
            };
          });
        }
      );

      // Auction Started & Next Set Events
      socket.on('auction:started', (payload: { setIndex?: number; setInfo?: any; message?: string }) => {
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              phase: state.room.phase === 'LOBBY' ? 'IDLE' : state.room.phase,
              auctionPhase: 'IN_SET',
              currentSetIndex: payload?.setIndex ?? 0,
              lastActionMessage: payload?.message || state.room.lastActionMessage,
            },
          };
        });
      });

      socket.on('auction:next_set', (payload: { setIndex?: number; setInfo?: any; message?: string }) => {
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              phase: 'IDLE',
              auctionPhase: 'IN_SET',
              currentSetIndex: payload?.setIndex ?? ((state.room.currentSetIndex ?? 0) + 1),
              activePlayer: null,
              currentBid: 0,
              highestBidderTeam: null,
              highestBidderUserId: null,
              lastActionMessage: payload?.message || state.room.lastActionMessage,
            },
          };
        });
      });

      // Player Nominated Event
      const handleNominated = (payload: { player?: Player; setIndex?: number; message?: string }) => {
        const nominatedPlayer = payload?.player;
        if (!nominatedPlayer) return;
        set((state) => {
          if (!state.room) return {};
          const updatedPlayers = (state.room.allPlayers || []).map((p) =>
            p.id === nominatedPlayer.id ? { ...p, status: 'NOMINATED' as const } : p
          );
          return {
            room: {
              ...state.room,
              allPlayers: updatedPlayers,
              activePlayer: nominatedPlayer,
              currentBid: 0,
              highestBidderTeam: null,
              highestBidderUserId: null,
              phase: 'BIDDING_OPEN',
              auctionPhase: 'IN_SET',
              ...(typeof payload?.setIndex === 'number' ? { currentSetIndex: payload.setIndex } : {}),
              lastActionMessage: payload.message || `On the block: ${nominatedPlayer.name} (${nominatedPlayer.role})`,
            },
          };
        });
      };
      socket.on('player:nominated', handleNominated);
      socket.on('auction:nominated', handleNominated);

      // Player Sold Celebration Event
      const handleSold = (payload: {
        player: BoughtPlayer;
        winningTeam: FranchiseCode;
        finalAmount: number;
        auctionPhase?: any;
        currentSetIndex?: number;
        message?: string;
      }) => {
        set((state) => {
          if (!state.room) return { latestSoldPlayer: payload };
          const soldHistory = [
            payload.player,
            ...(state.room.soldHistory || []).filter((p) => p.id !== payload.player.id),
          ];
          const updatedPlayers = (state.room.allPlayers || []).map((p) =>
            p.id === payload.player.id ? payload.player : p
          );
          const teams = { ...state.room.teams };
          if (payload.winningTeam && teams[payload.winningTeam]) {
            const team = teams[payload.winningTeam];
            const alreadyInSquad = team.squad?.some((p) => p.id === payload.player.id);
            if (!alreadyInSquad) {
              teams[payload.winningTeam] = {
                ...team,
                remainingPurse: team.remainingPurse - payload.finalAmount,
                overseasCount: payload.player.isOverseas
                  ? (team.overseasCount || 0) + 1
                  : team.overseasCount || 0,
                squad: [...(team.squad || []), payload.player],
              };
            }
          }

          return {
            latestSoldPlayer: payload,
            room: {
              ...state.room,
              phase: 'SOLD',
              allPlayers: updatedPlayers,
              soldHistory,
              teams,
              ...(payload.auctionPhase ? { auctionPhase: payload.auctionPhase } : {}),
              ...(typeof payload.currentSetIndex === 'number' ? { currentSetIndex: payload.currentSetIndex } : {}),
              lastActionMessage: payload.message || `SOLD to ${payload.winningTeam} for ₹${payload.finalAmount}L!`,
            },
          };
        });

        const currentRoomCode = get().roomCode || code;
        syncConductedSessionsLocalStorage(get().room);
        if (currentRoomCode) {
          fetch(`/api/auctions/${currentRoomCode}/lot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventType: 'SOLD',
              player: payload.player,
              winningTeam: payload.winningTeam,
              finalPrice: payload.finalAmount,
            }),
          }).catch(() => {});
        }
      };
      socket.on('player:sold', handleSold);
      socket.on('auction:sold', handleSold);

      // Player Unsold Event with Incremental Write-Through
      const handleUnsold = (payload: {
        player: Player;
        auctionPhase?: any;
        currentSetIndex?: number;
        message?: string;
      }) => {
        set((state) => {
          if (!state.room) return {};
          const unsoldHistory = [
            payload.player,
            ...(state.room.unsoldHistory || []).filter((p) => p.id !== payload.player.id),
          ];
          const updatedPlayers = (state.room.allPlayers || []).map((p) =>
            p.id === payload.player.id ? payload.player : p
          );
          return {
            room: {
              ...state.room,
              phase: 'UNSOLD',
              allPlayers: updatedPlayers,
              unsoldHistory,
              ...(payload.auctionPhase ? { auctionPhase: payload.auctionPhase } : {}),
              ...(typeof payload.currentSetIndex === 'number' ? { currentSetIndex: payload.currentSetIndex } : {}),
              lastActionMessage: payload.message || `UNSOLD! No bids for ${payload.player.name}.`,
            },
          };
        });

        const currentRoomCode = get().roomCode || code;
        syncConductedSessionsLocalStorage(get().room);
        if (currentRoomCode && payload?.player) {
          fetch(`/api/auctions/${currentRoomCode}/lot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventType: 'UNSOLD',
              player: payload.player,
            }),
          }).catch(() => {});
        }
      };
      socket.on('player:unsold', handleUnsold);
      socket.on('auction:unsold', handleUnsold);

      // Teams Squad and Purse Direct Update
      socket.on('teams:updated', (payload: { teams?: Record<FranchiseCode, any> }) => {
        if (!payload?.teams) return;
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              teams: { ...state.room.teams, ...payload.teams },
            },
          };
        });
        syncConductedSessionsLocalStorage(get().room);
      });

      socket.on('auction:ended', () => {
        set((state) => {
          if (!state.room) return {};
          const updated = { ...state.room, phase: 'COMPLETED' as const };
          syncConductedSessionsLocalStorage(updated, true);
          return { room: updated };
        });
      });

      // 3. Proactive HTTP authoritative hydration on every mount/refresh (always no-store)
      fetch(`/api/room/${code}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.room) {
            applyAuthoritativeRoom(data.room);
          } else {
            set({ hasHydratedRoom: true });
          }
        })
        .catch(() => {
          set({ hasHydratedRoom: true });
        });

      // Chat Messages
      socket.on('chat:message', (msg: ChatMessage) => {
        const { activeChatTab, franchiseCode } = get();
        set((state) => {
          let unreadGlobal = state.unreadGlobalCount;
          let unreadTeam = state.unreadTeamCount;

          if (msg.channel === 'GLOBAL' && activeChatTab !== 'GLOBAL') {
            unreadGlobal += 1;
          } else if (msg.channel === franchiseCode && activeChatTab !== 'TEAM') {
            unreadTeam += 1;
          }

          return {
            messages: [...state.messages, msg],
            unreadGlobalCount: unreadGlobal,
            unreadTeamCount: unreadTeam,
            latestIncomingMessage: msg,
          };
        });
      });

      if (!socket.connected) {
        socket.connect();
      }
    },

    createRoom: async (hostName: string, settings?: Partial<RoomSettings>) => {
      const socket = getSocket();
      const { userId } = get();

      return new Promise((resolve) => {
        socket.emit(
          'room:create',
          { hostId: userId, hostName, settings },
          (res: { success: boolean; roomCode?: string; error?: string }) => {
            if (res.success && res.roomCode) {
              set({
                roomCode: res.roomCode,
                userName: hostName,
                isHost: true,
                role: 'HOST',
              });
            }
            resolve(res);
          }
        );
      });
    },

    joinRoom: async (
      roomCode: string,
      userName: string,
      userEmail?: string,
      teamAccessCode?: string
    ) => {
      const socket = getSocket();
      const { userId } = get();
      const session = getStoredUser();
      const email = userEmail || session.userEmail;

      if (teamAccessCode && typeof window !== 'undefined') {
        sessionStorage.setItem(`ipl_team_pin_${roomCode.toUpperCase()}`, teamAccessCode);
        try {
          localStorage.setItem(`ipl_team_pin_${roomCode.toUpperCase()}`, teamAccessCode);
        } catch {}
      }

      return new Promise((resolve) => {
        socket.emit(
          'room:join',
          { roomCode, userId, userName, userEmail: email, teamAccessCode },
          (res: { success: boolean; room?: AuctionRoomState; user?: RoomUser; error?: string }) => {
            if (res.success && res.room && res.user) {
              const isAuctioneer = res.room.auctioneerId === res.user.id;
              const normalizedRole: UserRole = isAuctioneer
                ? 'AUCTIONEER'
                : res.user.role === 'AUCTIONEER'
                ? res.user.franchiseCode
                  ? 'TEAM_MEMBER'
                  : 'SPECTATOR'
                : res.user.role;
              set({
                room: res.room,
                roomCode: res.room.roomCode,
                hasHydratedRoom: true,
                hasJoinedSocket: true,
                userName: res.user.name,
                role: normalizedRole,
                franchiseCode: res.user.franchiseCode ?? null,
                teamRole: res.user.teamRole,
                isHost: !!res.user.isHost,
                isHandRaised: !!res.user.handRaised,
              });
              resolve({ success: true });
            } else {
              set({ hasJoinedSocket: true });
              resolve({ success: false, error: res.error || 'Failed to join room' });
            }
          }
        );
      });
    },

    removeUser: async (targetUserId: string) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'room:removeUser',
          { roomCode, requesterId: userId, targetUserId },
          (res: { success: boolean; error?: string }) => {
            resolve(res);
          }
        );
      });
    },

    toggleHandRaise: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'room:toggleHandRaise',
          { roomCode, userId },
          (res: { success: boolean; handRaised?: boolean; sequenceOrder?: number | null; error?: string }) => {
            if (res.success && typeof res.handRaised === 'boolean') {
              set({ isHandRaised: res.handRaised });
            }
            resolve(res);
          }
        );
      });
    },

    launchBattlefield: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:launchBattlefield',
          { roomCode, requesterId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    battlefieldDropOut: async (teamCode?: FranchiseCode) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:battlefieldDropOut',
          { roomCode, requesterId: userId, teamCode },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    battlefieldBid: async (teamCode: FranchiseCode, incrementLakhs?: number) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:battlefieldBid',
          { roomCode, auctioneerId: userId, teamCode, incrementLakhs },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    closeBattlefield: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:closeBattlefield',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    resetBid: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode || !userId) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:resetBid',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    claimRole: async (role: 'AUCTIONEER' | 'SPECTATOR' | 'TEAM_MEMBER', franchiseCode?: FranchiseCode | null) => {
      const socket = getSocket();
      const { roomCode, userId, franchiseCode: currentFranchise } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      // STRICT PERMANENT LOCK:
      if (currentFranchise && role === 'TEAM_MEMBER' && franchiseCode && currentFranchise !== franchiseCode) {
        return { success: false, error: `You are permanently locked to ${currentFranchise}. Team switching is disabled.` };
      }

      return new Promise((resolve) => {
        socket.emit(
          'room:assignRole',
          { roomCode, userId, role, franchiseCode },
          (res: { success: boolean; error?: string }) => {
            if (res.success) {
              set({
                role,
                franchiseCode: franchiseCode ?? null,
              });
            }
            resolve(res);
          }
        );
      });
    },

    appointTempAuctioneer: async (targetUserId: string) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:appointTempAuctioneer',
          { roomCode, requesterId: userId, targetUserId },
          (res: { success: boolean; error?: string }) => {
            resolve(res);
          }
        );
      });
    },

    transferGavel: async (targetUserId: string) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:transferGavel',
          { roomCode, requesterId: userId, targetUserId },
          (res: { success: boolean; error?: string }) => {
            resolve(res);
          }
        );
      });
    },

    leaveAuction: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (roomCode && userId) {
        socket.emit('room:leave', { roomCode, userId });
      }
      livekitClient.disconnect();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('ipl_active_room_code');
      }
      set({
        roomCode: null,
        room: null,
        isCameraActive: false,
        micRoute: 'MUTED',
      });
      return { success: true };
    },

    setCaptain: async (targetUserId: string) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'room:setCaptain',
          { roomCode, requesterId: userId, targetUserId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    enterArena: async (options?: { poolMode?: AuctionPoolMode }) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      try {
        const user = getStoredUser();
        const isSolo = roomCode.startsWith('SOLO');
        await fetch('/api/auctions/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomCode,
            mode: isSolo ? 'SOLO' : 'MULTIPLAYER',
            hostEmail: user.userEmail || null,
            hostName: user.userName || 'Auctioneer',
          }),
        }).catch(console.warn);
      } catch {}

      return new Promise((resolve) => {
        socket.emit(
          'auction:enter_arena',
          { roomCode, requesterId: userId, ...options },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    startAuction: async (options?: {
      autoNominate?: boolean;
      mode?: 'RANDOM' | 'SEQUENTIAL';
      set?: string;
      poolMode?: AuctionPoolMode;
    }) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      // Ensure session is registered in PostgreSQL immediately
      try {
        const user = getStoredUser();
        const isSolo = roomCode.startsWith('SOLO');
        await fetch('/api/auctions/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomCode,
            mode: isSolo ? 'SOLO' : 'MULTIPLAYER',
            hostEmail: user.userEmail || null,
            hostName: user.userName || 'Auctioneer',
          }),
        }).catch(console.warn);
      } catch {}

      return new Promise((resolve) => {
        socket.emit(
          'auction:start',
          { roomCode, requesterId: userId, ...options },
          (res: { success: boolean; error?: string; player?: Player }) => resolve(res)
        );
      });
    },

    toggleShortlist: async (options: {
      playerId?: string;
      setCode?: string;
      shortlisted?: boolean;
    }) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'pool:toggle_shortlist',
          { roomCode, requesterId: userId, ...options },
          (res: { success: boolean; error?: string; shortlistedCount?: number }) => resolve(res)
        );
      });
    },

    setPoolMode: async (poolMode: AuctionPoolMode) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'pool:set_mode',
          { roomCode, requesterId: userId, poolMode },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    startNextSet: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:next_set',
          { roomCode, requesterId: userId },
          (res: { success: boolean; error?: string; player?: Player }) => resolve(res)
        );
      });
    },

    resyncRoom: async (targetRoomCode: string) => {
      const code = targetRoomCode.toUpperCase();
      const socket = getSocket();
      const storedSession = getStoredUser();
      const userId = get().userId || storedSession.userId;
      const userName = get().userName || storedSession.userName;

      // 1. Fetch latest authoritative room state from server (never terminates/resets)
      try {
        const res = await fetch(`/api/room/${code}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.room) {
            const myUser = data.room.users?.[userId];
            const isAuctioneer = !!userId && data.room.auctioneerId === userId;
            const isHost = data.room.hostId === userId || !!myUser?.isHost;
            let derivedRole: UserRole = get().role;
            if (isAuctioneer) {
              derivedRole = 'AUCTIONEER';
            } else if (myUser) {
              derivedRole =
                myUser.role === 'AUCTIONEER'
                  ? myUser.franchiseCode
                    ? 'TEAM_MEMBER'
                    : 'SPECTATOR'
                  : myUser.role;
            }
            const derivedFranchise = myUser ? (myUser.franchiseCode ?? null) : get().franchiseCode;
            const isMyHandRaised = myUser
              ? !!myUser.handRaised ||
                (!!derivedFranchise &&
                  (data.room.handRaiseQueue?.some((q: any) => q.teamCode === derivedFranchise) ||
                    data.room.battlefield?.contenders?.some((c: any) => c.teamCode === derivedFranchise)))
              : false;

            syncConductedSessionsLocalStorage(data.room);
            set({
              room: data.room,
              hasHydratedRoom: true,
              role: derivedRole,
              franchiseCode: derivedFranchise,
              teamRole: myUser ? myUser.teamRole : get().teamRole,
              isHost: !!isHost,
              isHandRaised: !!isMyHandRaised,
            });
          }
        }
      } catch {}

      // 2. Re-attach Socket.io subscription cleanly if throttled/disconnected while in background
      if (!socket.connected) {
        socket.connect();
      } else if (code && userId) {
        socket.emit('room:subscribe', { roomCode: code, userId });
        const storedPin =
          typeof window !== 'undefined'
            ? sessionStorage.getItem(`ipl_team_pin_${code}`) ||
              localStorage.getItem(`ipl_team_pin_${code}`) ||
              undefined
            : undefined;
        get().joinRoom(code, userName || storedSession.userName || 'Spectator', storedSession.userEmail, storedPin);
      }
    },

    endAuction: async (options?: { confirmed?: boolean }) => {
      if (options?.confirmed !== true) {
        return { success: false, error: 'Explicit End Auction confirmation is required' };
      }
      const socket = getSocket();
      const { roomCode, userId, room } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      // Immediately backup locally as completed
      syncConductedSessionsLocalStorage(room, true);

      // Strictly await POST /api/auctions/[roomCode]/complete before completing socket
      try {
        const user = getStoredUser();
        const isRetainedStar = (p: { isRetained?: boolean; set?: string; id?: string }) =>
          p.isRetained === true || p.set === 'Retained' || p.id?.startsWith('ret_');

        const finalSold = (room?.soldHistory || []).filter((p) => !isRetainedStar(p));
        const finalUnsold = room?.unsoldHistory || [];
        const totalSpentLakhs = finalSold.reduce((sum, p) => sum + (p.soldAmount || 0), 0);
        const isSolo = roomCode.startsWith('SOLO') || room?.hostId?.startsWith('solo_');

        // Client localStorage cache backup
        if (typeof window !== 'undefined') {
          try {
            const existingRaw = localStorage.getItem('ipl_conducted_sessions') || '[]';
            const existingList = JSON.parse(existingRaw);
            const participatingTeams = Array.from(
              new Set([
                ...Object.keys(room?.teams || {}),
                ...finalSold.map((p) => p.soldTo).filter(Boolean),
              ])
            );
            const sessionSummary = {
              roomCode: roomCode.toUpperCase(),
              mode: isSolo ? 'Solo Test' : 'Multiplayer',
              status: 'Completed',
              phase: 'COMPLETED',
              soldCount: finalSold.length,
              unsoldCount: finalUnsold.length,
              totalAuctioned: finalSold.length + finalUnsold.length,
              totalSpentLakhs,
              totalPlayers: (room?.allPlayers?.length || 0),
              participatingTeams: participatingTeams.length > 0 ? participatingTeams : ['CSK', 'MI', 'RCB', 'KKR', 'SRH'],
              lastActionMessage: '🏆 LIVE AUCTION OFFICIALLY CONCLUDED! All franchises and final squad rosters are locked.',
              updatedAt: Date.now(),
              createdAt: Date.now(),
              formattedDate: new Intl.DateTimeFormat('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
                hour12: true,
              }).format(new Date()),
              soldPlayers: finalSold,
              unsoldPlayers: finalUnsold,
              squads: room?.teams || {},
              bidHistory: room?.bidHistory || [],
              hostEmail: user.userEmail || null,
              hostName: user.userName || 'Auctioneer',
            };
            const updatedList = [sessionSummary, ...existingList.filter((s: any) => s.roomCode !== roomCode.toUpperCase())];
            localStorage.setItem('ipl_conducted_sessions', JSON.stringify(updatedList));
          } catch {}
        }

        await fetch(`/api/auctions/${roomCode}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            explicitConfirm: true,
            mode: isSolo ? 'SOLO' : 'MULTIPLAYER',
            hostEmail: user.userEmail || null,
            hostName: user.userName || 'Auctioneer',
            soldPlayers: finalSold,
            unsoldPlayers: finalUnsold,
            squads: room?.teams || {},
            bidHistory: room?.bidHistory || [],
            totalSpent: totalSpentLakhs,
            lastActionMessage:
              '🏆 LIVE AUCTION OFFICIALLY CONCLUDED! All franchises and final squad rosters are locked.',
          }),
        });
      } catch (err) {
        console.warn('Error during awaited /api/auctions/complete write-through:', err);
      }

      return new Promise((resolve) => {
        socket.emit(
          'auction:end',
          { roomCode, requesterId: userId, confirmed: true },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    nominatePlayer: async (playerId: string) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:nominate',
          { roomCode, playerId, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    nominateNext: async (options?: { mode?: 'RANDOM' | 'SEQUENTIAL'; set?: string }) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:nominateNext',
          { roomCode, auctioneerId: userId, ...options },
          (res: { success: boolean; error?: string; player?: Player }) => resolve(res)
        );
      });
    },

    skipPlayer: async (
      playerId?: string,
      options?: { autoNext?: boolean; mode?: 'RANDOM' | 'SEQUENTIAL'; set?: string }
    ) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:skipPlayer',
          { roomCode, auctioneerId: userId, playerId, ...options },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    placeBid: async () => {
      const socket = getSocket();
      const { roomCode, userId, franchiseCode } = get();
      if (!roomCode || !franchiseCode) {
        return { success: false, error: 'Must belong to a franchise to bid' };
      }

      return new Promise((resolve) => {
        socket.emit(
          'auction:bid',
          { roomCode, userId, teamCode: franchiseCode },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    hammerSold: async (manualData?: { winningTeam?: FranchiseCode; finalPrice?: number }) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:hammerSold',
          {
            roomCode,
            auctioneerId: userId,
            winningTeam: manualData?.winningTeam,
            finalPrice: manualData?.finalPrice,
          },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    hammerUnsold: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:hammerUnsold',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    pauseTimer: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:pauseTimer',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    resumeTimer: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:resumeTimer',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    togglePauseAuction: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:togglePause',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; isPaused?: boolean; error?: string }) => resolve(res)
        );
      });
    },

    resetTimer: async (seconds = 15) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:resetTimer',
          { roomCode, auctioneerId: userId, seconds },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    triggerRTM: async () => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:triggerRTM',
          { roomCode, auctioneerId: userId },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    resolveRTM: async (exercised: boolean) => {
      const socket = getSocket();
      const { roomCode } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:resolveRTM',
          { roomCode, exercised },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    simulateBid: async (teamCode: FranchiseCode) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:simulateBid',
          { roomCode, requesterId: userId, teamCode },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    uploadPlayerPool: async (
      players: Array<Omit<Player, 'id' | 'status'>>,
      mode: 'REPLACE' | 'APPEND' = 'APPEND'
    ) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:upload_players',
          { roomCode, requesterId: userId, players, mode },
          (res: { success: boolean; count?: number; error?: string }) => resolve(res)
        );
      });
    },

    uploadRetainedSquads: async (
      retainedPlayers: Array<{
        name: string;
        team: FranchiseCode;
        role: PlayerRole;
        country: string;
        isOverseas: boolean;
        price?: number;
        imageUrl?: string;
        statsSummary?: string;
        remainingPurse?: number;
      }>,
      mode: 'REPLACE' | 'APPEND' = 'APPEND'
    ) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:upload_retained_squads',
          { roomCode, requesterId: userId, retainedPlayers, mode },
          (res: { success: boolean; count?: number; error?: string }) => resolve(res)
        );
      });
    },

    uploadMasterExcel: async (
      fileBuffer: ArrayBuffer | string,
      mode: 'REPLACE' | 'APPEND' = 'REPLACE'
    ) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:upload_master_excel',
          { roomCode, requesterId: userId, fileBuffer, mode },
          (res: {
            success: boolean;
            summary?: { pursesCount: number; retainedCount: number; poolCount: number };
            error?: string;
          }) => resolve(res)
        );
      });
    },

    addCustomPlayer: async (playerData: Omit<Player, 'id' | 'status' | 'isCustom'>) => {
      const socket = getSocket();
      const { roomCode, userId } = get();
      if (!roomCode) return { success: false, error: 'No active room' };

      return new Promise((resolve) => {
        socket.emit(
          'auction:addPlayer',
          { roomCode, auctioneerId: userId, playerData },
          (res: { success: boolean; error?: string }) => resolve(res)
        );
      });
    },

    sendChatMessage: (content: string, channel: 'GLOBAL' | FranchiseCode) => {
      const socket = getSocket();
      const { roomCode, userId, userName, role, franchiseCode } = get();
      if (!roomCode || !content.trim()) return;

      socket.emit('chat:send', {
        roomCode,
        channel,
        senderId: userId,
        senderName: userName,
        senderRole: role,
        franchiseCode,
        content: content.trim(),
      });
    },
  };
});
