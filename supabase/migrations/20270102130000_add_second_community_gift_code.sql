-- A modest follow-up gift that complements (rather than duplicates) the larger starter code.
-- One redemption per account is enforced by the existing private redemption ledger.
insert into private.redemption_codes (code, gems, gold, max_redemptions, active)
values ('DARKGIFT27', 150, 15000, null, true)
on conflict (code) do nothing;
