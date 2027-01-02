-- Defense in depth: this table is private and has no client-role grants.
-- Server-owned SECURITY DEFINER RPCs (owned by postgres) remain the only access path.
ALTER TABLE private.player_gacha_pity ENABLE ROW LEVEL SECURITY;
