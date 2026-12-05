import { NextRequest, NextResponse } from 'next/server';
import { AuctionEngine } from '@/server/auctionEngine';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const body = await req.json();
    const { requesterId, playerId, setCode, shortlisted } = body || {};

    const engine = AuctionEngine.getInstance();
    const res = engine.toggleShortlist(code, requesterId || '', {
      playerId,
      setCode,
      shortlisted,
    });

    if (!res.success) {
      return NextResponse.json(res, { status: 403 });
    }
    return NextResponse.json(res);
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Shortlist update failed' },
      { status: 500 }
    );
  }
}
