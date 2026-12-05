import { NextRequest, NextResponse } from 'next/server';
import { getGlobalMasterData, updateGlobalPoolShortlist } from '@/server/globalMasterStore';
import { auctionEngine } from '@/server/auctionEngine';

export async function GET() {
  try {
    const data = getGlobalMasterData();
    return NextResponse.json({
      success: true,
      auctionPool: data.auctionPool,
      shortlistedCount: data.auctionPool.filter((p) => !!p.isShortlisted).length,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Failed to load shortlist' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { updates } = body || {};

    if (!Array.isArray(updates) || updates.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Missing shortlist updates array' },
        { status: 400 }
      );
    }

    const updatedMaster = updateGlobalPoolShortlist(updates);

    // Sync any LOBBY or PRE_START active rooms whose host hasn't started bidding yet
    try {
      const rooms = auctionEngine.getActiveRooms();
      for (const room of rooms) {
        if (room.phase === 'LOBBY' || room.auctionPhase === 'PRE_START') {
          const code = room.roomCode || room.code;
          if (!code) continue;
          const actor = room.auctioneerId || room.hostId;
          for (const u of updates) {
            if (u.name) {
              const found = room.allPlayers.find(
                (p) => p.name.trim().toLowerCase() === String(u.name).trim().toLowerCase()
              );
              if (found) {
                auctionEngine.toggleShortlist(code, actor, {
                  playerId: found.id,
                  shortlisted: !!u.isShortlisted,
                });
              }
            } else if (u.setCode) {
              auctionEngine.toggleShortlist(code, actor, {
                setCode: u.setCode,
                shortlisted: !!u.isShortlisted,
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Error syncing global shortlist into active rooms:', e);
    }

    return NextResponse.json({
      success: true,
      auctionPool: updatedMaster.auctionPool,
      shortlistedCount: updatedMaster.auctionPool.filter((p) => !!p.isShortlisted).length,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Failed to update global shortlist' },
      { status: 500 }
    );
  }
}
