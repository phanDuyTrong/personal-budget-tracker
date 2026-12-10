-- Optional emoji shown on the trip avatar in Travel Tracker.
alter table public.trips add column if not exists emoji text;
