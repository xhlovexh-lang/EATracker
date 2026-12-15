-- A single MVCC snapshot. Only public catalog facts enter the export.
WITH signals AS (
  SELECT appid, (date AT TIME ZONE 'UTC')::date AS day FROM news_items
  UNION ALL
  SELECT appid, (time_updated AT TIME ZONE 'UTC')::date FROM builds
), facts AS (
  SELECT g.appid, g.ea_start_date AS start, g.left_ea_at AS exit,
    g.is_early_access AS ea, g.genres, g.total_reviews AS reviews,
    CASE WHEN g.is_free THEN 0 WHEN g.currency='USD' THEN g.price_cents END AS cents,
    max(day) AS latest,
    max(day) FILTER (WHERE day <= (g.ea_start_date + interval '1 year')::date) AS y1,
    max(day) FILTER (WHERE day <= (g.ea_start_date + interval '2 years')::date) AS y2,
    max(day) FILTER (WHERE day <= (g.ea_start_date + interval '3 years')::date) AS y3
  FROM games g LEFT JOIN signals s ON s.appid = g.appid
    AND s.day >= g.ea_start_date AND s.day <= (now() AT TIME ZONE 'UTC')::date
    AND (g.left_ea_at IS NULL OR s.day <= g.left_ea_at)
  WHERE NOT coalesce(g.adult,false) AND NOT coalesce(g.delisted,false)
  GROUP BY g.appid
)
SELECT json_build_object('captured', now() AT TIME ZONE 'UTC', 'games', json_agg(facts ORDER BY appid)) FROM facts;
