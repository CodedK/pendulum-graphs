export type View =
  'Tip close-up' | 'XY plane' | 'Space-time' | 'X / time' | 'Y / time' | 'Phase plane' | 'Phase volume'
export type Channel = 'θ₁' | 'θ₂' | 'ω₁' | 'ω₂'
export interface Look {
  layers: 'Rods and trails' | 'Trails only' | 'Endpoints only'
  metallic: boolean
  bloomResolution: number
  trail: number
  thickness: number
  opacity: number
  rods: number
  rodWidth: number
  glow: number
  fade: boolean
  jointTrails: boolean
  color: string
  fan: string
  grid: boolean
  measure: boolean
  markers: boolean
  hull: boolean
  edges: boolean
  rotate: boolean
  perspective: boolean
  timeScale: number
  slice: boolean
  phaseX: Channel
  phaseY: Channel
  phaseZ: Channel
  wrapped: boolean
  all: boolean
  quality: number
}
export const LOOK: Look = {
  layers: 'Rods and trails',
  metallic: false,
  bloomResolution: 0.33,
  trail: 1.55,
  thickness: 1.25,
  opacity: 0.76,
  rods: 0.13,
  rodWidth: 0.86,
  glow: 0.7,
  fade: true,
  jointTrails: false,
  color: 'Initial offset',
  fan: 'Trails',
  grid: true,
  measure: false,
  markers: true,
  hull: false,
  edges: true,
  rotate: false,
  perspective: false,
  timeScale: 0.42,
  slice: true,
  phaseX: 'θ₁',
  phaseY: 'ω₁',
  phaseZ: 'θ₂',
  wrapped: true,
  all: true,
  quality: 1.5,
}
export const colorModes = [
  'Initial offset',
  'Pendulum ID',
  'Reference distance',
  'Tip speed',
  'Mechanical energy',
  'Graph component',
  'Monochrome',
  'Time',
]
export const channels: Channel[] = ['θ₁', 'θ₂', 'ω₁', 'ω₂']
