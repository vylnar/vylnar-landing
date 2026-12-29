const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const rect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`

export const icons = {
  'arrow-right': ['M5 12H19', 'M12 5L19 12L12 19'],
  bolt: ['M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'],
  check: ['M5 12.5L10 17.5L19.5 7'],
  close: ['M18 6L6 18', 'M6 6L18 18'],
  folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'],
  grid: [rect(3, 3, 8, 8, 1.5), rect(13, 3, 8, 8, 1.5), rect(3, 13, 8, 8, 1.5), rect(13, 13, 8, 8, 1.5)],
  info: [circle(12, 12, 9), 'M12 11V17', 'M12 7.5V7.51'],
  layers: ['M12 3L21 8L12 13L3 8L12 3Z', 'M3 12.5L12 17.5L21 12.5', 'M3 17L12 22L21 17'],
  mail: ['M7 19H17C19.2091 19 21 17.2091 21 15V9C21 6.79086 19.2091 5 17 5H7C4.79086 5 3 6.79086 3 9V15C3 17.2091 4.79086 19 7 19Z', 'M4 7L12 13L20 7'],
  monitor: ['M8.5 20H12M12 20H15.5M12 20V16M5.5 4.5H18.5C19.6046 4.5 20.5 5.39543 20.5 6.5V14C20.5 15.1046 19.6046 16 18.5 16H5.5C4.39543 16 3.5 15.1046 3.5 14V6.5C3.5 5.39543 4.39543 4.5 5.5 4.5Z'],
  route: [circle(18.5, 5, 3), circle(5.5, 19, 3), 'M7.6 16.9L16.4 7.1'],
  target: [circle(12, 12, 9.5), circle(12, 12, 4)],
  'window-corner': [rect(2.5, 3.5, 19, 17, 2.5), 'M6.5 7.5H10.5', 'M15 20.5V14.5a1 1 0 0 1 1-1H21.5', 'M18.3 16.3V17.7'],
  'window-split': [rect(2.5, 4, 19, 16, 2.5), 'M2.5 8.5H21.5', 'M12 8.5V20'],
} satisfies Record<string, string[]>
export type IconName = keyof typeof icons
