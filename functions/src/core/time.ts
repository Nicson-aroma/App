export function nowIso() {
  return new Date().toISOString();
}

export function isoAfterMilliseconds(baseDate: Date, milliseconds: number) {
  return new Date(baseDate.getTime() + milliseconds).toISOString();
}

export function differenceInMilliseconds(laterIso: string, earlierIso: string) {
  return new Date(laterIso).getTime() - new Date(earlierIso).getTime();
}

