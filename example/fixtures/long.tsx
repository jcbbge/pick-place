import { ListFixture } from '../ListFixture'
import { makeRows } from '../data'

export function LongFixture() {
  return <ListFixture title="long" initial={makeRows('Long', 40)} container={true} />
}
