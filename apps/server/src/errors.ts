export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ImmutableVersionError extends AppError {
  constructor(versionId: string) {
    super(
      409,
      'VERSION_IMMUTABLE',
      `Version "${versionId}" is immutable and cannot be updated; create a new version instead.`,
    );
    this.name = 'ImmutableVersionError';
  }
}

