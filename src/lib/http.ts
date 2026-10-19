import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { EfaError, EfaRejected, EfaTimeout, EfaUnavailable } from "@/efa/errors";

export interface ApiErrorBody {
  code: string;
  message: string;
}

export function badRequest(message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json({ code: "bad_request", message }, { status: 400 });
}

/** Maps every EFA failure to one consistent response shape. */
export function upstreamError(error: unknown): NextResponse<ApiErrorBody> {
  if (error instanceof EfaTimeout) {
    return NextResponse.json({ code: "efa_timeout", message: "Der Fahrplan-Server antwortet nicht." }, { status: 504 });
  }
  if (error instanceof EfaUnavailable) {
    return NextResponse.json({ code: "efa_unavailable", message: "Der Fahrplan-Server ist nicht erreichbar." }, { status: 502 });
  }
  if (error instanceof EfaRejected) {
    return NextResponse.json({ code: "efa_rejected", message: "Der Fahrplan-Server hat die Anfrage abgelehnt." }, { status: 502 });
  }
  if (error instanceof EfaError) {
    return NextResponse.json({ code: "efa_error", message: error.message }, { status: 502 });
  }
  console.error("unhandled api error", error);
  return NextResponse.json({ code: "internal", message: "Unerwarteter Fehler." }, { status: 500 });
}

export function validationError(error: ZodError): NextResponse<ApiErrorBody> {
  const first = error.issues[0];
  return badRequest(first ? `${first.path.join(".")}: ${first.message}` : "Ungültige Anfrage");
}
