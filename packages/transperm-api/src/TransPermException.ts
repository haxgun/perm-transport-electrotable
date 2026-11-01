export interface TransPermExceptionOptions {
  url?: string
  status?: number
  cause?: unknown
}

export class TransPermException extends Error {
  readonly url?: string
  readonly status?: number

  constructor(message: string, options: TransPermExceptionOptions = {}) {
    super(message, { cause: options.cause })
    this.name = 'TransPermException'
    this.url = options.url
    this.status = options.status
  }
}
