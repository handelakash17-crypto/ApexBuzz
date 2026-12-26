'use client';

import { useEffect, useState, use, useRef, Suspense } from 'react';
import { supabase } from '@/lib/supabase';
import { QRCodeCanvas } from 'qrcode.react';
import confetti from 'canvas-confetti';
import {
  Unlock,
  RotateCcw,
  Trophy,
  Zap,
  Check,
  X,
  Timer,
  Play,
  Pause,
  Send,
  QrCode,
  Flag,
  ArrowLeft,
  Volume2,
  VolumeX,
  Trash2,
} from 'lucide-react';

type Player = {
  id: string;
  name: string;
  score: number;
};

type Room = {
  id: string;
  status: string;
  winner_name: string | null;
  current_question: string | null;
  question_started_at: string | null;
  submitted_answer: string | null;
};

const ROUNDS = [
  { name: 'Normal', plus: 10, minus: -5, color: 'bg-blue-600/20 text-blue-400 border-blue-500/40' },
  { name: 'Bouncer', plus: 20, minus: -10, color: 'bg-purple-600/20 text-purple-400 border-purple-500/40' },
  { name: 'Googly', plus: 30, minus: -15, color: 'bg-amber-600/20 text-amber-400 border-amber-500/40' },
  { name: 'Powerplay', plus: 50, minus: -25, color: 'bg-red-600/20 text-red-400 border-red-500/40' },
];

const TIMER_OPTIONS = [10, 15, 30, 60];

function HostContent({ roomId }: { roomId: string }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedRound, setSelectedRound] = useState(ROUNDS[0]);
  const [questionInput, setQuestionInput] = useState('');
  const [showQR, setShowQR] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [timerDuration, setTimerDuration] = useState(30);
  const [timeLeft, setTimeLeft] = useState(30);
  const [timerRunning, setTimerRunning] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const joinUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?room=${roomId}` : '';

  const getAudioCtx = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }
    return audioCtxRef.current;
  };

  const fireConfetti = () => {
    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.6 },
    });
  };

  const firePodiumConfetti = () => {
    confetti({
      particleCount: 120,
      angle: 60,
      spread: 65,
      origin: { x: 0, y: 0.65 },
    });
    confetti({
      particleCount: 120,
      angle: 120,
      spread: 65,
      origin: { x: 1, y: 0.65 },
    });
  };

  const playBuzzerSound = () => {
    if (isMuted) return;
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.5);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch {}
  };

  const playCorrectSound = () => {
    if (isMuted) return;
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12);
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.24);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch {}
  };

  const playWrongSound = () => {
    if (isMuted) return;
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      osc.frequency.setValueAtTime(130, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {}
  };

  const playTickSound = () => {
    if (isMuted) return;
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {}
  };

  useEffect(() => {
    if (!timerRunning) return;
    if (timeLeft === 0) {
      setTimerRunning(false);
      playWrongSound();
      return;
    }
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next > 0 && next <= 5) playTickSound();
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timeLeft, isMuted]);

  useEffect(() => {
    const fetchData = async () => {
      const { data: roomData } = await supabase.from('rooms').select('*').eq('id', roomId).single();
      if (roomData) setRoom(roomData);

      const { data: playerData } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', roomId)
        .order('score', { ascending: false });
      if (playerData) setPlayers(playerData);
    };

    fetchData();

    const roomChannel = supabase
      .channel(`room-${roomId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        (payload) => {
          const updated = payload.new as Room;
          setRoom(updated);
          if (updated.winner_name) {
            playBuzzerSound();
            setTimerRunning(false);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
        () => {
          fetchData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(roomChannel);
    };
  }, [roomId]);

  const handleSelectDuration = (sec: number) => {
    setTimerDuration(sec);
    setTimeLeft(sec);
    setTimerRunning(false);
  };

  const displayQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim()) return;

    const now = new Date().toISOString();
    setTimeLeft(timerDuration);
    setTimerRunning(true);

    await supabase
      .from('rooms')
      .update({
        current_question: questionInput.trim(),
        question_started_at: now,
        status: 'open',
        winner_name: null,
        winner_time: null,
        submitted_answer: null,
      })
      .eq('id', roomId);
  };

  const unlockBuzzer = async () => {
    const now = new Date().toISOString();
    setTimeLeft(timerDuration);
    setTimerRunning(true);
    await supabase
      .from('rooms')
      .update({
        status: 'open',
        winner_name: null,
        winner_time: null,
        question_started_at: now,
        submitted_answer: null,
      })
      .eq('id', roomId);
  };

  const resetBuzzer = async () => {
    setTimeLeft(timerDuration);
    setTimerRunning(false);
    setQuestionInput('');
    await supabase
      .from('rooms')
      .update({
        status: 'waiting',
        winner_name: null,
        winner_time: null,
        current_question: null,
        question_started_at: null,
        submitted_answer: null,
      })
      .eq('id', roomId);
  };

  const updateScore = async (playerId: string, currentScore: number, isCorrect: boolean) => {
    const delta = isCorrect ? selectedRound.plus : selectedRound.minus;
    if (isCorrect) {
      playCorrectSound();
      fireConfetti();
    } else {
      playWrongSound();
    }
    await supabase
      .from('players')
      .update({ score: currentScore + delta })
      .eq('id', playerId);
  };

  const kickPlayer = async (playerId: string, playerName: string) => {
    const confirmed = window.confirm(`Remove ${playerName} from the room?`);
    if (!confirmed) return;

    await supabase.from('players').delete().eq('id', playerId);
    setPlayers((prev) => prev.filter((p) => p.id !== playerId));
  };

  const finishGame = () => {
    setTimerRunning(false);
    setGameOver(true);
    playCorrectSound();
    firePodiumConfetti();
    setTimeout(firePodiumConfetti, 600);
  };

  if (gameOver) {
    const first = players[0];
    const second = players[1];
    const third = players[2];

    return (
      <main className="min-h-screen bg-slate-950 text-white p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-4xl space-y-8 text-center">
          <div className="space-y-2">
            <Trophy className="w-16 h-16 text-amber-400 mx-auto animate-bounce" />
            <h1 className="text-5xl font-black bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 bg-clip-text text-transparent">
              Game Over!
            </h1>
            <p className="text-slate-400">Final Standings — Room {roomId}</p>
          </div>

          <div className="flex items-end justify-center gap-4 pt-6 min-h-[260px]">
            {second && (
              <div className="flex flex-col items-center w-1/3 max-w-[180px]">
                <p className="font-bold text-lg truncate w-full">{second.name}</p>
                <p className="text-slate-300 font-black text-xl mb-2">{second.score} pts</p>
                <div className="w-full h-32 bg-gradient-to-t from-slate-600 to-slate-400 rounded-t-2xl flex items-center justify-center text-4xl font-black text-slate-950 shadow-lg">
                  2nd
                </div>
              </div>
            )}

            {first && (
              <div className="flex flex-col items-center w-1/3 max-w-[200px]">
                <p className="font-black text-2xl text-amber-400 truncate w-full">👑 {first.name}</p>
                <p className="text-amber-300 font-black text-2xl mb-2">{first.score} pts</p>
                <div className="w-full h-44 bg-gradient-to-t from-amber-600 to-yellow-400 rounded-t-2xl flex items-center justify-center text-5xl font-black text-slate-950 shadow-[0_0_40px_rgba(251,191,36,0.5)]">
                  1st
                </div>
              </div>
            )}

            {third && (
              <div className="flex flex-col items-center w-1/3 max-w-[180px]">
                <p className="font-bold text-lg truncate w-full">{third.name}</p>
                <p className="text-orange-300 font-black text-xl mb-2">{third.score} pts</p>
                <div className="w-full h-24 bg-gradient-to-t from-orange-800 to-orange-500 rounded-t-2xl flex items-center justify-center text-3xl font-black text-slate-950 shadow-lg">
                  3rd
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <button
              onClick={firePodiumConfetti}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold transition active:scale-95"
            >
              🎉 Celebrate Again
            </button>
            <button
              onClick={() => setGameOver(false)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold transition active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
              Back to Game
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white p-4 md:p-6">
      <div className="w-full space-y-5">
        {/* Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <div>
            <p className="text-slate-400 text-xs uppercase tracking-wider">Room Code</p>
            <h1 className="text-4xl font-black tracking-widest text-amber-400">{roomId}</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setIsMuted((prev) => !prev)}
              className={`flex items-center gap-2 px-4 py-3 rounded-xl font-bold transition active:scale-95 border ${
                isMuted
                  ? 'bg-red-600/20 text-red-400 border-red-500/40 hover:bg-red-600/30'
                  : 'bg-slate-800 text-emerald-400 border-slate-700 hover:bg-slate-700'
              }`}
              title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              {isMuted ? 'Muted' : 'Sound On'}
            </button>
            <button
              onClick={() => setShowQR((prev) => !prev)}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 font-bold transition active:scale-95"
            >
              <QrCode className="w-5 h-5" />
              {showQR ? 'Hide QR' : 'Show QR'}
            </button>
            <button
              onClick={unlockBuzzer}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-bold transition active:scale-95"
            >
              <Unlock className="w-5 h-5" />
              Unlock Only
            </button>
            <button
              onClick={resetBuzzer}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold transition active:scale-95"
            >
              <RotateCcw className="w-5 h-5" />
              Clear & Reset
            </button>
            <button
              onClick={finishGame}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold transition active:scale-95"
            >
              <Flag className="w-5 h-5" />
              Finish Game
            </button>
          </div>
        </div>

        {/* QR Code Card */}
        {showQR && joinUrl && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col items-center gap-3">
            <p className="text-sm text-slate-300 font-semibold">
              Scan with your phone camera to join Room <span className="text-amber-400">{roomId}</span>
            </p>
            <div className="bg-white p-4 rounded-2xl">
              <QRCodeCanvas value={joinUrl} size={180} />
            </div>
            <p className="text-xs text-slate-500 break-all">{joinUrl}</p>
          </div>
        )}

        {/* Display Question Form */}
        <form
          onSubmit={displayQuestion}
          className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3"
        >
          <label className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">
            Question Display (Auto-starts {timerDuration}s Timer & Opens Buzzer)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Type your quiz question here..."
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-500 focus:outline-none text-white placeholder-slate-500"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold transition active:scale-95"
            >
              <Send className="w-4 h-4" />
              Display & Start
            </button>
          </div>
        </form>

        {/* Round Selector & Custom Timer */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3">
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
              Select Round (Points: +{selectedRound.plus} / {selectedRound.minus})
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ROUNDS.map((r) => (
                <button
                  key={r.name}
                  onClick={() => setSelectedRound(r)}
                  className={`py-2 px-3 rounded-xl text-sm font-bold border transition ${
                    selectedRound.name === r.name
                      ? `${r.color} ring-2 ring-white/40`
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {r.name} (+{r.plus}/{r.minus})
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Timer className={`w-8 h-8 ${timeLeft <= 5 ? 'text-red-500 animate-pulse' : 'text-amber-400'}`} />
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Countdown</p>
                  <p className={`text-4xl font-black tabular-nums ${timeLeft <= 5 ? 'text-red-500' : 'text-white'}`}>
                    {timeLeft}s
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTimerRunning((prev) => !prev)}
                  className={`p-3 rounded-xl font-bold transition active:scale-95 ${
                    timerRunning ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                  title={timerRunning ? 'Pause' : 'Start'}
                >
                  {timerRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
                <button
                  onClick={() => {
                    setTimerRunning(false);
                    setTimeLeft(timerDuration);
                  }}
                  className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 transition active:scale-95"
                  title="Reset Timer"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Custom Timer Selector */}
            <div className="flex gap-2">
              {TIMER_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  onClick={() => handleSelectDuration(sec)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition ${
                    timerDuration === sec
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active Question & Winner Display */}
        <div
          className={`rounded-3xl p-8 text-center border-2 transition-all duration-300 space-y-4 ${
            room?.winner_name
              ? 'bg-red-600/20 border-red-500 shadow-[0_0_60px_rgba(239,68,68,0.6)] animate-pulse'
              : room?.status === 'open'
              ? 'bg-emerald-950/40 border-emerald-500/60'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          {room?.current_question && (
            <div className="bg-black/30 px-6 py-4 rounded-2xl border border-white/10">
              <p className="text-xs text-amber-400 uppercase tracking-wider mb-1">Current Question</p>
              <h3 className="text-2xl md:text-3xl font-bold text-white">{room.current_question}</h3>
            </div>
          )}

          {room?.winner_name ? (
            <div className="space-y-2">
              <Zap className="w-12 h-12 text-red-500 mx-auto" />
              <p className="text-red-400 font-semibold tracking-wider uppercase">
                Buzzed First! ({selectedRound.name} Round)
              </p>
              <h2 className="text-5xl font-black text-white">{room.winner_name}</h2>
              {room.submitted_answer ? (
                <div className="mt-4 inline-block bg-black/50 border border-amber-400/60 px-6 py-3 rounded-2xl">
                  <p className="text-xs text-amber-300 uppercase tracking-wider mb-1">Submitted Answer</p>
                  <p className="text-3xl font-black text-amber-400">{room.submitted_answer}</p>
                </div>
              ) : (
                <p className="text-sm text-white/70 mt-2 animate-pulse">
                  Waiting for {room.winner_name} to type their answer...
                </p>
              )}
            </div>
          ) : room?.status === 'open' ? (
            <p className="text-emerald-400 text-xl font-bold">
              🟢 Buzzer is Live! Waiting for players...
            </p>
          ) : (
            <p className="text-slate-400 text-lg font-medium">
              Type a question above and press &ldquo;Display &amp; Start&rdquo;
            </p>
          )}
        </div>

        {/* Leaderboard */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-lg">
            <Trophy className="w-5 h-5" />
            <span>Live Scoreboard ({players.length} Players)</span>
          </div>

          {players.length === 0 ? (
            <p className="text-slate-500 text-center py-6">
              No players yet... share Room Code {roomId} to join!
            </p>
          ) : (
            <div className="space-y-3">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${
                    room?.winner_name === p.name
                      ? 'bg-red-600/20 border-red-500'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 font-bold w-6">#{idx + 1}</span>
                    <span className="font-bold text-lg">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-black text-amber-400 min-w-[3rem] text-right mr-2">
                      {p.score}
                    </span>
                    <button
                      onClick={() => updateScore(p.id, p.score, true)}
                      title={`+${selectedRound.plus}`}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white font-bold text-sm transition"
                    >
                      <Check className="w-4 h-4" />+{selectedRound.plus}
                    </button>
                    <button
                      onClick={() => updateScore(p.id, p.score, false)}
                      title={`${selectedRound.minus}`}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white font-bold text-sm transition"
                    >
                      <X className="w-4 h-4" />{selectedRound.minus}
                    </button>
                    <button
                      onClick={() => kickPlayer(p.id, p.name)}
                      title={`Kick ${p.name}`}
                      className="p-2 rounded-lg bg-slate-800 text-slate-400 hover:bg-red-600 hover:text-white transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function HostWrapper({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = use(params);
  return <HostContent roomId={roomId} />;
}

export default function HostPage({ params }: { params: Promise<{ roomId: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          Loading host panel...
        </div>
      }
    >
      <HostWrapper params={params} />
    </Suspense>
  );
}