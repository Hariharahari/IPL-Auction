import { prisma, safeDbOperation } from '@/lib/db';
import { AuctionRoomState, BoughtPlayer, ChatMessage, FranchiseCode, Player, RoomUser } from '@/types/auction';
import { FRANCHISE_LIST } from '@/data/franchises';
import { IPL_2027_MINI_AUCTION_PURSE_DEFAULTS, generateRoomAccessCodes } from './rules';
import { isSuperAdminEmail } from '@/lib/utils';
import { saveConductedSession, getConductedSession } from './conductedStore';
import { ensurePlayerSetMetadata, getOrderedSetsForPool, resolveSetMetadata } from '@/lib/setUtils';

/**
 * Persists Room, Franchise Teams, and Member records to PostgreSQL
 */
export async function persistRoomState(room: AuctionRoomState): Promise<void> {
  const roomCode = room.roomCode || room.code || '';
  if (!roomCode) return;

  const isRetainedStar = (p: { isRetained?: boolean; set?: string; id?: string }) =>
    p.isRetained === true || p.set === 'Retained' || p.id?.startsWith('ret_');

  const cleanSold = (room.soldHistory || []).filter((p) => !isRetainedStar(p));
  const finalUnsold = room.unsoldHistory || [];
  const soldCount = cleanSold.length;
  const unsoldCount = finalUnsold.length;
  const totalSpentLakhs = cleanSold.reduce(
    (sum: number, p: any) => sum + (p.soldAmount || p.price || 0),
    0
  );

  const isSolo =
    roomCode.startsWith('SOLO') ||
    room.hostId.startsWith('solo_') ||
    (Object.keys(room.users).length <= 1 && !room.auctioneerId);

  const isCompleted = room.phase === 'COMPLETED';

  const participatingTeams = Array.from(
    new Set([
      ...Object.keys(room.teams || {}),
      ...cleanSold.map((p: any) => p.soldTo).filter(Boolean),
    ])
  );

  // UNCONDITIONALLY mirror to disk & memory conductedStore first (100% resilient)
  try {
    saveConductedSession({
      roomCode,
      mode: isSolo ? 'Solo Test' : 'Multiplayer',
      status: isCompleted ? 'Completed' : 'In Progress',
      phase: isCompleted ? 'COMPLETED' : room.phase,
      soldCount,
      unsoldCount,
      totalAuctioned: soldCount + unsoldCount,
      totalSpentLakhs,
      totalPlayers: room.allPlayers?.length || 0,
      participatingTeams: participatingTeams.length > 0 ? participatingTeams : ['CSK', 'MI', 'RCB', 'KKR', 'SRH'],
      lastActionMessage: room.lastActionMessage || 'Session active',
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
      unsoldPlayers: finalUnsold,
      squads: room.teams,
      bidHistory: room.bidHistory || [],
    });
  } catch (err) {
    console.warn('[dbService] saveConductedSession mirror error:', err);
  }

  await safeDbOperation(async (client) => {
    // Check existing room in DB first to protect against data regression
    const existing = await client.room.findUnique({
      where: { code: roomCode },
    });

    let existingLiveState: any = {};
    let existingConfig: any = {};
    try {
      existingLiveState = JSON.parse(existing?.liveStateJson || '{}');
    } catch {}
    try {
      existingConfig = JSON.parse(existing?.configJson || '{}');
    } catch {}

    // Never allow a COMPLETED room to be downgraded to LOBBY or ACTIVE
    const isCompletedDb =
      isCompleted ||
      existing?.status === 'COMPLETED' ||
      existingConfig?.status === 'COMPLETED';
    const status = isCompletedDb
      ? 'COMPLETED'
      : room.phase === 'LOBBY'
      ? 'LOBBY'
      : 'ACTIVE';

    const existingSold = (existingLiveState.soldHistory || []).filter(
      (p: any) => !isRetainedStar(p)
    );
    const finalSoldDb = cleanSold.length > 0 ? cleanSold : existingSold;
    const finalUnsoldDb =
      finalUnsold.length > 0 ? finalUnsold : existingLiveState.unsoldHistory || [];

    const dbSoldCount = finalSoldDb.length;
    const dbUnoldCount = finalUnsoldDb.length;
    const dbTotalSpentLakhs = finalSoldDb.reduce(
      (sum: number, p: any) => sum + (p.soldAmount || 0),
      0
    );

    const mergedConfig = {
      ...existingConfig,
      ...room.settings,
      accessCodes: room.accessCodes,
      soldCount: dbSoldCount,
      unsoldCount: dbUnoldCount,
      totalSpentLakhs: dbTotalSpentLakhs,
      status: isCompletedDb ? 'COMPLETED' : status,
    };

    const mergedLiveState = {
      phase: isCompletedDb ? 'COMPLETED' : room.phase,
      currentBid: isCompletedDb ? 0 : room.currentBid,
      highestBidderTeam: isCompletedDb ? null : room.highestBidderTeam,
      highestBidderUserId: isCompletedDb ? null : room.highestBidderUserId,
      activePlayer: isCompletedDb ? null : room.activePlayer,
      lastActionMessage: room.lastActionMessage,
      soldHistory: finalSoldDb,
      unsoldHistory: finalUnsoldDb,
      bidHistory: room.bidHistory || existingLiveState.bidHistory || [],
      isAuctionPaused: isCompletedDb ? false : room.isAuctionPaused || false,
      tempAuctioneerId: room.tempAuctioneerId || null,
      auctionPhase: isCompletedDb ? 'AUCTION_COMPLETE' : room.auctionPhase || 'PRE_START',
      currentSetIndex: room.currentSetIndex || 0,
      poolMode: room.poolMode || 'FULL',
      poolRevision: Date.now(),
      poolSnapshot: (room.allPlayers || []).map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        country: p.country,
        isOverseas: p.isOverseas,
        basePrice: p.basePrice,
        set: p.set,
        setNo: p.setNo,
        setCode: p.setCode,
        cappedStatus: p.cappedStatus,
        isShortlisted: !!p.isShortlisted,
        previousTeam: p.previousTeam || null,
        status: p.status,
        soldTo: p.soldTo || null,
        soldAmount: p.soldAmount || null,
        imageUrl: p.imageUrl || undefined,
      })),
      shortlistedNames: (room.allPlayers || [])
        .filter((p) => p.isShortlisted)
        .map((p) => p.name.trim().toLowerCase()),
      handRaiseCounter: isCompletedDb ? 0 : room.handRaiseCounter || 0,
      handRaiseQueue: isCompletedDb ? [] : room.handRaiseQueue || [],
      battlefield: isCompletedDb
        ? { isActive: false, contenders: [], eliminatedTeams: [] }
        : room.battlefield || { isActive: false, contenders: [], eliminatedTeams: [] },
      handRaisedUserIds: isCompletedDb
        ? []
        : Object.values(room.users || {})
            .filter((u) => u.handRaised)
            .map((u) => u.id),
      soldCount: dbSoldCount,
      unsoldCount: dbUnoldCount,
      totalSpentLakhs: dbTotalSpentLakhs,
    };

    // 1. Upsert Room record (fallback without new columns if PostgreSQL schema hasn't been pushed yet)
    let dbRoom;
    try {
      dbRoom = await client.room.upsert({
        where: { code: roomCode },
        update: {
          hostId: room.hostId,
          auctioneerId: room.auctioneerId,
          status,
          auctionPhase: isCompletedDb ? 'AUCTION_COMPLETE' : room.auctionPhase || 'PRE_START',
          currentSetIndex: room.currentSetIndex || 0,
          poolMode: room.poolMode || 'FULL',
          configJson: JSON.stringify(mergedConfig),
          liveStateJson: JSON.stringify(mergedLiveState),
        },
        create: {
          code: roomCode,
          hostId: room.hostId,
          auctioneerId: room.auctioneerId,
          status,
          auctionPhase: isCompletedDb ? 'AUCTION_COMPLETE' : room.auctionPhase || 'PRE_START',
          currentSetIndex: room.currentSetIndex || 0,
          poolMode: room.poolMode || 'FULL',
          configJson: JSON.stringify(mergedConfig),
          liveStateJson: JSON.stringify(mergedLiveState),
        },
      });
    } catch {
      dbRoom = await client.room.upsert({
        where: { code: roomCode },
        update: {
          hostId: room.hostId,
          auctioneerId: room.auctioneerId,
          status,
          configJson: JSON.stringify(mergedConfig),
          liveStateJson: JSON.stringify(mergedLiveState),
        },
        create: {
          code: roomCode,
          hostId: room.hostId,
          auctioneerId: room.auctioneerId,
          status,
          configJson: JSON.stringify(mergedConfig),
          liveStateJson: JSON.stringify(mergedLiveState),
        },
      });
    }

    // 2. Upsert FranchiseTeam rows
    const teamPromises = Object.values(room.teams).map((team) =>
      client.franchiseTeam.upsert({
        where: {
          roomId_franchiseCode: {
            roomId: dbRoom.id,
            franchiseCode: team.code,
          },
        },
        update: {
          remainingPurse: team.remainingPurse,
          maxSquadSize: room.settings.maxSquadSize || 25,
          maxOverseas: room.settings.maxOverseas || 8,
        },
        create: {
          roomId: dbRoom.id,
          franchiseCode: team.code,
          remainingPurse: team.remainingPurse,
          maxSquadSize: room.settings.maxSquadSize || 25,
          maxOverseas: room.settings.maxOverseas || 8,
        },
      })
    );
    await Promise.all(teamPromises);

    // 3. Upsert RoomMember rows
    const memberPromises = Object.values(room.users).map((user) =>
      client.roomMember.upsert({
        where: {
          roomId_userId: {
            roomId: dbRoom.id,
            userId: user.id,
          },
        },
        update: {
          name: user.name,
          role: user.role,
          franchiseCode: user.franchiseCode || null,
          isCaptain: user.teamRole === 'CAPTAIN',
          isOnline: user.isOnline,
        },
        create: {
          roomId: dbRoom.id,
          userId: user.id,
          name: user.name,
          role: user.role,
          franchiseCode: user.franchiseCode || null,
          isCaptain: user.teamRole === 'CAPTAIN',
          isOnline: user.isOnline,
        },
      })
    );
    await Promise.all(memberPromises);

    // 4. Upsert AuctionParticipant rows for users with email
    const participantPromises = Object.values(room.users)
      .filter((u) => !!u.email && u.email.includes('@'))
      .map(async (user) => {
        const cleanEmail = user.email!.trim().toLowerCase();
        // Ensure user exists
        await client.user.upsert({
          where: { email: cleanEmail },
          update: { name: user.name },
          create: {
            email: cleanEmail,
            name: user.name,
            role: isSuperAdminEmail(cleanEmail) ? 'SUPER_ADMIN' : 'USER',
          },
        }).catch(() => null);

        return client.auctionParticipant.upsert({
          where: {
            roomCode_userEmail: {
              roomCode: roomCode,
              userEmail: cleanEmail,
            },
          },
          update: {
            userName: user.name,
            franchiseCode: user.franchiseCode || null,
            role: user.role || 'TEAM_MEMBER',
            isCaptain: user.teamRole === 'CAPTAIN',
          },
          create: {
            roomCode: roomCode,
            roomId: dbRoom.id,
            userEmail: cleanEmail,
            userName: user.name,
            franchiseCode: user.franchiseCode || null,
            role: user.role || 'TEAM_MEMBER',
            isCaptain: user.teamRole === 'CAPTAIN',
          },
        }).catch(() => null);
      });
    await Promise.all(participantPromises);

    // 5. Ensure newly bought SquadPlayer rows are saved in DB
    if (finalSoldDb.length > 0) {
      await client.squadPlayer.createMany({
        data: finalSoldDb.map((p: any) => ({
          roomId: dbRoom.id,
          franchiseCode: p.soldTo || 'CSK',
          name: p.name,
          role: p.role || 'BAT',
          country: p.country || 'India',
          isOverseas: !!p.isOverseas,
          price: p.soldAmount || p.price || 0,
          isRetained: false,
          imageUrl: p.imageUrl || null,
        })),
        skipDuplicates: true,
      }).catch(console.warn);
    }
  }, undefined);
}

/**
 * Persists newly uploaded Auction Pool players to PostgreSQL
 */
export async function persistAuctionPool(
  roomCode: string,
  players: Player[],
  mode: 'REPLACE' | 'APPEND'
): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    const mappedWithSetCols = players.map((p, idx) => {
      const resolved = resolveSetMetadata(p.setCode || p.set, p.setNo, idx + 1);
      return {
        roomId: dbRoom.id,
        name: p.name,
        role: p.role,
        country: p.country,
        isOverseas: p.isOverseas,
        basePrice: p.basePrice,
        set: resolved.setCode,
        setNo: resolved.setNo,
        setCode: resolved.setCode,
        isShortlisted: !!p.isShortlisted,
        previousTeam: p.previousTeam || null,
        imageUrl: p.imageUrl || null,
        status: p.status === 'SOLD' ? ('SOLD' as const) : ('PENDING' as const),
        nominationOrder: idx + 1,
      };
    });

    try {
      await client.$transaction(async (tx) => {
        if (mode === 'REPLACE') {
          await tx.auctionPoolPlayer.deleteMany({
            where: { roomId: dbRoom.id },
          });
        }
        if (mappedWithSetCols.length > 0) {
          await tx.auctionPoolPlayer.createMany({
            data: mappedWithSetCols,
            skipDuplicates: true,
          });
        }
      });
    } catch {
      // Fallback when PostgreSQL schema hasn't run prisma db push for setNo/setCode/isShortlisted columns yet
      await client.$transaction(async (tx) => {
        if (mode === 'REPLACE') {
          await tx.auctionPoolPlayer.deleteMany({
            where: { roomId: dbRoom.id },
          });
        }
        if (mappedWithSetCols.length > 0) {
          await tx.auctionPoolPlayer.createMany({
            data: mappedWithSetCols.map(({ setNo: _sn, setCode: _sc, isShortlisted: _is, ...rest }) => rest),
            skipDuplicates: true,
          });
        }
      });
    }
  }, undefined);
}

/**
 * Persists Retained Squads to PostgreSQL SquadPlayer & FranchiseTeam tables
 */
export async function persistRetainedSquads(
  roomCode: string,
  retainedPlayers: BoughtPlayer[],
  teamPurses?: Record<FranchiseCode, number>,
  mode: 'REPLACE' | 'APPEND' = 'APPEND'
): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    if (mode === 'REPLACE') {
      const affectedTeams = Array.from(new Set(retainedPlayers.map((p) => p.soldTo)));
      await client.squadPlayer.deleteMany({
        where: {
          roomId: dbRoom.id,
          isRetained: true,
          franchiseCode: { in: affectedTeams },
        },
      });
    }

    // Insert retained squad players
    if (retainedPlayers.length > 0) {
      await client.squadPlayer.createMany({
        data: retainedPlayers.map((p) => ({
          roomId: dbRoom.id,
          franchiseCode: p.soldTo,
          name: p.name,
          role: p.role,
          country: p.country,
          isOverseas: p.isOverseas,
          price: p.soldAmount,
          isRetained: true,
          imageUrl: p.imageUrl || null,
        })),
        skipDuplicates: true,
      });
    }

    // Update remaining purses in FranchiseTeam
    if (teamPurses) {
      const updatePromises = Object.entries(teamPurses).map(([teamCode, purse]) =>
        client.franchiseTeam.updateMany({
          where: {
            roomId: dbRoom.id,
            franchiseCode: teamCode,
          },
          data: {
            remainingPurse: purse,
          },
        })
      );
      await Promise.all(updatePromises);
    }
  }, undefined);
}

/**
 * Persists a SOLD player into SquadPlayer and updates FranchiseTeam remainingPurse
 */
export async function persistSoldPlayer(
  roomCode: string,
  player: BoughtPlayer,
  winningTeamCode: FranchiseCode,
  newRemainingPurse: number
): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    // 1. Insert into SquadPlayer
    await client.squadPlayer.create({
      data: {
        roomId: dbRoom.id,
        franchiseCode: winningTeamCode,
        name: player.name,
        role: player.role,
        country: player.country,
        isOverseas: player.isOverseas,
        price: player.soldAmount,
        isRetained: false,
        imageUrl: player.imageUrl || null,
      },
    });

    // 2. Update FranchiseTeam remaining purse
    await client.franchiseTeam.updateMany({
      where: {
        roomId: dbRoom.id,
        franchiseCode: winningTeamCode,
      },
      data: {
        remainingPurse: newRemainingPurse,
      },
    });

    // 3. Mark in AuctionPoolPlayer as SOLD
    await client.auctionPoolPlayer.updateMany({
      where: {
        roomId: dbRoom.id,
        name: player.name,
      },
      data: {
        status: 'SOLD',
        soldToTeam: winningTeamCode,
        soldPrice: player.soldAmount,
      },
    });
  }, undefined);
}

/**
 * Updates an AuctionPoolPlayer's status (e.g. UNSOLD or ON_BLOCK)
 */
export async function persistPoolPlayerStatus(
  roomCode: string,
  playerName: string,
  status: 'PENDING' | 'ON_BLOCK' | 'UNSOLD'
): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    await client.auctionPoolPlayer.updateMany({
      where: {
        roomId: dbRoom.id,
        name: playerName,
      },
      data: {
        status,
      },
    });
  }, undefined);
}

/**
 * Persists shortlist star flags to PostgreSQL AuctionPoolPlayer
 */
export async function persistPlayerShortlist(
  roomCode: string,
  updates: Array<{ name: string; isShortlisted: boolean }>
): Promise<void> {
  if (!updates || updates.length === 0) return;
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    try {
      await Promise.all(
        updates.map((u) =>
          client.auctionPoolPlayer.updateMany({
            where: { roomId: dbRoom.id, name: u.name },
            data: { isShortlisted: u.isShortlisted },
          })
        )
      );
    } catch {
      // Safe no-op if isShortlisted column isn't pushed yet (liveStateJson still mirrors shortlistedNames)
    }
  }, undefined);
}

/**
 * Persists chat messages to PostgreSQL
 */
export async function persistChatMessage(roomCode: string, msg: ChatMessage): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    await client.chatMessage.create({
      data: {
        roomId: dbRoom.id,
        channel: msg.channel,
        franchiseCode: msg.franchiseCode || null,
        senderName: msg.senderName,
        text: msg.content,
      },
    });
  }, undefined);
}

/**
 * Attempts to rehydrate a room from PostgreSQL if it exists in DB but not in-memory
 */
export async function rehydrateRoomFromDb(roomCode: string): Promise<AuctionRoomState | null> {
  const fromDb = await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({
      where: { code: roomCode },
      include: {
        teams: true,
        squadPlayers: true,
        poolPlayers: true,
        members: true,
      },
    });

    if (!dbRoom) return null;

    const config = JSON.parse(dbRoom.configJson || '{}');
    const liveState = JSON.parse(dbRoom.liveStateJson || '{}');

    // Reconstruct teams
    const teams = {} as AuctionRoomState['teams'];
    const isRetainedStar = (p: { isRetained?: boolean; set?: string; id?: string }) =>
      p.isRetained === true || p.set === 'Retained' || p.id?.startsWith('ret_');

    const rawSoldHistory = (
      Array.isArray(liveState.soldHistory)
        ? liveState.soldHistory
        : Array.isArray(config.soldHistory)
        ? config.soldHistory
        : []
    ).filter((p: any) => !isRetainedStar(p));

    FRANCHISE_LIST.forEach((f) => {
      const dbTeam = dbRoom.teams.find((t) => t.franchiseCode === f.code);
      const teamSquad = dbRoom.squadPlayers
        .filter((sp) => sp.franchiseCode === f.code)
        .map((sp) => ({
          id: sp.id,
          name: sp.name,
          role: sp.role as any,
          country: sp.country,
          isOverseas: sp.isOverseas,
          basePrice: sp.price,
          previousTeam: f.code,
          statsSummary: sp.isRetained ? `Retained by ${f.code}` : `Bought by ${f.code}`,
          set: sp.isRetained ? ('Retained' as any) : ('Accelerated' as any),
          status: 'SOLD' as const,
          soldTo: f.code,
          soldAmount: sp.price,
          isRetained: sp.isRetained,
          imageUrl: sp.imageUrl || undefined,
        }));

      // Merge any newly bought players from soldHistory that are not already in teamSquad
      const missingFromSquad = rawSoldHistory.filter(
        (p: any) =>
          ((p.soldTo || '').toString().trim().toUpperCase() === f.code ||
           (p.soldTo || '').toString().trim().toUpperCase() === f.name.toUpperCase()) &&
          !teamSquad.some(
            (sp) => sp.id === p.id || sp.name?.toLowerCase() === p.name?.toLowerCase()
          )
      );

      missingFromSquad.forEach((p: any) => {
        teamSquad.push({
          id: p.id || `sold_${f.code}_${p.name.replace(/\s+/g, '_')}`,
          name: p.name,
          role: (p.role as any) || 'BAT',
          country: p.country || 'India',
          isOverseas: !!p.isOverseas,
          basePrice: p.basePrice || 20,
          previousTeam: f.code,
          statsSummary: `Bought by ${f.code}`,
          set: (p.set as any) || 'Accelerated',
          status: 'SOLD' as const,
          soldTo: f.code,
          soldAmount: p.soldAmount || p.price || 0,
          isRetained: false,
          imageUrl: p.imageUrl || undefined,
        });
      });

      const totalSpentByTeam = teamSquad
        .filter((sp) => !sp.isRetained)
        .reduce((sum, sp) => sum + (sp.soldAmount || 0), 0);
      const defaultPurse = IPL_2027_MINI_AUCTION_PURSE_DEFAULTS[f.code].remainingPurse;
      const remainingPurse = dbTeam
        ? dbTeam.remainingPurse
        : Math.max(0, defaultPurse - totalSpentByTeam);

      teams[f.code] = {
        code: f.code,
        name: f.name,
        shortName: f.shortName,
        remainingPurse,
        rtmCardsRemaining: 0,
        squad: teamSquad,
        overseasCount: teamSquad.filter((p) => p.isOverseas).length,
      };
    });

    const restoredQueue = Array.isArray(liveState.handRaiseQueue)
      ? [...liveState.handRaiseQueue].sort((a: any, b: any) => (a.sequenceOrder || 0) - (b.sequenceOrder || 0))
      : [];
    const restoredBattlefield = liveState.battlefield && typeof liveState.battlefield === 'object'
      ? {
          isActive: !!liveState.battlefield.isActive,
          contenders: Array.isArray(liveState.battlefield.contenders) ? liveState.battlefield.contenders : [],
          eliminatedTeams: Array.isArray(liveState.battlefield.eliminatedTeams) ? liveState.battlefield.eliminatedTeams : [],
        }
      : { isActive: false, contenders: [], eliminatedTeams: [] };
    const handRaisedSet = new Set<string>(
      Array.isArray(liveState.handRaisedUserIds) ? liveState.handRaisedUserIds : []
    );

    // Reconstruct users
    const users: Record<string, RoomUser> = {};
    dbRoom.members.forEach((m) => {
      const fCode = (m.franchiseCode as FranchiseCode) || null;
      const queueEntry = restoredQueue.find(
        (q: any) => q.userId === m.userId || (fCode && q.teamCode === fCode)
      );
      const isHandRaised = handRaisedSet.has(m.userId) || !!queueEntry;
      users[m.userId] = {
        id: m.userId,
        name: m.name,
        role: (dbRoom.auctioneerId === m.userId ? 'AUCTIONEER' : m.role) as any,
        franchiseCode: fCode,
        teamRole: m.isCaptain ? 'CAPTAIN' : fCode ? 'MEMBER' : undefined,
        isOnline: m.isOnline,
        joinedAt: m.createdAt.getTime(),
        isHost: m.userId === dbRoom.hostId,
        handRaised: isHandRaised,
        handRaiseOrder: queueEntry ? queueEntry.sequenceOrder : null,
        socketId: '',
      };
    });

    const shortlistedSet = new Set<string>(
      Array.isArray(liveState.shortlistedNames)
        ? liveState.shortlistedNames.map((n: string) => String(n).trim().toLowerCase())
        : []
    );

    // Reconstruct catalog of all players (prefer latest liveState.poolSnapshot if DB pool lags or differs)
    const activePlayerNameLower = liveState.activePlayer?.name?.trim()?.toLowerCase();
    const dbMappedPlayers: Player[] = dbRoom.poolPlayers.map((pp, idx) => {
      const resolved = resolveSetMetadata(pp.setCode || pp.set, pp.setNo, idx + 1);
      const dbShortlisted = Boolean((pp as any).isShortlisted);
      const isShortlisted = dbShortlisted || shortlistedSet.has(pp.name.trim().toLowerCase());
      return {
        id: pp.id,
        name: pp.name,
        role: pp.role as any,
        country: pp.country,
        isOverseas: pp.isOverseas,
        basePrice: pp.basePrice,
        previousTeam: (pp.previousTeam as FranchiseCode) || null,
        statsSummary: `Base Price ₹${(pp.basePrice / 100).toFixed(2)} Cr`,
        set: (pp.set || resolved.setCode) as any,
        setNo: pp.setNo || resolved.setNo,
        setCode: pp.setCode || resolved.setCode,
        isShortlisted,
        status:
          pp.status === 'SOLD'
            ? 'SOLD'
            : pp.status === 'UNSOLD'
            ? 'UNSOLD'
            : pp.status === 'ON_BLOCK' || (activePlayerNameLower && pp.name.trim().toLowerCase() === activePlayerNameLower)
            ? 'NOMINATED'
            : 'UPCOMING',
        soldTo: (pp.soldToTeam as FranchiseCode) || null,
        soldAmount: pp.soldPrice || null,
        imageUrl: pp.imageUrl || undefined,
      };
    });

    const snapshotPlayers: Player[] = Array.isArray(liveState.poolSnapshot)
      ? liveState.poolSnapshot.map((sp: any, idx: number) => {
          const resolved = resolveSetMetadata(sp.setCode || sp.set, sp.setNo, idx + 1);
          const isShortlisted =
            Boolean(sp.isShortlisted) || shortlistedSet.has(String(sp.name || '').trim().toLowerCase());
          return {
            ...ensurePlayerSetMetadata(sp, idx + 1),
            id: sp.id || `snap_${idx}`,
            statsSummary: `Base Price ₹${((sp.basePrice || 30) / 100).toFixed(2)} Cr`,
            set: sp.set || resolved.setCode,
            setNo: sp.setNo || resolved.setNo,
            setCode: sp.setCode || resolved.setCode,
            isShortlisted,
          } as Player;
        })
      : [];

    const allPlayers: Player[] =
      snapshotPlayers.length > 0 &&
      (dbMappedPlayers.length === 0 || snapshotPlayers.length !== dbMappedPlayers.length)
        ? snapshotPlayers
        : dbMappedPlayers.length > 0
        ? dbMappedPlayers
        : snapshotPlayers;

    const isCompleted =
      dbRoom.status === 'COMPLETED' ||
      liveState.phase === 'COMPLETED' ||
      config.status === 'COMPLETED';

    const restoredPoolMode =
      (liveState.poolMode || (dbRoom as any).poolMode) === 'SHORTLISTED' &&
      allPlayers.some((p) => p.isShortlisted)
        ? 'SHORTLISTED'
        : 'FULL';

    const activePoolForSets =
      restoredPoolMode === 'SHORTLISTED'
        ? allPlayers.filter((p) => !!p.isShortlisted)
        : allPlayers;
    const orderedSets = getOrderedSetsForPool(activePoolForSets);
    const restoredAuctionPhase = isCompleted
      ? 'AUCTION_COMPLETE'
      : liveState.auctionPhase || (dbRoom as any).auctionPhase || 'PRE_START';
    const restoredSetIndex =
      typeof liveState.currentSetIndex === 'number'
        ? liveState.currentSetIndex
        : typeof (dbRoom as any).currentSetIndex === 'number'
        ? (dbRoom as any).currentSetIndex
        : 0;

    const restoredRoom: AuctionRoomState = {
      roomCode: dbRoom.code,
      code: dbRoom.code,
      hostId: dbRoom.hostId,
      auctioneerId: dbRoom.auctioneerId,
      phase: isCompleted
        ? 'COMPLETED'
        : (liveState.phase as any) ||
          (dbRoom.status === 'ACTIVE' ? 'IDLE' : 'LOBBY'),
      settings: {
        initialPurse: config.initialPurse || 13000,
        maxSquadSize: config.maxSquadSize || 25,
        minSquadSize: config.minSquadSize || 0,
        maxOverseas: config.maxOverseas || 8,
        rtmCardsPerTeam: 0,
        bidTimerSeconds: 15,
        biddingPermission: config.biddingPermission || 'ANY_MEMBER',
      },
      teams,
      users,
      accessCodes: config.accessCodes || generateRoomAccessCodes(),
      activePlayer: liveState.activePlayer || null,
      currentBid: liveState.currentBid || 0,
      highestBidderTeam: liveState.highestBidderTeam || null,
      highestBidderUserId: liveState.highestBidderUserId || null,
      tempAuctioneerId: liveState.tempAuctioneerId || null,
      timerEndsAt: null,
      isTimerPaused: false,
      isAuctionPaused: liveState.isAuctionPaused || false,
      rtmState: null,
      bidHistory: liveState.bidHistory || [],
      soldHistory: liveState.soldHistory && liveState.soldHistory.length > 0
        ? liveState.soldHistory.filter((p: any) => !isRetainedStar(p))
        : dbRoom.squadPlayers
            .filter((sp) => !isRetainedStar(sp))
            .map((sp) => ({
              id: sp.id,
              name: sp.name,
              role: sp.role as any,
              country: sp.country,
              isOverseas: sp.isOverseas,
              basePrice: sp.price,
              previousTeam: (sp.franchiseCode as FranchiseCode) || null,
              statsSummary: `Bought by ${sp.franchiseCode}`,
              set: 'Accelerated' as any,
              status: 'SOLD' as const,
              soldTo: sp.franchiseCode as FranchiseCode,
              soldAmount: sp.price,
              isRetained: false,
              imageUrl: sp.imageUrl || undefined,
            })),
      unsoldHistory: liveState.unsoldHistory && liveState.unsoldHistory.length > 0
        ? liveState.unsoldHistory
        : dbRoom.poolPlayers
            .filter((pp) => pp.status === 'UNSOLD')
            .map((pp) => ({
              id: pp.id,
              name: pp.name,
              role: pp.role as any,
              country: pp.country,
              isOverseas: pp.isOverseas,
              basePrice: pp.basePrice,
              previousTeam: (pp.previousTeam as FranchiseCode) || null,
              statsSummary: `Base Price ₹${(pp.basePrice / 100).toFixed(2)} Cr`,
              set: pp.set as any,
              status: 'UNSOLD' as const,
              soldTo: null,
              soldAmount: null,
              imageUrl: pp.imageUrl || undefined,
            })),
      allPlayers,
      auctionPhase: restoredAuctionPhase,
      currentSetIndex: restoredSetIndex,
      poolMode: restoredPoolMode,
      orderedSets,
      handRaiseCounter: isCompleted ? 0 : liveState.handRaiseCounter || 0,
      handRaiseQueue: isCompleted ? [] : restoredQueue,
      battlefield: isCompleted
        ? { isActive: false, contenders: [], eliminatedTeams: [] }
        : restoredBattlefield,
      lastActionMessage: liveState.lastActionMessage || 'Room loaded from PostgreSQL database.',
    };

    return restoredRoom;
  }, null);

  if (fromDb) return fromDb;

  // Fallback to conductedStore
  const session = getConductedSession(roomCode);
  if (!session) return null;

  const teams = {} as AuctionRoomState['teams'];
  FRANCHISE_LIST.forEach((f) => {
    const savedTeam = session.squads?.[f.code];
    teams[f.code] = {
      code: f.code,
      name: f.name,
      shortName: f.shortName,
      remainingPurse: savedTeam?.remainingPurse ?? IPL_2027_MINI_AUCTION_PURSE_DEFAULTS[f.code].remainingPurse,
      rtmCardsRemaining: 0,
      squad: savedTeam?.squad || [],
      overseasCount: (savedTeam?.squad || []).filter((p: any) => p.isOverseas).length,
    };
  });

  const isSessionCompleted = session.status === 'Completed' || session.phase === 'COMPLETED';

  return {
    code: session.roomCode,
    roomCode: session.roomCode,
    hostId: session.hostEmail || 'system_host',
    auctioneerId: 'system_host',
    settings: {
      initialPurse: 13000,
      maxSquadSize: 25,
      minSquadSize: 0,
      maxOverseas: 8,
      rtmCardsPerTeam: 0,
      bidTimerSeconds: 15,
      biddingPermission: 'ANY_MEMBER',
    },
    phase: isSessionCompleted
      ? 'COMPLETED'
      : session.phase && session.phase !== 'COMPLETED'
      ? (session.phase as any)
      : 'IDLE',
    teams,
    users: {},
    currentBid: 0,
    highestBidderTeam: null,
    highestBidderUserId: null,
    activePlayer: null,
    timerEndsAt: null,
    isTimerPaused: false,
    isAuctionPaused: false,
    rtmState: null,
    bidHistory: session.bidHistory || [],
    soldHistory: session.soldPlayers || [],
    unsoldHistory: session.unsoldPlayers || [],
    allPlayers: [...(session.soldPlayers || []), ...(session.unsoldPlayers || [])].map((p, idx) =>
      ensurePlayerSetMetadata(p, idx + 1)
    ),
    auctionPhase: isSessionCompleted ? 'AUCTION_COMPLETE' : 'PRE_START',
    currentSetIndex: 0,
    orderedSets: getOrderedSetsForPool([...(session.soldPlayers || []), ...(session.unsoldPlayers || [])]),
    handRaiseCounter: 0,
    handRaiseQueue: [],
    battlefield: { isActive: false, contenders: [], eliminatedTeams: [] },
    lastActionMessage:
      session.lastActionMessage ||
      (isSessionCompleted ? 'Concluded session restored from archive' : 'Live session restored'),
  };
}

export async function removeRoomMember(roomCode: string, userId: string): Promise<void> {
  await safeDbOperation(async (client) => {
    const dbRoom = await client.room.findUnique({ where: { code: roomCode } });
    if (!dbRoom) return;

    await client.roomMember.deleteMany({
      where: {
        roomId: dbRoom.id,
        userId: userId,
      },
    });
  }, undefined);
}

export async function upsertDbUser(name: string, email: string): Promise<{ id: string; name: string; email: string; role: string } | null> {
  return await safeDbOperation(async (client) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const isSuper = isSuperAdminEmail(cleanEmail);
    const defaultRole = isSuper ? 'SUPER_ADMIN' : 'USER';

    const user = await client.user.upsert({
      where: { email: cleanEmail },
      update: {
        name: cleanName,
        ...(isSuper ? { role: 'SUPER_ADMIN' } : {}),
      },
      create: {
        email: cleanEmail,
        name: cleanName,
        role: defaultRole,
      },
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }, null);
}

export async function recordAuctionParticipant(params: {
  userEmail: string;
  userName: string;
  roomCode: string;
  franchiseCode?: string | null;
  role?: string;
  isCaptain?: boolean;
}): Promise<void> {
  await safeDbOperation(async (client) => {
    const cleanEmail = params.userEmail.trim().toLowerCase();
    const cleanRoomCode = params.roomCode.trim().toUpperCase();

    // Ensure User exists
    await client.user.upsert({
      where: { email: cleanEmail },
      update: { name: params.userName },
      create: {
        email: cleanEmail,
        name: params.userName,
        role: isSuperAdminEmail(cleanEmail) ? 'SUPER_ADMIN' : 'USER',
      },
    });

    // Ensure Room exists
    const dbRoom = await client.room.findUnique({ where: { code: cleanRoomCode } });
    if (!dbRoom) return;

    await client.auctionParticipant.upsert({
      where: {
        roomCode_userEmail: {
          roomCode: cleanRoomCode,
          userEmail: cleanEmail,
        },
      },
      update: {
        userName: params.userName,
        franchiseCode: params.franchiseCode || null,
        role: params.role || 'TEAM_MEMBER',
        isCaptain: params.isCaptain || false,
      },
      create: {
        roomCode: cleanRoomCode,
        roomId: dbRoom.id,
        userEmail: cleanEmail,
        userName: params.userName,
        franchiseCode: params.franchiseCode || null,
        role: params.role || 'TEAM_MEMBER',
        isCaptain: params.isCaptain || false,
      },
    });
  }, undefined);
}

export async function getUserSessions(email: string, isAdmin: boolean = false): Promise<any[]> {
  return await safeDbOperation(async (client) => {
    const cleanEmail = email.trim().toLowerCase();

    if (isAdmin) {
      // Admins see all rooms
      const allRooms = await client.room.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 50,
        include: {
          squadPlayers: true,
          poolPlayers: true,
          participants: true,
        },
      });
      return allRooms;
    }

    // Returning user: query participations and rooms hosted
    const participations = await client.auctionParticipant.findMany({
      where: { userEmail: cleanEmail },
      include: {
        room: {
          include: {
            squadPlayers: true,
            poolPlayers: true,
            participants: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return participations.map((p) => p.room).filter(Boolean);
  }, []);
}

export const restoreRoomState = rehydrateRoomFromDb;
