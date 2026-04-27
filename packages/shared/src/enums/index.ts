export enum RoundState {
  Idle = "idle",
  Countdown = "countdown",
  Running = "running",
  Crashed = "crashed",
  Settling = "settling",
}

export enum BetState {
  PendingDebit = "pending_debit",
  Placed = "placed",
  CashedOut = "cashed_out",
  Lost = "lost",
  Refunded = "refunded",
  Void = "void",
}

