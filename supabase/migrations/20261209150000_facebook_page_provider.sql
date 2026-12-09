-- Facebook Page as its own connection (Social media: publish to a Facebook
-- Page chosen by the customer). Adds the "facebook" provider; existing
-- connections are untouched.
alter table public.integration_connections
  drop constraint if exists integration_connections_provider_check;
alter table public.integration_connections
  add constraint integration_connections_provider_check
  check (provider in ('google_business','gmail','instagram','google_calendar','messenger','whatsapp','google_search_console','google_ads','google_analytics','facebook'));
