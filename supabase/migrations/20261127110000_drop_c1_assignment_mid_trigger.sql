-- Migration: Drop c1_assignment MID escalation sync trigger and function
-- Per instructions, MID escalation is decoupled from c1_assignment logs to prevent uuid type mismatch

drop trigger if exists trg_c1_assignment_sync_mid_escalation on public.c1_assignment;
drop function if exists public.c1_sync_assignment_to_mid_escalation();
