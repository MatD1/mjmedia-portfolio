import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { env } from "~/env.js";

function getUmamiApiBaseUrl() {
  const raw = env.UMAMI_API_URL?.replace(/\/+$/, "");
  if (!raw) return null;
  return raw.endsWith("/api") ? raw : `${raw}/api`;
}

async function fetchUmamiJson<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    const cause = err as { cause?: unknown; code?: unknown; message?: unknown };
    const causeCode =
      typeof (cause.cause as { code?: unknown } | undefined)?.code === "string"
        ? (cause.cause as { code: string }).code
        : typeof cause.code === "string"
          ? cause.code
          : undefined;
    const causeMessage =
      typeof (cause.cause as { message?: unknown } | undefined)?.message === "string"
        ? (cause.cause as { message: string }).message
        : typeof cause.message === "string"
          ? cause.message
          : undefined;

    throw new Error(
      `Umami fetch failed for ${url}${causeCode ? ` (${causeCode})` : ""}${
        causeMessage ? `: ${causeMessage}` : ""
      }`,
      { cause: err },
    );
  }
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Umami request failed: ${response.status} ${response.statusText}${
        body ? ` - ${body.slice(0, 500)}` : ""
      }`,
    );
  }
  return (await response.json()) as T;
}

export const analyticsRouter = createTRPCRouter({
  // Get analytics data from Umami
  getStats: protectedProcedure
    .input(
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      // Check if Umami is configured
      const missing: string[] = [];
      if (!env.UMAMI_API_URL) missing.push("UMAMI_API_URL");
      if (!env.UMAMI_API_TOKEN) missing.push("UMAMI_API_TOKEN");
      if (!env.UMAMI_WEBSITE_ID) missing.push("UMAMI_WEBSITE_ID");

      if (missing.length > 0) {
        return {
          pageViews: 0,
          visitors: 0,
          topPages: [],
          referrers: [],
          devices: [],
          error: `Umami analytics not configured (missing: ${missing.join(", ")})`,
        };
      }

      try {
        const { startDate, endDate } = input;
        const apiBaseUrl = getUmamiApiBaseUrl();
        const token = env.UMAMI_API_TOKEN;
        const websiteId = env.UMAMI_WEBSITE_ID;

        if (!apiBaseUrl) {
          return {
            pageViews: 0,
            visitors: 0,
            topPages: [],
            referrers: [],
            devices: [],
            error: "Umami analytics not configured (invalid UMAMI_API_URL)",
          };
        }

        // Default to last 30 days if no dates provided
        const end = endDate ? new Date(endDate) : new Date();
        const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        const startAt = start.getTime();
        const endAt = end.getTime();
        const timezone = "Australia/Sydney";
        const unit = "day";

        const headers = {
          Authorization: `Bearer ${token}`,
        } satisfies Record<string, string>;

        const [stats, pages, referrers, devices] =
          await Promise.all([
            fetchUmamiJson<{ pageviews?: number; visitors?: number }>(
              `${apiBaseUrl}/websites/${websiteId}/stats?startAt=${startAt}&endAt=${endAt}&unit=${unit}&timezone=${encodeURIComponent(
                timezone,
              )}`,
              { headers },
            ),
            fetchUmamiJson<Array<{ name?: string; pageviews?: number }>>(
              `${apiBaseUrl}/websites/${websiteId}/metrics/expanded?startAt=${startAt}&endAt=${endAt}&unit=${unit}&timezone=${encodeURIComponent(
                timezone,
              )}&type=path&limit=10&offset=0`,
              { headers },
            ),
            fetchUmamiJson<Array<{ name?: string | null; pageviews?: number }>>(
              `${apiBaseUrl}/websites/${websiteId}/metrics/expanded?startAt=${startAt}&endAt=${endAt}&unit=${unit}&timezone=${encodeURIComponent(
                timezone,
              )}&type=referrer&limit=10&offset=0`,
              { headers },
            ),
            fetchUmamiJson<Array<{ name?: string; pageviews?: number }>>(
              `${apiBaseUrl}/websites/${websiteId}/metrics/expanded?startAt=${startAt}&endAt=${endAt}&unit=${unit}&timezone=${encodeURIComponent(
                timezone,
              )}&type=device&limit=10&offset=0`,
              { headers },
            ),
          ]);

        return {
          pageViews: stats.pageviews || 0,
          visitors: stats.visitors || 0,
          topPages: (pages ?? []).slice(0, 10).map((p) => ({
            page: p.name ?? "(unknown)",
            views: p.pageviews ?? 0,
          })),
          referrers: (referrers ?? []).slice(0, 10).map((r) => ({
            referrer: r.name ?? null,
            views: r.pageviews ?? 0,
          })),
          devices: (devices ?? []).map((d) => ({
            device: d.name ?? "(unknown)",
            views: d.pageviews ?? 0,
          })),
          error: null
        };
      } catch (error) {
        console.error('Error fetching Umami analytics:', error);
        return {
          pageViews: 0,
          visitors: 0,
          topPages: [],
          referrers: [],
          devices: [],
          error: "Failed to fetch analytics data"
        };
      }
    }),

  // Get real-time analytics
  getRealtime: protectedProcedure.query(async () => {
    const missing: string[] = [];
    if (!env.UMAMI_API_URL) missing.push("UMAMI_API_URL");
    if (!env.UMAMI_API_TOKEN) missing.push("UMAMI_API_TOKEN");
    if (!env.UMAMI_WEBSITE_ID) missing.push("UMAMI_WEBSITE_ID");

    if (missing.length > 0) {
      return {
        activeVisitors: 0,
        error: `Umami analytics not configured (missing: ${missing.join(", ")})`,
      };
    }

    try {
      const apiBaseUrl = getUmamiApiBaseUrl();
      const token = env.UMAMI_API_TOKEN;
      const websiteId = env.UMAMI_WEBSITE_ID;

      if (!apiBaseUrl) {
        return {
          activeVisitors: 0,
          error: "Umami analytics not configured (invalid UMAMI_API_URL)",
        };
      }

      const data = await fetchUmamiJson<{
        totals?: { visitors?: number };
      }>(`${apiBaseUrl}/realtime/${websiteId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      return {
        activeVisitors: data.totals?.visitors || 0,
        error: null
      };
    } catch (error) {
      console.error('Error fetching real-time analytics:', error);
      return {
        activeVisitors: 0,
        error: "Failed to fetch real-time data"
      };
    }
  }),
});
