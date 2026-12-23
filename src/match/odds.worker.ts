import { callOdds } from './slidingDoors'
import type { OddsRequest } from './slidingDoors'

// Hundreds of matches take a few seconds, so they run off the main thread and the page stays smooth.
self.onmessage = (e: MessageEvent<OddsRequest>) => {
  self.postMessage(callOdds(e.data))
}
