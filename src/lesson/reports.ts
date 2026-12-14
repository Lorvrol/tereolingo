// "Report a problem" (Exercise Spec, Every feedback panel). Until progress storage
// arrives (milestone 5), reports are kept in this browser's localStorage; the backup
// export (milestone 7) will carry them back to the content sheet.

const KEY = 'te-reo-lingo:reports'

export interface Report {
  id: string
  at: string
}

export function reports(): Report[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Report[]
  } catch {
    return []
  }
}

export function isReported(id: string): boolean {
  return reports().some((r) => r.id === id)
}

export function reportProblem(id: string): void {
  if (isReported(id)) return
  localStorage.setItem(KEY, JSON.stringify([...reports(), { id, at: new Date().toISOString() }]))
}
