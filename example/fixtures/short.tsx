import { ListFixture } from '../ListFixture'
import { makeRows } from '../data'

export function ShortFixture() {
  return <ListFixture title="short" initial={makeRows('Short', 3)} container={true} />
}
