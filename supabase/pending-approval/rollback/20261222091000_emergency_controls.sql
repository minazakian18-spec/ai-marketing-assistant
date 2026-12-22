-- Terugdraaien van 20261222091000_emergency_controls.sql. Let op: actieve
-- noodschakelaars gaan hiermee weg, dus wat was uitgezet staat daarna weer aan
-- (behalve wat via de variabele MAFIX_EMERGENCY_OFF is uitgezet).
begin;
drop function if exists public.purge_technical_records();
drop table if exists public.emergency_controls;
commit;
