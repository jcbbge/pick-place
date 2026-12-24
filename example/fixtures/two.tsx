import { ListFixture } from '../ListFixture'
import { makeRows } from '../data'

export function TwoFixture() {
  return (
    <div class="pair">
      <ListFixture title="one" initial={makeRows('Left', 8)} container={true} />
      <ListFixture title="two" initial={makeRows('Right', 8)} container={true} />
    </div>
  )
}
