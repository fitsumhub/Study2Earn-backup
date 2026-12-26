/**
 * 020 — Server-side Sponsor Ad analytics (daily impressions & clicks per ad ID).
 * Row-level security is enabled with no policies so Supabase's public Data API cannot access rows.
 */
export default `
create table if not exists sponsor_ad_daily_stats (
  ad_id text not null,
  day date not null default current_date,
  impressions integer not null default 0 check (impressions >= 0),
  clicks integer not null default 0 check (clicks >= 0),
  primary key (ad_id, day)
);
create index if not exists sponsor_ad_daily_stats_day_idx on sponsor_ad_daily_stats (day desc);
alter table public.sponsor_ad_daily_stats enable row level security;
`;
