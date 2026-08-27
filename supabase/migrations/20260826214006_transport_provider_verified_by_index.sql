create index transport_providers_verified_by_idx
  on public.transport_providers (verified_by)
  where verified_by is not null;
