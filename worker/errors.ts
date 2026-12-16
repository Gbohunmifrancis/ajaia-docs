/** An error whose message is safe to show the user, with the HTTP status to send. */
export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
