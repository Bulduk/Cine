import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { createBrowserClient } from "@supabase/ssr";

export type Market = {
  id: string;
  creator: { id: string; name: string; avatar: string; badge?: string };
  question: string;
  yesPool: number;
  noPool: number;
  volume: number;
  participants: number;
  timeRemaining: string;
  recentActivity: any[];
  likes?: number;
};

export type Trade = {
  id: string;
  marketId: string;
  user: string;
  avatar: string;
  side: 'YES' | 'NO';
  amount: number;
  time: number;
  badge?: string;
  level?: number;
  accuracy?: number;
};

export function useRealtime(marketsRef: React.MutableRefObject<Market[]>, onMarketUpdate: (updated: Market) => void, onTrade: (trade: Trade) => void) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  const supabase = useMemo(() => {
    if (!supabaseUrl || !supabaseKey || supabaseUrl === 'https://placeholder.supabase.co') return null;
    return createBrowserClient(supabaseUrl, supabaseKey);
  }, [supabaseUrl, supabaseKey]);

  const channelRef = useRef<any>(null);

  useEffect(() => {
    if (!supabase || channelRef.current) return;

    const channel = supabase.channel("realtime-markets");

    // MARKETS UPDATE
    channel.on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "markets",
      },
      (payload) => {
        const updated = payload.new as Market;

        // 🔥 atomic update
        onMarketUpdate(updated);
      }
    );

    // TRADES INSERT
    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "trades",
      },
      (payload) => {
        const trade = payload.new as Trade;

        onTrade(trade);
      }
    );

    channel.subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [supabase, onMarketUpdate, onTrade]);
}

export function useRealtimeMarkets(initialMarkets: Market[]) {
  const marketsRef = useRef<Market[]>(initialMarkets);
  const [version, setVersion] = useState(0);
  const [recentTrades, setRecentTrades] = useState<Trade[]>([]);

  useEffect(() => {
    // Initialize ref if initialMarkets changes (optional, usually it's static)
    if (marketsRef.current.length === 0 && initialMarkets.length > 0) {
      marketsRef.current = initialMarkets;
      setTimeout(() => setVersion(v => v + 1), 0);
    }
  }, [initialMarkets]);

  const onMarketUpdate = useCallback((updatedMarket: Market) => {
    if (!updatedMarket || !updatedMarket.id) return;
    const index = marketsRef.current.findIndex(m => m.id === updatedMarket.id);
    if (index !== -1) {
      marketsRef.current[index] = { ...marketsRef.current[index], ...updatedMarket };
      setVersion(v => v + 1);
    } else {
      marketsRef.current = [updatedMarket, ...marketsRef.current];
      setVersion(v => v + 1);
    }
  }, []);

  const onTrade = useCallback((newTrade: Trade) => {
    if (!newTrade || !newTrade.id) return;
    setRecentTrades(prev => {
      const updated = [newTrade, ...prev];
      return updated.slice(0, 50);
    });
  }, []);

  useRealtime(marketsRef, onMarketUpdate, onTrade);

  const updateMarket = useCallback((id: string, data: Partial<Market>) => {
    const index = marketsRef.current.findIndex(m => m.id === id);
    if (index !== -1) {
      marketsRef.current[index] = { ...marketsRef.current[index], ...data };
      setVersion(v => v + 1);
    }
  }, []);

  return {
    getMarkets: () => marketsRef.current,
    version,
    recentTrades,
    updateMarket,
  };
}
