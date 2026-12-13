begin;
set local lock_timeout='3s';
alter table public.barbershops add column default_booking_minutes integer not null default 30 check(default_booking_minutes between 5 and 720);
alter table public.appointments add column walkin_name text check(length(walkin_name)<=200),add column walkin_phone text check(walkin_phone ~ '^[0-9]{8,15}$'),add column created_by uuid references public.profiles(id),add column internal_request_hash text;
commit;
