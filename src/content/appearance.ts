export const boardColours = ['burgundy', 'forest', 'midnight', 'plum'] as const
export type BoardColour = (typeof boardColours)[number]

export const boardScenes = ['roofs', 'woodland', 'dial', 'velvet'] as const
export type BoardScene = (typeof boardScenes)[number]
