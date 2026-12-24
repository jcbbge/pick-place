import { ListFixture } from '../ListFixture'
import { makeRows } from '../data'

export function WindowFixture() {
  return <ListFixture title="window" initial={makeRows('Window', 40)} container={false} />
}
