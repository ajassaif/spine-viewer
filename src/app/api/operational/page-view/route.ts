import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Accepts anonymous page-view beacons. Deliberately a no-op sink: the payload
 * is discarded rather than persisted, so the endpoint exists for parity with
 * the client without collecting anything.
 */
export async function POST() {
  return new NextResponse(null, { status: 204 });
}
