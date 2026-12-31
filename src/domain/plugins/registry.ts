import { masyuPlugin } from './masyuPlugin'
import { nonogramPlugin } from './nonogramPlugin'
import { slitherPlugin } from './slitherPlugin'
import { yajilinPlugin } from './yajilinPlugin'
import type { PuzzlePlugin } from './types'

const plugins: PuzzlePlugin[] = [
  slitherPlugin,
  masyuPlugin,
  yajilinPlugin,
  nonogramPlugin,
]

export const puzzleRegistry = {
  all: () => plugins,
  get: (id: string) => plugins.find((plugin) => plugin.id === id),
}
