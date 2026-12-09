export type Pose = 'walk' | 'sit' | 'groom' | 'sleep' | 'react'

export type Cat = {
  x: number
  dir: 1 | -1
  pose: Pose
  frame: number
  // Only while pose is 'react': the face, the note beside the ears, and when it ends.
  face?: string
  note?: string
  until?: number
}

declare module 'claude-code' {
  interface PluginState {
    'terminal-cat': { cat: Cat }
  }
}
