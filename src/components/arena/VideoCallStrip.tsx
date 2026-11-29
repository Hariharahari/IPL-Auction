'use client';

import React, { useEffect, useRef, useState, memo } from 'react';
import { Crown, Gavel, Mic, MicOff, Video } from 'lucide-react';
import { useAuctionStore } from '@/store/auctionStore';
import { subscribeToMediaStream } from '@/lib/mediaStream';
import { FRANCHISES } from '@/data/franchises';
import {
  useRemoteVideoTrack,
  useLiveKitActiveSpeakers,
  useLiveKitParticipant,
} from '@/lib/livekitClient';
import { RemoteVideoTrack, Participant } from 'livekit-client';
import { RoomUser, FranchiseCode } from '@/types/auction';
import { FranchiseLogo } from '@/components/common/FranchiseLogo';
import { useIsSpeaking } from '@livekit/components-react';
import { AudioEqualizer } from '@/components/common/AudioEqualizer';

// Dedicated WebRTC Video Element for Remote Participants
const RemoteVideoElement = memo<{ track: RemoteVideoTrack }>(({ track }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    track.attach(el);
    el.play().catch(() => {});
    return () => {
      track.detach(el);
    };
  }, [track]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className="w-full h-full object-cover"
    />
  );
});

RemoteVideoElement.displayName = 'RemoteVideoElement';

/**
 * Dedicated active participant speaker watcher component.
 * ONLY rendered when participant is strictly defined and non-null,
 * guarding useIsSpeaking from ever receiving undefined or throwing
 * "No participant provided, make sure you are inside a participant context".
 */
const ActiveParticipantWatcher: React.FC<{
  participant: Participant;
  activeSpeakers: string[];
  userId: string;
  children: (isSpeaking: boolean) => React.ReactNode;
}> = ({ participant, activeSpeakers, userId, children }) => {
  const isSpeakingHook = useIsSpeaking(participant);
  const isSpeaking = isSpeakingHook || activeSpeakers.includes(userId) || !!participant.isSpeaking;
  return <>{children(isSpeaking)}</>;
};

/**
 * Safe speaker wrapper that falls back to activeSpeakers check if participant is undefined.
 */
const SafeParticipantSpeakerIndicator: React.FC<{
  participant?: Participant;
  activeSpeakers: string[];
  userId: string;
  children: (isSpeaking: boolean) => React.ReactNode;
}> = ({ participant, activeSpeakers, userId, children }) => {
  if (!participant) {
    const isSpeakingFallback = activeSpeakers.includes(userId);
    return <>{children(isSpeakingFallback)}</>;
  }
  return (
    <ActiveParticipantWatcher
      participant={participant}
      activeSpeakers={activeSpeakers}
      userId={userId}
    >
      {children}
    </ActiveParticipantWatcher>
  );
};

// Sub-component for Other Connected Participants
const ParticipantTile = memo<{
  user: RoomUser;
  activeSpeakers: string[];
  activeCameras: Array<{ userId: string; isCameraActive: boolean }>;
}>(({ user, activeSpeakers, activeCameras }) => {
  const team = user.franchiseCode ? FRANCHISES[user.franchiseCode as FranchiseCode] : null;
  const track = useRemoteVideoTrack(user.id);
  const hasCamera = !!track || activeCameras.some((c) => c.userId === user.id && c.isCameraActive);
  const participant = useLiveKitParticipant(user.id);

  return (
    <SafeParticipantSpeakerIndicator
      participant={participant}
      activeSpeakers={activeSpeakers}
      userId={user.id}
    >
      {(isSpeaking) => (
        <div
          className={`relative aspect-video h-[92px] rounded-xl overflow-hidden bg-slate-900 border transition shadow shrink-0 flex items-center justify-center ${
            isSpeaking
              ? 'border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.65)]'
              : hasCamera
              ? 'border-emerald-500/60 shadow-emerald-900/10'
              : 'border-slate-800/80 hover:border-slate-700'
          }`}
        >
          {track ? (
            <RemoteVideoElement track={track} />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 p-2 text-center relative overflow-hidden">
              {/* Ambient Franchise Glow */}
              {team && (
                <div
                  className={`absolute inset-0 blur-xl pointer-events-none ${
                    isSpeaking ? 'opacity-30' : 'opacity-15'
                  }`}
                  style={{ backgroundColor: isSpeaking ? '#34D399' : team.primaryColor }}
                />
              )}

              {user.franchiseCode ? (
                <div
                  className={`relative z-10 flex items-center justify-center ${
                    isSpeaking ? 'rounded-2xl ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]' : ''
                  }`}
                >
                  <div
                    className={`absolute -inset-1 rounded-2xl blur-sm ${
                      isSpeaking ? 'bg-emerald-400 opacity-80' : 'opacity-60'
                    }`}
                    style={{ backgroundColor: isSpeaking ? '#34D399' : team?.primaryColor || '#3B82F6' }}
                  />
                  <FranchiseLogo code={user.franchiseCode} size="md" className="relative shadow-lg ring-1 ring-white/10" />
                </div>
              ) : user.role === 'AUCTIONEER' ? (
                <div
                  className={`relative z-10 w-9 h-9 rounded-xl bg-amber-500/20 border flex items-center justify-center shadow-lg ${
                    isSpeaking
                      ? 'border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                      : 'border-amber-400/40'
                  }`}
                >
                  <Gavel className={`w-5 h-5 ${isSpeaking ? 'text-emerald-400' : 'text-amber-400'}`} />
                </div>
              ) : (
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-md border ${
                    isSpeaking
                      ? 'ring-2 ring-emerald-400 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                      : 'border-slate-700'
                  }`}
                  style={{
                    backgroundColor: isSpeaking ? '#059669' : team ? team.primaryColor : '#475569',
                  }}
                >
                  {user.name.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="flex items-center gap-1 mt-1 max-w-[110px] relative z-10">
                <span className="text-[10px] font-semibold text-slate-300 truncate">
                  {user.name}
                </span>
                {isSpeaking && <AudioEqualizer />}
              </div>
            </div>
          )}

          {/* Franchise Tag */}
          <div className="absolute top-1 left-1 bg-slate-950/80 text-[8px] font-bold px-1.5 py-0.2 rounded border border-slate-800 flex items-center gap-1 text-slate-400">
            {team ? <span style={{ color: team.primaryColor }}>{team.code}</span> : <span>Lobby</span>}
          </div>

          {/* Hand Raised Badge */}
          {user.handRaised && (
            <div className="absolute top-1 right-1 bg-amber-500 text-slate-950 font-black text-[9px] px-1.5 py-0.5 rounded-full flex items-center gap-0.5 shadow-lg shadow-amber-500/50 ring-2 ring-amber-300 animate-bounce">
              <span>✋</span>
              <span className="text-[8px] font-black uppercase">Hand Up</span>
            </div>
          )}

          {/* Camera Live Indicator */}
          {hasCamera && (
            <div className="absolute bottom-1 left-1 bg-emerald-500/90 text-slate-950 text-[7px] font-black px-1 rounded flex items-center gap-0.5 shadow">
              <Video className="w-2 h-2" />
              <span>CAM</span>
            </div>
          )}

          {/* Speaking / Mic Status Indicator */}
          <div className="absolute bottom-1 right-1 bg-slate-950/80 px-1 py-0.5 rounded text-[8px] flex items-center gap-0.5 border border-slate-800">
            {isSpeaking ? (
              <Mic className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
            ) : (
              <MicOff className="w-2.5 h-2.5 text-slate-500" />
            )}
          </div>
        </div>
      )}
    </SafeParticipantSpeakerIndicator>
  );
});

ParticipantTile.displayName = 'ParticipantTile';

// Sub-component for Auctioneer Tile
const AuctioneerTile = memo<{
  isAuctioneer: boolean;
  auctioneerUser: RoomUser | null;
  auctioneerId?: string | null;
  isCameraActive: boolean;
  localStream: MediaStream | null;
  userName?: string;
  isMounted: boolean;
  activeSpeakers: string[];
  micRoute: string;
}>(({
  isAuctioneer,
  auctioneerUser,
  auctioneerId,
  isCameraActive,
  localStream,
  userName,
  isMounted,
  activeSpeakers,
  micRoute,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const auctioneerTrack = useRemoteVideoTrack(!isAuctioneer && auctioneerId ? auctioneerId : undefined);
  const participant = useLiveKitParticipant(auctioneerId || undefined);

  useEffect(() => {
    if (localVideoRef.current) {
      if (localStream && isCameraActive && isAuctioneer) {
        localVideoRef.current.srcObject = localStream;
        localVideoRef.current.play().catch(() => {});
      } else {
        localVideoRef.current.srcObject = null;
      }
    }
  }, [localStream, isCameraActive, isAuctioneer]);

  return (
    <SafeParticipantSpeakerIndicator
      participant={participant}
      activeSpeakers={activeSpeakers}
      userId={auctioneerId || ''}
    >
      {(isSpeaking) => (
        <div
          className={`relative aspect-video h-[92px] rounded-xl overflow-hidden bg-slate-900 border-2 transition shadow-lg shrink-0 flex items-center justify-center ${
            isSpeaking
              ? 'border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.65)]'
              : isAuctioneer
              ? 'border-amber-400 ring-2 ring-amber-500/30 shadow-amber-500/20'
              : 'border-amber-500/50 shadow-amber-500/10'
          }`}
        >
          {isMounted && isAuctioneer && isCameraActive && localStream ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
          ) : !isAuctioneer && auctioneerTrack ? (
            <RemoteVideoElement track={auctioneerTrack} />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-amber-950/20 to-slate-950 p-2 text-center relative overflow-hidden">
              {/* Ambient Gold / Emerald Glow */}
              <div
                className={`absolute inset-0 blur-xl pointer-events-none ${
                  isSpeaking ? 'bg-emerald-500/20' : 'bg-amber-500/10'
                }`}
              />
              <div className="relative z-10 flex items-center justify-center">
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center text-slate-950 shadow-lg ${
                    isSpeaking
                      ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                      : 'shadow-amber-500/30 ring-2 ring-amber-400/50'
                  }`}
                >
                  <Gavel className="w-5 h-5 text-slate-950" />
                </div>
                <div className="absolute -bottom-1 -right-1 bg-amber-400 text-slate-950 p-0.5 rounded-full shadow">
                  <Crown className="w-2.5 h-2.5" />
                </div>
              </div>
              <div className="flex items-center gap-1 mt-1 max-w-[110px] relative z-10" suppressHydrationWarning>
                <span className="text-[10px] font-bold text-amber-300 truncate">
                  {isMounted
                    ? isAuctioneer
                      ? `${userName} (You)`
                      : auctioneerUser
                      ? auctioneerUser.name
                      : 'Auctioneer'
                    : 'Auctioneer'}
                </span>
                {isSpeaking && <AudioEqualizer />}
              </div>
            </div>
          )}

          {/* Live Broadcast Badge */}
          <div className="absolute top-1 left-1 bg-amber-500 text-slate-950 text-[8px] font-black px-1.5 py-0.2 rounded flex items-center gap-1 shadow">
            <Crown className="w-2.5 h-2.5" />
            <span>AUCTIONEER</span>
          </div>

          {/* Mic Status */}
          <div className="absolute bottom-1 right-1 bg-slate-950/80 px-1 py-0.5 rounded text-[8px] flex items-center gap-0.5 border border-slate-800">
            {isSpeaking ? (
              <Mic className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
            ) : isMounted && isAuctioneer ? (
              micRoute === 'MUTED' ? (
                <MicOff className="w-2.5 h-2.5 text-rose-400" />
              ) : (
                <Mic className="w-2.5 h-2.5 text-blue-400" />
              )
            ) : (
              <MicOff className="w-2.5 h-2.5 text-slate-500" />
            )}
          </div>
        </div>
      )}
    </SafeParticipantSpeakerIndicator>
  );
});

AuctioneerTile.displayName = 'AuctioneerTile';

// Sub-component for Local User Tile (when not auctioneer)
const LocalUserTile = memo<{
  userId: string;
  userName: string;
  franchiseCode?: FranchiseCode | null;
  isCameraActive: boolean;
  localStream: MediaStream | null;
  isHandRaised?: boolean;
  micRoute: string;
  activeSpeakers: string[];
}>(({
  userId,
  userName,
  franchiseCode,
  isCameraActive,
  localStream,
  isHandRaised,
  micRoute,
  activeSpeakers,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const participant = useLiveKitParticipant(userId);
  const franchise = franchiseCode && FRANCHISES[franchiseCode] ? FRANCHISES[franchiseCode] : null;

  useEffect(() => {
    if (localVideoRef.current) {
      if (localStream && isCameraActive) {
        localVideoRef.current.srcObject = localStream;
        localVideoRef.current.play().catch(() => {});
      } else {
        localVideoRef.current.srcObject = null;
      }
    }
  }, [localStream, isCameraActive]);

  return (
    <SafeParticipantSpeakerIndicator
      participant={participant}
      activeSpeakers={activeSpeakers}
      userId={userId}
    >
      {(isSpeaking) => (
        <div
          className={`relative aspect-video h-[92px] rounded-xl overflow-hidden bg-slate-900 border transition shadow-lg shrink-0 flex items-center justify-center ${
            isSpeaking
              ? 'border-emerald-400 ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.65)]'
              : isCameraActive
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-slate-800'
          }`}
        >
          {isCameraActive && localStream ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 p-2 text-center relative overflow-hidden">
              {/* Ambient Franchise Glow */}
              {franchise && (
                <div
                  className={`absolute inset-0 blur-xl pointer-events-none ${
                    isSpeaking ? 'opacity-30' : 'opacity-20'
                  }`}
                  style={{ backgroundColor: isSpeaking ? '#34D399' : franchise.primaryColor }}
                />
              )}

              {franchiseCode ? (
                <div
                  className={`relative z-10 flex items-center justify-center ${
                    isSpeaking ? 'rounded-2xl ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]' : ''
                  }`}
                >
                  <div
                    className={`absolute -inset-1 rounded-2xl blur-sm ${
                      isSpeaking ? 'bg-emerald-400 opacity-80' : 'opacity-60'
                    }`}
                    style={{ backgroundColor: isSpeaking ? '#34D399' : franchise?.primaryColor || '#3B82F6' }}
                  />
                  <FranchiseLogo code={franchiseCode} size="md" className="relative shadow-lg ring-1 ring-white/10" />
                </div>
              ) : (
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-md border ${
                    isSpeaking
                      ? 'ring-2 ring-emerald-400 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                      : 'border-slate-700'
                  }`}
                  style={{
                    backgroundColor: isSpeaking ? '#059669' : '#3B82F6',
                  }}
                  suppressHydrationWarning
                >
                  {(userName || 'U').charAt(0).toUpperCase()}
                </div>
              )}

              <div className="flex items-center gap-1 mt-1 max-w-[110px] relative z-10" suppressHydrationWarning>
                <span className="text-[10px] font-bold text-slate-200 truncate">
                  {userName} (You)
                </span>
                {isSpeaking && <AudioEqualizer />}
              </div>
            </div>
          )}

          {/* Franchise Tag */}
          <div
            className="absolute top-1 left-1 bg-slate-950/80 text-[8px] font-bold px-1.5 py-0.2 rounded border border-slate-800 flex items-center gap-1 text-slate-300"
            suppressHydrationWarning
          >
            {franchise ? (
              <span style={{ color: franchise.primaryColor }}>
                {franchise.code} Table
              </span>
            ) : (
              <span>Spectator</span>
            )}
          </div>

          {/* Hand Raised Badge */}
          {isHandRaised && (
            <div className="absolute top-1 right-1 bg-amber-500 text-slate-950 font-black text-[9px] px-1.5 py-0.5 rounded-full flex items-center gap-0.5 shadow-lg shadow-amber-500/50 ring-2 ring-amber-300 animate-bounce">
              <span>✋</span>
              <span className="text-[8px] font-black uppercase">Hand Up</span>
            </div>
          )}

          {/* Mic Status */}
          <div className="absolute bottom-1 right-1 bg-slate-950/80 px-1 py-0.5 rounded text-[8px] flex items-center gap-0.5 border border-slate-800">
            {isSpeaking ? (
              <Mic className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
            ) : micRoute === 'MUTED' ? (
              <MicOff className="w-2.5 h-2.5 text-rose-400" />
            ) : (
              <Mic className="w-2.5 h-2.5 text-blue-400" />
            )}
          </div>
        </div>
      )}
    </SafeParticipantSpeakerIndicator>
  );
});

LocalUserTile.displayName = 'LocalUserTile';

export const VideoCallStrip: React.FC = memo(() => {
  const {
    room,
    userId,
    userName,
    role,
    franchiseCode,
    isCameraActive,
    activeCameras,
    micRoute,
    isHandRaised,
  } = useAuctionStore();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const activeSpeakers = useLiveKitActiveSpeakers();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToMediaStream((stream) => {
      setLocalStream(stream);
    });
    return unsubscribe;
  }, []);

  const isAuctioneer = role === 'AUCTIONEER' || room?.auctioneerId === userId;
  const auctioneerUser = room?.auctioneerId && room?.users ? room.users[room.auctioneerId] : null;

  // Build list of other participants safely
  const otherUsers = room?.users
    ? Object.values(room.users).filter(
        (u) => u?.id !== userId && u?.id !== room?.auctioneerId && u?.isOnline
      )
    : [];

  return (
    <div className="w-full flex items-center gap-2.5 overflow-x-auto py-1 px-1 scrollbar-thin scrollbar-thumb-slate-800 shrink-0">
      {/* 1. AUCTIONEER TILE */}
      <AuctioneerTile
        isAuctioneer={isAuctioneer}
        auctioneerUser={auctioneerUser}
        auctioneerId={room?.auctioneerId}
        isCameraActive={isCameraActive}
        localStream={localStream}
        userName={userName}
        isMounted={isMounted}
        activeSpeakers={activeSpeakers}
        micRoute={micRoute}
      />

      {/* 2. LOCAL USER TILE (If mounted and not auctioneer) */}
      {isMounted && !isAuctioneer && (
        <LocalUserTile
          userId={userId}
          userName={userName}
          franchiseCode={franchiseCode}
          isCameraActive={isCameraActive}
          localStream={localStream}
          isHandRaised={isHandRaised}
          micRoute={micRoute}
          activeSpeakers={activeSpeakers}
        />
      )}

      {/* 3. CONNECTED PARTICIPANTS / TEAMS */}
      {otherUsers.map((u) => (
        <ParticipantTile
          key={u.id}
          user={u}
          activeSpeakers={activeSpeakers}
          activeCameras={activeCameras || []}
        />
      ))}
    </div>
  );
});

VideoCallStrip.displayName = 'VideoCallStrip';
