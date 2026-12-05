import { Server as SocketIOServer, Socket } from 'socket.io';
import { AuctionEngine } from './auctionEngine';
import { AuctionPoolMode, ChatMessage, FranchiseCode, Player, RoomSettings } from '@/types/auction';
import { persistAuctionPool, persistChatMessage, persistRoomState } from './dbService';

export function setupSocketHandler(io: SocketIOServer) {
  const engine = AuctionEngine.getInstance();

  // Wire up state engine notifications to broadcast over Socket.io
  engine.registerStateChangeCallback((rawRoomCode, state, eventName, eventData) => {
    const roomCode = rawRoomCode.toUpperCase();
    const payload = eventData ?? state;

    // Universal broadcast to all sockets in room (raw roomCode and prefixed room_<roomCode>)
    io.to(roomCode).emit(eventName, payload);
    io.to(`room_${roomCode}`).emit(eventName, payload);

    // Broadcast compatibility aliases across the room
    if (eventName === 'player:sold') {
      io.to(roomCode).emit('auction:sold', payload);
      io.to(`room_${roomCode}`).emit('auction:sold', payload);
      io.to(roomCode).emit('teams:updated', { teams: state.teams });
      io.to(`room_${roomCode}`).emit('teams:updated', { teams: state.teams });
    } else if (eventName === 'player:unsold') {
      io.to(roomCode).emit('auction:unsold', payload);
      io.to(`room_${roomCode}`).emit('auction:unsold', payload);
    } else if (eventName === 'player:nominated') {
      io.to(roomCode).emit('auction:nominated', payload);
      io.to(`room_${roomCode}`).emit('auction:nominated', payload);
    } else if (eventName === 'bid:accepted') {
      io.to(roomCode).emit('auction:bid', payload);
      io.to(`room_${roomCode}`).emit('auction:bid', payload);
    }
  });

  io.on('connection', (socket: Socket) => {
    // 1. Create Room
    socket.on(
      'room:create',
      (
        data: {
          hostId: string;
          hostName: string;
          settings?: Partial<RoomSettings>;
        },
        callback?: (res: { success: boolean; roomCode?: string; error?: string }) => void
      ) => {
        try {
          const room = engine.createRoom(data.hostId, data.hostName, socket.id, data.settings);
          socket.join(room.roomCode);
          socket.join(`room_${room.roomCode}`);
          if (callback) callback({ success: true, roomCode: room.roomCode });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Failed to create room';
          if (callback) callback({ success: false, error: message });
        }
      }
    );

    // 1b. Universal Room Subscribe (Zero refresh required for Spectators & Viewers)
    socket.on('room:subscribe', (data: { roomCode: string; userId?: string }) => {
      if (!data?.roomCode) return;
      const roomCode = data.roomCode.trim().toUpperCase();
      socket.join(roomCode);
      socket.join(`room_${roomCode}`);
      const room = engine.getRoom(roomCode);
      if (room) {
        socket.emit('state:sync', room);
        socket.emit('teams:updated', { teams: room.teams });
      }
    });

    // 2. Join Room & Room Presence
    socket.on(
      'room:join',
      async (
        data: {
          roomCode: string;
          userId: string;
          userName: string;
          userEmail?: string;
          teamAccessCode?: string;
        },
        callback?: (res: { success: boolean; room?: unknown; user?: unknown; error?: string }) => void
      ) => {
        const roomCode = (data.roomCode || '').trim().toUpperCase();
        if (roomCode) {
          // Immediately join universal broadcast channels so socket never misses events
          socket.join(roomCode);
          socket.join(`room_${roomCode}`);
        }

        const result = await engine.joinRoom(
          data.roomCode,
          data.userId,
          data.userName,
          socket.id,
          data.userEmail,
          data.teamAccessCode
        );

        if ('error' in result) {
          const room = engine.getRoom(roomCode);
          if (room) {
            socket.emit('state:sync', room);
            socket.emit('teams:updated', { teams: room.teams });
          }
          if (callback) callback({ success: false, error: result.error });
          return;
        }

        // If user is already on a franchise, join team room as well
        if (result.user.franchiseCode) {
          socket.join(`room_${roomCode}_team_${result.user.franchiseCode}`);
          socket.join(`${roomCode}_team_${result.user.franchiseCode}`);
        }

        // Direct state sync to ensure client immediately hydrates without delay
        socket.emit('state:sync', result.room);
        socket.emit('teams:updated', { teams: result.room.teams });

        // Immediate authoritative lobby synchronization to ALL connected peers in the room
        io.to(roomCode).emit('lobby:state_updated', { room: result.room, user: result.user });
        io.to(`room_${roomCode}`).emit('lobby:state_updated', { room: result.room, user: result.user });
        io.to(roomCode).emit('room:participants_updated', { users: result.room.users, room: result.room });
        io.to(`room_${roomCode}`).emit('room:participants_updated', { users: result.room.users, room: result.room });
        io.to(roomCode).emit('state:sync', result.room);
        io.to(`room_${roomCode}`).emit('state:sync', result.room);
        io.to(roomCode).emit('teams:updated', { teams: result.room.teams });
        io.to(`room_${roomCode}`).emit('teams:updated', { teams: result.room.teams });

        if (callback) {
          callback({
            success: true,
            room: result.room,
            user: result.user,
          });
        }
      }
    );

    // 2b. Remove User (Auctioneer / Host only)
    socket.on(
      'room:removeUser',
      async (
        data: { roomCode: string; requesterId: string; targetUserId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.removeUser(data.roomCode, data.requesterId, data.targetUserId);
        if (callback) callback(res);
      }
    );

    // 2c. Toggle Hand Raise (Atomic incremental counter queue for manual voice bidding)
    socket.on(
      'room:toggleHandRaise',
      async (
        data: { roomCode: string; userId: string },
        callback?: (res: { success: boolean; handRaised?: boolean; sequenceOrder?: number | null; error?: string }) => void
      ) => {
        const res = await engine.toggleHandRaise(data.roomCode, data.userId);
        if (callback) callback(res);
      }
    );

    // 2d. Battlefield Feature: Bring Top 2 Hand-Raised Teams into 1v1 Voice Battle
    socket.on(
      'auction:launchBattlefield',
      async (
        data: { roomCode: string; requesterId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.launchBattlefield(data.roomCode, data.requesterId);
        if (callback) callback(res);
      }
    );

    // 2e. Battlefield Drop Out: Team bows out -> auto-promotes #next from waiting queue
    socket.on(
      'auction:battlefieldDropOut',
      async (
        data: { roomCode: string; requesterId: string; teamCode?: FranchiseCode },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.battlefieldDropOut(data.roomCode, data.requesterId, data.teamCode);
        if (callback) callback(res);
      }
    );

    // 2f. Battlefield Bid: Auctioneer logs verbal/voice bid for one of the 2 active contenders
    socket.on(
      'auction:battlefieldBid',
      async (
        data: { roomCode: string; auctioneerId: string; teamCode: FranchiseCode; incrementLakhs?: number },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.battlefieldBid(
          data.roomCode,
          data.auctioneerId,
          data.teamCode,
          data.incrementLakhs
        );
        if (callback) callback(res);
      }
    );

    // 2g. Battlefield Close: Return contenders cleanly back to waiting queue
    socket.on(
      'auction:closeBattlefield',
      async (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.closeBattlefield(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    // 3. Assign Role / Join Franchise
    socket.on(
      'room:assignRole',
      (
        data: {
          roomCode: string;
          userId: string;
          role: 'AUCTIONEER' | 'SPECTATOR' | 'TEAM_MEMBER';
          franchiseCode?: FranchiseCode | null;
        },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const roomCode = data.roomCode.toUpperCase();
        const res = engine.assignRole(roomCode, data.userId, data.role, data.franchiseCode);

        if (res.success && data.role === 'TEAM_MEMBER' && data.franchiseCode) {
          socket.join(`room_${roomCode}_team_${data.franchiseCode}`);
        }

        if (res.success) {
          const updatedRoom = engine.getRoomState(roomCode);
          if (updatedRoom) {
            io.to(`room_${roomCode}`).emit('lobby:state_updated', { room: updatedRoom });
            io.to(`room_${roomCode}`).emit('room:participants_updated', { users: updatedRoom.users, room: updatedRoom });
            io.to(`room_${roomCode}`).emit('state:sync', updatedRoom);
          }
        }

        if (callback) callback(res);
      }
    );

    // 4. Set Team Captain
    socket.on(
      'room:setCaptain',
      (
        data: { roomCode: string; requesterId: string; targetUserId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.setTeamCaptain(data.roomCode, data.requesterId, data.targetUserId);
        if (callback) callback(res);
      }
    );

    // 4b. Appoint Temporary Deputy Auctioneer
    socket.on(
      'auction:appointTempAuctioneer',
      (
        data: { roomCode: string; requesterId: string; targetUserId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.appointTempAuctioneer(data.roomCode, data.requesterId, data.targetUserId);
        if (callback) callback(res);
      }
    );

    // 4c. Transfer Auctioneer Gavel (Immediate DB persistence + strict role revocation)
    socket.on(
      'auction:transferGavel',
      async (
        data: { roomCode: string; requesterId: string; targetUserId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.transferAuctioneerGavel(data.roomCode, data.requesterId, data.targetUserId);
        if (callback) callback(res);
      }
    );

    // 4e. Auctioneer Reset Bid (Resets current player bid back to opening base price)
    socket.on(
      'auction:resetBid',
      async (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.resetBid(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    // 4d. Leave Room Explicitly
    socket.on(
      'room:leave',
      (
        data: { roomCode: string; userId: string },
        callback?: (res: { success: boolean }) => void
      ) => {
        const res = engine.leaveRoom(data.roomCode, data.userId);
        socket.leave(`room_${data.roomCode.toUpperCase()}`);
        if (callback) callback(res);
      }
    );

    // 5. Launch Auction / Enter Arena from Lobby (sets poolMode & PRE_START, awaits DB persist)
    const handleLaunchArena = async (
      data: { roomCode: string; requesterId: string; poolMode?: AuctionPoolMode },
      callback?: (res: { success: boolean; error?: string }) => void
    ) => {
      const res = engine.enterArena(data.roomCode, data.requesterId, {
        poolMode: data.poolMode,
      });
      if (res.success && data.roomCode) {
        const room = engine.getRoomState(data.roomCode);
        if (room) {
          await persistRoomState(room).catch(console.warn);
        }
      }
      if (callback) callback(res);
    };
    socket.on('room:launch', handleLaunchArena);
    socket.on('auction:enter_arena', handleLaunchArena);

    // 5a. Start Auction (PRE_START -> IN_SET on Set 1, draws first random player)
    socket.on(
      'auction:start',
      (
        data: {
          roomCode: string;
          requesterId: string;
          autoNominate?: boolean;
          mode?: 'RANDOM' | 'SEQUENTIAL';
          set?: string;
          poolMode?: AuctionPoolMode;
        },
        callback?: (res: { success: boolean; error?: string; player?: Player }) => void
      ) => {
        const res = engine.startAuction(data.roomCode, data.requesterId, {
          autoNominate: data.autoNominate,
          mode: data.mode,
          set: data.set,
          poolMode: data.poolMode,
        });
        if (callback) callback(res);
      }
    );

    // 5aa. Pool Shortlist & Mode Controls
    socket.on(
      'pool:toggle_shortlist',
      (
        data: {
          roomCode: string;
          requesterId?: string;
          auctioneerId?: string;
          playerId?: string;
          setCode?: string;
          shortlisted?: boolean;
        },
        callback?: (res: {
          success: boolean;
          error?: string;
          shortlistedCount?: number;
        }) => void
      ) => {
        const actorId = data.requesterId || data.auctioneerId || '';
        const res = engine.toggleShortlist(data.roomCode, actorId, {
          playerId: data.playerId,
          setCode: data.setCode,
          shortlisted: data.shortlisted,
        });
        if (callback) callback(res);
      }
    );

    socket.on(
      'pool:set_mode',
      (
        data: { roomCode: string; requesterId?: string; poolMode: AuctionPoolMode },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.setPoolMode(data.roomCode, data.requesterId || '', data.poolMode);
        if (callback) callback(res);
      }
    );

    // 5b. Start Next Set (SET_COMPLETE -> IN_SET on Set X+1, draws first random player)
    socket.on(
      'auction:next_set',
      (
        data: { roomCode: string; requesterId?: string; auctioneerId?: string },
        callback?: (res: { success: boolean; error?: string; player?: Player }) => void
      ) => {
        const actorId = data.requesterId || data.auctioneerId || '';
        const res = engine.startNextSet(data.roomCode, actorId);
        if (callback) callback(res);
      }
    );

    // 5b. End Auction (ONLY when Auctioneer explicitly confirms termination)
    socket.on(
      'auction:end',
      async (
        data: { roomCode: string; requesterId: string; confirmed?: boolean },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        if (data?.confirmed !== true) {
          if (callback) {
            callback({
              success: false,
              error: 'Explicit End Auction confirmation is required to conclude the room.',
            });
          }
          return;
        }
        const res = engine.endAuction(data.roomCode, data.requesterId);
        const room = engine.getRoomState(data.roomCode);
        if (room) {
          await persistRoomState(room).catch(console.warn);
        }
        if (callback) callback(res);
      }
    );

    // 6. Nominate Player (Manual)
    socket.on(
      'auction:nominate',
      (
        data: { roomCode: string; playerId: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.nominatePlayer(data.roomCode, data.playerId, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    // 6b. Automatically Nominate Next Player (Random Draw strictly inside active Set)
    const handleNominateNext = (
      data: {
        roomCode: string;
        auctioneerId?: string;
        requesterId?: string;
        mode?: 'RANDOM' | 'SEQUENTIAL';
        set?: string;
      },
      callback?: (res: { success: boolean; error?: string; player?: Player }) => void
    ) => {
      const actorId = data.auctioneerId || data.requesterId || '';
      const res = engine.nominateNextPlayer(data.roomCode, actorId, {
        mode: data.mode,
        set: data.set,
      });
      if (callback) callback(res);
    };
    socket.on('auction:nominateNext', handleNominateNext);
    socket.on('auction:nominate_next', handleNominateNext);

    // 6c. Skip Player (Active on Block or from Queue)
    socket.on(
      'auction:skipPlayer',
      (
        data: {
          roomCode: string;
          auctioneerId: string;
          playerId?: string;
          autoNext?: boolean;
          mode?: 'RANDOM' | 'SEQUENTIAL';
          set?: string;
        },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.skipPlayer(data.roomCode, data.auctioneerId, data.playerId, {
          autoNext: data.autoNext,
          mode: data.mode,
          set: data.set,
        });
        if (callback) callback(res);
      }
    );

    // 7. Place Bid (Sequential Mutex Protected)
    socket.on(
      'auction:bid',
      async (
        data: { roomCode: string; userId: string; teamCode: FranchiseCode },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.placeBid(data.roomCode, data.userId, data.teamCode);
        if (callback) callback(res);
      }
    );

    // 8. Auctioneer Hammer Controls
    const handleHammerSold = (
      data: {
        roomCode: string;
        auctioneerId?: string;
        requesterId?: string;
        winningTeam?: FranchiseCode;
        finalPrice?: number;
      },
      callback?: (res: { success: boolean; error?: string }) => void
    ) => {
      const actorId = data.auctioneerId || data.requesterId || '';
      const res = engine.hammerSold(
        data.roomCode,
        actorId,
        data.winningTeam,
        data.finalPrice
      );
      if (callback) callback(res);
    };
    socket.on('auction:hammerSold', handleHammerSold);
    socket.on('auction:sold', handleHammerSold);

    const handleHammerUnsold = (
      data: { roomCode: string; auctioneerId?: string; requesterId?: string },
      callback?: (res: { success: boolean; error?: string }) => void
    ) => {
      const actorId = data.auctioneerId || data.requesterId || '';
      const res = engine.hammerUnsold(data.roomCode, actorId);
      if (callback) callback(res);
    };
    socket.on('auction:hammerUnsold', handleHammerUnsold);
    socket.on('auction:unsold', handleHammerUnsold);

    socket.on(
      'auction:pauseTimer',
      (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.pauseTimer(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    socket.on(
      'auction:resumeTimer',
      (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.resumeTimer(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    // 8c. Pause & Resume Auction Toggle
    socket.on(
      'auction:togglePause',
      (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; isPaused?: boolean; error?: string }) => void
      ) => {
        const res = engine.togglePauseAuction(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    socket.on(
      'auction:resetTimer',
      (
        data: { roomCode: string; auctioneerId: string; seconds?: number },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.resetTimer(data.roomCode, data.auctioneerId, data.seconds || 15);
        if (callback) callback(res);
      }
    );

    // 9. RTM Controls
    socket.on(
      'auction:triggerRTM',
      (
        data: { roomCode: string; auctioneerId: string },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.triggerRTM(data.roomCode, data.auctioneerId);
        if (callback) callback(res);
      }
    );

    socket.on(
      'auction:resolveRTM',
      (
        data: { roomCode: string; exercised: boolean },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.resolveRTM(data.roomCode, data.exercised);
        if (callback) callback(res);
      }
    );

    // 10. Custom Player Creation
    socket.on(
      'auction:addPlayer',
      (
        data: {
          roomCode: string;
          auctioneerId: string;
          playerData: Omit<Player, 'id' | 'status' | 'isCustom'>;
        },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = engine.addCustomPlayer(data.roomCode, data.auctioneerId, data.playerData);
        if (callback) callback(res);
      }
    );

    // 10b. Solo Testing: Simulate Bid
    socket.on(
      'auction:simulateBid',
      async (
        data: { roomCode: string; requesterId: string; teamCode: FranchiseCode },
        callback?: (res: { success: boolean; error?: string }) => void
      ) => {
        const res = await engine.simulateBid(data.roomCode, data.requesterId, data.teamCode);
        if (callback) callback(res);
      }
    );

    // 10c. Bulk Player Pool Upload (Excel / CSV) - awaits DB replace transaction before ack
    const handlePoolUpload = async (
      data: {
        roomCode: string;
        requesterId: string;
        players: Array<Omit<Player, 'id' | 'status'>>;
        mode?: 'REPLACE' | 'APPEND';
      },
      callback?: (res: { success: boolean; count?: number; error?: string }) => void
    ) => {
      const mode = data.mode || 'REPLACE';
      const res = engine.uploadPlayerPool(
        data.roomCode,
        data.requesterId,
        data.players,
        mode
      );
      if (res.success && data.roomCode) {
        const code = data.roomCode.toUpperCase();
        const room = engine.getRoomState(code);
        if (room) {
          await persistAuctionPool(code, room.allPlayers, mode).catch(console.warn);
          await persistRoomState(room).catch(console.warn);
        }
      }
      if (callback) callback(res);
    };
    socket.on('auction:upload_pool', handlePoolUpload);
    socket.on('auction:upload_players', handlePoolUpload);

    // 10d. Pre-Retained Squads Upload
    socket.on(
      'auction:upload_retained_squads',
      (
        data: {
          roomCode: string;
          requesterId: string;
          retainedPlayers: Array<{
            name: string;
            team: FranchiseCode;
            role: any;
            country: string;
            isOverseas: boolean;
            price?: number;
            imageUrl?: string;
            statsSummary?: string;
            remainingPurse?: number;
          }>;
          mode?: 'REPLACE' | 'APPEND';
        },
        callback?: (res: { success: boolean; count?: number; error?: string }) => void
      ) => {
        const res = engine.uploadRetainedSquads(
          data.roomCode,
          data.requesterId,
          data.retainedPlayers,
          data.mode || 'APPEND'
        );
        if (callback) callback(res);
      }
    );

    // 10e. Master Multi-sheet Excel Ingestion (TeamPurses, RetainedSquads, AuctionPool)
    socket.on(
      'auction:upload_master_excel',
      (
        data: {
          roomCode: string;
          requesterId: string;
          fileBuffer: ArrayBuffer | Buffer | string;
          mode?: 'REPLACE' | 'APPEND';
        },
        callback?: (res: {
          success: boolean;
          summary?: { pursesCount: number; retainedCount: number; poolCount: number };
          error?: string;
        }) => void
      ) => {
        try {
          let buffer: Buffer;
          if (Buffer.isBuffer(data.fileBuffer)) {
            buffer = data.fileBuffer;
          } else if (typeof data.fileBuffer === 'string') {
            const base64Data = data.fileBuffer.includes('base64,')
              ? data.fileBuffer.split('base64,')[1]
              : data.fileBuffer;
            buffer = Buffer.from(base64Data, 'base64');
          } else {
            buffer = Buffer.from(data.fileBuffer);
          }

          const res = engine.uploadMasterWorkbook(
            data.roomCode,
            data.requesterId,
            buffer,
            data.mode || 'REPLACE'
          );
          if (callback) callback(res);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Failed to ingest master Excel';
          if (callback) callback({ success: false, error: msg });
        }
      }
    );

    // 11. Real-Time Chat (Global and Team Private)
    socket.on(
      'chat:send',
      (messageData: Omit<ChatMessage, 'id' | 'timestamp'>) => {
        const message: ChatMessage = {
          ...messageData,
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
        };

        const roomCode = message.roomCode.toUpperCase();
        if (message.channel === 'GLOBAL') {
          io.to(`room_${roomCode}`).emit('chat:message', message);
        } else {
          // Private Team Group
          io.to(`room_${roomCode}_team_${message.channel}`).emit('chat:message', message);
        }

        // Persist to PostgreSQL asynchronously
        persistChatMessage(roomCode, message).catch(console.warn);
      }
    );

    // 12. Universal Video / Camera Broadcast for all participants
    socket.on(
      'room:camera_toggle',
      (data: {
        roomCode: string;
        userId: string;
        userName: string;
        role: string;
        franchiseCode?: string | null;
        isCameraActive: boolean;
      }) => {
        if (!data.roomCode) return;
        const roomCode = data.roomCode.toUpperCase();
        io.to(`room_${roomCode}`).emit('room:participant_camera', data);
      }
    );

    // 13. Disconnect
    socket.on('disconnect', () => {
      engine.disconnectUser(socket.id);
    });
  });
}
