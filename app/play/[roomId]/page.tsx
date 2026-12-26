'use client';

import { useEffect, useState, use, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Zap, Timer, Send, CheckCircle2 } from 'lucide-react';

type Room = {
  id: string;
  status: string;
  winner_name: string | null;
  current_question: string | null;
  question_started_at: string | null;
  submitted_answer: string | null;
};

function PlayContent({ roomId }: { roomId: string }) {
  const searchParams = useSearchParams();
  const playerName = searchParams.get('name') || 'Player';
  const [room, setRoom] = useState<Room | null>(null);
  const [buzzing, setBuzzing] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [answerText, setAnswerText] = useState('');
  const [sendingAnswer, setSendingAnswer] = useState(false);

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
          const updated = payload.new as Room;
          setRoom(updated);
          if (!updated.winner_name) {
            setAnswerText('');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  useEffect(() => {
    if (!room?.question_started_at || room.status !== 'open' || room.winner_name) {
      return;
    }

    const updateTimer = () => {
      const startMs = new Date(room.question_started_at as string).getTime();
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      const remaining = Math.max(0, 30 - elapsedSec);
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 250);
    return () => clearInterval(interval);
  }, [room?.question_started_at, room?.status, room?.winner_name]);

  const pressBuzzer = async () => {
    if (!room || room.status !== 'open' || room.winner_name || buzzing || timeLeft === 0) return;
    setBuzzing(true);

    await supabase
      .from('rooms')
      .update({
        status: 'locked',
        winner_name: playerName,
        winner_time: new Date().toISOString(),
        submitted_answer: null,
      })
      .eq('id', roomId)
      .eq('status', 'open');

    setBuzzing(false);
  };

  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerText.trim() || sendingAnswer) return;
    setSendingAnswer(true);

    await supabase
      .from('rooms')
      .update({ submitted_answer: answerText.trim() })
      .eq('id', roomId);

    setSendingAnswer(false);
  };

  const isWinner = room?.winner_name === playerName;
  const isLockedByOther = room?.winner_name && room.winner_name !== playerName;
  const isOpen = room?.status === 'open' && !room?.winner_name && timeLeft > 0;

  return (
    <main
      className={`min-h-screen flex flex-col items-center justify-between p-6 text-white transition-colors duration-300 ${
        isWinner ? 'bg-red-700' : 'bg-slate-950'
      }`}
    >
      {/* Top Bar */}
      <div className="w-full max-w-md flex justify-between items-center bg-black/30 px-5 py-3 rounded-xl border border-white/10">
        <span className="font-bold text-lg">{playerName}</span>
        <span className="text-slate-300 text-sm">Room: {roomId}</span>
      </div>

      {/* Live Question & Timer Card */}
      <div className="w-full max-w-md space-y-4 text-center">
        {room?.current_question && (
          <div className="bg-slate-900/90 border border-slate-700 rounded-2xl p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">
                Live Question
              </span>
              {room.status === 'open' && !room.winner_name && (
                <span
                  className={`flex items-center gap-1 text-sm font-black tabular-nums px-2.5 py-0.5 rounded-full ${
                    timeLeft <= 5
                      ? 'bg-red-500/20 text-red-400 animate-pulse'
                      : 'bg-emerald-500/20 text-emerald-400'
                  }`}
                >
                  <Timer className="w-4 h-4" />
                  {timeLeft}s
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-white leading-snug">
              {room.current_question}
            </h2>
          </div>
        )}
      </div>

      {/* Big Red Buzzer OR Winner Answer Box */}
      <div className="w-full max-w-md flex flex-col items-center gap-5">
        {isWinner ? (
          <div className="w-full bg-black/35 border-2 border-white/40 rounded-3xl p-6 space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2 text-amber-300 font-black text-2xl">
              <Zap className="w-7 h-7 fill-amber-300" />
              YOU BUZZED FIRST!
            </div>

            {room?.submitted_answer ? (
              <div className="bg-emerald-600/30 border border-emerald-400 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-center gap-2 text-emerald-300 font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                  Answer Sent!
                </div>
                <p className="text-xl font-black text-white">{room.submitted_answer}</p>
              </div>
            ) : (
              <form onSubmit={submitAnswer} className="space-y-3">
                <p className="text-sm text-white/90 font-medium">
                  Type your answer below to send it to the Host:
                </p>
                <input
                  type="text"
                  placeholder="Write your answer..."
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  autoFocus
                  required
                  className="w-full px-4 py-3.5 rounded-xl bg-white text-slate-950 font-bold placeholder-slate-500 focus:outline-none focus:ring-4 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  disabled={sendingAnswer}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-lg transition active:scale-95 disabled:opacity-50"
                >
                  <Send className="w-5 h-5" />
                  {sendingAnswer ? 'Sending...' : 'Send Answer'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <button
            onClick={pressBuzzer}
            disabled={!isOpen}
            className={`w-64 h-64 rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 transition-all duration-150 select-none ${
              isOpen
                ? 'bg-red-600 hover:bg-red-500 active:scale-90 border-8 border-red-400 shadow-[0_0_60px_rgba(239,68,68,0.8)] cursor-pointer'
                : 'bg-slate-800 border-8 border-slate-700 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Zap className="w-16 h-16" />
            <span>{isOpen ? 'BUZZ!' : timeLeft === 0 && room?.status === 'open' ? 'TIME UP' : 'WAIT'}</span>
          </button>
        )}

        <p className="text-center text-lg font-semibold min-h-[2rem]">
          {isLockedByOther && `🔒 ${room?.winner_name} buzzed first!`}
          {isOpen && '🟢 Buzzer ready — press when you know the answer!'}
          {!isWinner &&
            !isLockedByOther &&
            !isOpen &&
            (timeLeft === 0 && room?.status === 'open'
              ? '⏰ Time is up! Waiting for next question...'
              : 'Waiting for the host to display a question...')}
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