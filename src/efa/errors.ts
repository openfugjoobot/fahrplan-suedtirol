/** Normalised EFA failures. The rest of the app never sees wire shapes. */
export class EfaError extends Error {
  constructor(
    message: string,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "EfaError";
  }
}

export class EfaTimeout extends EfaError {
  constructor(ms: number) {
    super(`EFA antwortet nicht innerhalb von ${ms} ms`);
    this.name = "EfaTimeout";
  }
}

export class EfaUnavailable extends EfaError {
  constructor(detail?: unknown) {
    super("EFA ist nicht erreichbar", detail);
    this.name = "EfaUnavailable";
  }
}

export class EfaRejected extends EfaError {
  constructor(
    readonly status: number,
    detail?: unknown,
  ) {
    super(`EFA hat die Anfrage abgelehnt (HTTP ${status})`, detail);
    this.name = "EfaRejected";
  }
}

export interface EfaWarning {
  code: string;
  message: string;
}

export type EfaResult<T> =
  | { ok: true; data: T; warnings: EfaWarning[] }
  | { ok: false; error: EfaError };
