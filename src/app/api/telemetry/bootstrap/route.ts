import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Client bootstrap for the operational endpoints. Returns feature flags only —
 * no user data is read or written here.
 */
export async function GET() {
  return NextResponse.json({
    enabled: false,
    endpoints: {
      pageView: "/api/operational/page-view",
      sessionJourney: "/api/session-journey",
    },
    sampleRate: 0,
  });
}
