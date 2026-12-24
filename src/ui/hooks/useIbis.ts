import { useState } from 'react'

/** Which statue the ibis has picked today. Most days, once there are a few up, there's one about. */
export function useIbis(count: number): number {
  const [day] = useState(() => new Date().getDate())
  return day % (count + 2)
}
