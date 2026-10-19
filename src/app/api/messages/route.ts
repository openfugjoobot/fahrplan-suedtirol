import { NextResponse } from "next/server";
import { getMessages } from "@/server/usecases/messages";
import { upstreamError } from "@/lib/http";

export async function GET() {
  try {
    return NextResponse.json({ items: await getMessages() });
  } catch (error) {
    return upstreamError(error);
  }
}
