'use client';


import { useEffect, useState, use, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Zap } from 'lucide-react';

type Room = {
  id: string;
  status: string;
  winner_name: string | null;
};

function PlayContent({ roomId }: { roomId: string }) {
  const searchParams = useSearchParams();
  const playerName = searchParams.get('name') || 'Player';
  const [room, setRoom] = useState<Room | null>(null);
  const [buzzing, setBuzzing] = useState(false);

  useEffect(() => {
    const fetchRoom = async () => {
      const { data } = await supabase.from('rooms').select('*').eq('id', roomId).single();
      if (data) setRoom(data);
    };
    fetchRoom();

    const channel = supabase
      .channel(`play-room-${roomId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        (payload) => {
          setRoom(payload.new as Room);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  const pressBuzzer = async () => {
    if (!room || room.status !== 'open' || room.winner_name || buzzing) return;
    setBuzzing(true);

    await supabase
      .from('rooms')
      .update({
        status: 'locked',
        winner_name: playerName,
        winner_time: new Date().toISOString(),
      })
      .eq('id', roomId)
      .eq('status', 'open');

    setBuzzing(false);
  };

  const isWinner = room?.winner_name === playerName;
  const isLockedByOther = room?.winner_name && room.winner_name !== playerName;
  const isOpen = room?.status === 'open' && !room?.winner_name;

  return (
    <main
      className={`min-h-screen flex flex-col items-center justify-between p-6 text-white transition-colors duration-300 ${
        isWinner ? 'bg-red-700' : 'bg-slate-950'
      }`}
    >
      <div className="w-full max-w-md flex justify-between items-center bg-black/30 px-5 py-3 rounded-xl border border-white/10">
        <span className="font-bold text-lg">{playerName}</span>
        <span className="text-slate-300 text-sm">Room: {roomId}</span>
      </div>

      {/* Big Red Buzzer */}
      <div className="flex flex-col items-center gap-6">
        <button
          onClick={pressBuzzer}
          disabled={!isOpen}
          className={`w-64 h-64 rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 transition-all duration-150 select-none ${
            isWinner
              ? 'bg-red-500 border-8 border-white shadow-[0_0_90px_rgba(255,255,255,0.9)] scale-105'
              : isOpen
              ? 'bg-red-600 hover:bg-red-500 active:scale-90 border-8 border-red-400 shadow-[0_0_60px_rgba(239,68,68,0.8)] cursor-pointer'
              : 'bg-slate-800 border-8 border-slate-700 text-slate-500 cursor-not-allowed'
          }`}
        >
          <Zap className="w-16 h-16" />
          <span>{isWinner ? 'FIRST!' : isOpen ? 'BUZZ!' : 'WAIT'}</span>
        </button>

        <p className="text-center text-lg font-semibold min-h-[2rem]">
          {isWinner && '🔴 Red light is ON! Give your answer!'}
          {isLockedByOther && `🔒 ${room?.winner_name} buzzed first!`}
          {isOpen && '🟢 Buzzer ready — press when the question ends!'}
          {!isWinner && !isLockedByOther && !isOpen && 'Waiting for the host to unlock the buzzer...'}
        </p>
      </div>

      <div className="text-xs text-white/50">ApexBuzz</div>
    </main>
  );
}

function PlayWrapper({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = use(params);
  return <PlayContent roomId={roomId} />;
}

export default function PlayPage({ params }: { params: Promise<{ roomId: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <PlayWrapper params={params} />
    </Suspense>
  );
}