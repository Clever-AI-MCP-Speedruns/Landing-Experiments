// Injected time source, so cache expiry and token expiry are testable.
export interface Clock {
  now(): number
}

export const systemClock: Clock = { now: () => Date.now() }

export class ManualClock implements Clock {
  constructor(private t: number = Date.UTC(2026, 11, 14, 15, 0, 0)) {}
  now() {
    return this.t
  }
  advance(ms: number) {
    this.t += ms
  }
}
