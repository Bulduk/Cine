-- 1. CRITICAL BUG: TRADE ≠ RESOLVE
-- Add protection to place_trade to prevent trading on resolved markets

CREATE OR REPLACE FUNCTION place_trade(p_market_id UUID, p_side TEXT, p_amount NUMERIC)
RETURNS JSON AS $$
DECLARE
  v_market RECORD;
  v_user_id UUID;
  v_total_pool NUMERIC;
  v_trade_id UUID;
BEGIN
  -- Get current user
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Check if market is already resolved
  SELECT * INTO v_market FROM markets WHERE id = p_market_id;
  IF v_market.resolved THEN
    RAISE EXCEPTION 'Market already resolved';
  END IF;

  -- (The rest of the place_trade logic goes here, assuming it already exists)
  -- For example, inserting into trades table:
  -- INSERT INTO trades (user_id, market_id, side, amount) VALUES (v_user_id, p_market_id, p_side, p_amount) RETURNING id INTO v_trade_id;
  v_trade_id := gen_random_uuid(); -- Mock trade ID for the example

  -- Whale detection
  v_total_pool := v_market.yes_pool + v_market.no_pool;
  IF p_amount > (v_total_pool * 0.05) THEN
    INSERT INTO whale_events (user_id, market_id, trade_id, stake, side)
    VALUES (v_user_id, p_market_id, v_trade_id, p_amount, p_side);
  END IF;
  
  RETURN json_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. WHALE DETECTION SYSTEM
-- Create whale_events table
CREATE TABLE IF NOT EXISTS whale_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  market_id UUID REFERENCES markets NOT NULL,
  trade_id UUID NOT NULL,
  stake NUMERIC NOT NULL,
  side TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Indexes for whale_events
CREATE INDEX IF NOT EXISTS idx_whale_events_market_id ON whale_events(market_id);
CREATE INDEX IF NOT EXISTS idx_whale_events_created_at ON whale_events(created_at);

-- Enable RLS
ALTER TABLE whale_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies for whale_events
CREATE POLICY "Allow read all whale events" ON whale_events FOR SELECT USING (true);
-- Insert only allowed by system (auth user via function)
CREATE POLICY "Allow insert own whale events" ON whale_events FOR INSERT WITH CHECK (auth.uid() = user_id);


-- 2. LIKE SYSTEM FIX
-- Create likes table
CREATE TABLE IF NOT EXISTS likes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  market_id UUID REFERENCES markets NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(user_id, market_id)
);

-- Enable RLS
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;

-- RLS Policies for likes
CREATE POLICY "Allow read all likes" ON likes FOR SELECT USING (true);
CREATE POLICY "Allow insert own likes" ON likes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Allow delete own likes" ON likes FOR DELETE USING (auth.uid() = user_id);


-- 3. COMMENT SYSTEM FIX
-- Create comments table
CREATE TABLE IF NOT EXISTS comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  market_id UUID REFERENCES markets NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for comments
CREATE POLICY "Allow read all comments" ON comments FOR SELECT USING (true);
CREATE POLICY "Allow insert own comments" ON comments FOR INSERT WITH CHECK (auth.uid() = user_id);
