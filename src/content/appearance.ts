// The cloth is the stable key in saved settings and usage counts.
export const themes = { burgundy: 'village', midnight: 'belfry', forest: 'woodland' } as const
export type BoardColour = keyof typeof themes
export const boardColours = Object.keys(themes) as readonly BoardColour[]
