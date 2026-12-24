import { FORECAST } from '../../match/weather'
import './Forecast.css'

/** Only ever says something when it's going to rain. */
export function Forecast({ wet }: { wet: boolean }) {
  if (!wet) return null
  return (
    <p className="forecast">
      <strong>Forecast</strong> {FORECAST}
    </p>
  )
}
