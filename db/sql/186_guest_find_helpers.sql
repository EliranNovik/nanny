-- Let unsigned visitors open Find helpers and run the location search.

grant execute on function public.get_helpers_near_location(
  double precision,
  double precision,
  double precision,
  text,
  text,
  boolean
) to anon;

grant execute on function public.get_helper_chat_response_stats(uuid[]) to anon;
grant execute on function public.get_helpers_live_help_week_counts(uuid[]) to anon;
