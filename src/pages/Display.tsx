import { Clock } from '../components/Clock'
import { Countdown } from '../components/Countdown'

export default function Display() {
  return (
    <div className="display">
      <div className="face">
        <Clock />
        <Countdown />
      </div>
    </div>
  )
}
