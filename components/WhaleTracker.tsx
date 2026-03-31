import { useEffect, useRef, useState, memo, useCallback, useMemo } from 'react';
import { createBrowserClient } from "@supabase/ssr";
import { motion, AnimatePresence } from 'motion/react';

export type WhaleEvent = {
  id: string;
  user_id: string;
  market_id: string;
  trade_id: string;
  stake: number;
  side: 'YES' | 'NO';
  created_at: string;
};

export const WhaleTracker = memo(function WhaleTracker() {
  const [events, setEvents] = useState<WhaleEvent[]>([]);
  const eventsRef = useRef<WhaleEvent[]>([]);
  const lastEventTimeRef = useRef<number>(0);
  
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  const supabase = useMemo(() => {
    if (!supabaseUrl || !supabaseKey || supabaseUrl === 'https://placeholder.supabase.co') return null;
    return createBrowserClient(supabaseUrl, supabaseKey);
  }, [supabaseUrl, supabaseKey]);

  const addEvent = useCallback((newEvent: WhaleEvent) => {
    const now = Date.now();
    
    // Throttle: ignore if less than 120ms since last event (as per animation speed)
    // Grouping logic: if very close, we could aggregate, but for now we throttle
    if (now - lastEventTimeRef.current < 120) {
      return;
    }
    
    lastEventTimeRef.current = now;
    
    // Push to top of feed (max 3 visible to avoid spam)
    eventsRef.current = [newEvent, ...eventsRef.current].slice(0, 3);
    setEvents([...eventsRef.current]);
    
    // Auto remove after 3 seconds
    setTimeout(() => {
      eventsRef.current = eventsRef.current.filter(e => e.id !== newEvent.id);
      setEvents([...eventsRef.current]);
    }, 3000);
  }, []);

  useEffect(() => {
    if (!supabase) return;

    const channel = supabase.channel('whale_events_tracker');
    
    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'whale_events' },
      (payload) => {
        addEvent(payload.new as WhaleEvent);
      }
    ).subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, addEvent]);

  if (events.length === 0) return null;

  return (
    <div className="fixed top-24 left-0 right-0 z-[60] flex flex-col items-center gap-2 pointer-events-none">
      <AnimatePresence>
        {events.map((ev) => (
          <motion.div
            key={ev.id}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className={`flex items-center gap-3 px-4 py-2 rounded-full backdrop-blur-md border shadow-lg pointer-events-auto ${
              ev.side === 'YES' 
                ? 'bg-yes/10 border-yes/30 shadow-[0_0_15px_rgba(0,255,136,0.2)]' 
                : 'bg-no/10 border-no/30 shadow-[0_0_15px_rgba(255,51,102,0.2)]'
            }`}
          >
            <span className="text-xl">🐋</span>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white/90 uppercase tracking-wider">Whale entered</span>
              <span className="text-sm font-outfit font-bold">
                ${ev.stake.toLocaleString()} <span className={ev.side === 'YES' ? 'text-yes' : 'text-no'}>{ev.side}</span>
              </span>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
});
