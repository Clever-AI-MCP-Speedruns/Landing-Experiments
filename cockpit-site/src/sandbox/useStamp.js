import { useCallback } from 'react'
import { useLang } from '../i18n/useLang.js'
import { addDays } from '../data/deals.js'

// Call lines carry a timestamp ("14:32"); email lines carry a date relative to today.
export function useStamp() {
  const { fmtDate } = useLang()
  return useCallback((line) => (line.ts ? line.ts : fmtDate(addDays(-line.ago))), [fmtDate])
}
