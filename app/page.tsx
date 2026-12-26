'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Zap, Crown, Users } from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const [roomCode, setRoomCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [hostPin, setHostPin] = useState('');
  const [loading, setLoading] = useState(false);

  // Auto-fill room code when player scans QR code
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const codeFromUrl = params.get('room');
      if (codeFromUrl) {
        setRoomCode(codeFromUrl);
      }
    }
  }, []);

  const createRoom = async () => {
    if (hostPin !== process.env.NEXT_PUBLIC_HOST_PIN) {
      alert('Wrong Host PIN! Only the authorized host can create a room.');
      return;
    }

    setLoading(true);
    const newCode = Math.floor(1000 + Math.random() * 9000).toString();
    const { error } = await supabase
      .from('rooms')
      .insert([{ id: newCode, status: 'waiting', winner_name: null }]);

    if (!error) {
      router.push(`/host/${newCode}`);
    } else {
      alert('Error: ' + error.message);
      setLoading(false);
    }
  };

  const joinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !playerName.trim()) return;
    setLoading(true);

    const code = roomCode.trim();
    const name = playerName.trim();

    const { data: room } = await supabase
      .from('rooms')
      .select('id')
      .eq('id', code)
      .single();

    if (!room) {
      alert('Invalid room code! Please enter the correct 4-digit code.');
      setLoading(false);
      return;
    }

    const { error } = await supabase
      .from('players')
      .insert([{ room_id: code, name, score: 0 }]);

    if (!error) {
      router.push(`/play/${code}?name=${encodeURIComponent(name)}`);
    } else {
      alert('Failed to join room!');
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-600/20 border border-red-500/40 mb-2">
            <Zap className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-red-500 to-orange-400 bg-clip-text text-transparent">
            ApexBuzz
          </h1>
          <p className="text-slate-400 text-sm">
            Real-time quiz buzzer — first to press lights up the red!
          </p>
        </div>

        {/* Host Section */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-semibold">
            <Crown className="w-5 h-5" />
            <span>Are you the Host?</span>
          </div>
          <input
            type="password"
            placeholder="Enter Host PIN"
            value={hostPin}
            onChange={(e) => setHostPin(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-500 focus:outline-none text-white placeholder-slate-500"
          />
          <button
            onClick={createRoom}
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold transition active:scale-95 disabled:opacity-50"
          >
            {loading ? 'Creating...' : 'Create New Game Room'}
          </button>
        </div>

        {/* Player Section */}
        <form
          onSubmit={joinRoom}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-red-400 font-semibold">
            <Users className="w-5 h-5" />
            <span>Join as a Player</span>
          </div>
          <input
            type="text"
            placeholder="Your Name (e.g. Akash)"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            required
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-red-500 focus:outline-none text-white placeholder-slate-500"
          />
          <input
            type="text"
            placeholder="4-Digit Room Code"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            required
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-red-500 focus:outline-none text-white placeholder-slate-500 tracking-widest"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition active:scale-95 disabled:opacity-50"
          >
            {loading ? 'Joining...' : 'Join Game'}
          </button>
        </form>
      </div>
    </main>
  );
}