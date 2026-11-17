// Where the 3D-rendered door layers may stretch (layered-door.tsx), measured from the render
// script's camera and geometry (3D Test\Aspen\aspen.py). One entry per rendered model, by name.

export type DoorLayout = {
  /** rendered image size, px */
  imageW: number;
  imageH: number;
  /** cm → px mapping of the orthographic render */
  pxPerCm: number;
  centerXcm: number; // world x (cm) at the image centre
  centerZcm: number; // world z (cm, floor = 0) at the image centre
  leafWcm: number; // the rendered leaf
  leafHcm: number;
  /** zones that may stretch, in cm along the leaf (x from the lock edge, z from the floor) */
  stretchX: [number, number][];
  stretchZ: [number, number][];
  /** the handle (and key rose) region, in cm — drawn unscaled */
  handle: { x: [number, number]; z: [number, number] };
};

const ortho = (fullHcm: number) => 1600 / (fullHcm * 1.05);

/** The ambient room behind the configured door (3D Test\Room\plate.py, front-on orthographic):
 * 340 cm of wall across the image, the door centred, the wall foot this far up from the bottom. */
export const ROOM_PLATE = { wallWcm: 340, aspect: 1700 / 1400, floorFromBottom: 0.0766 };

/** Measured layouts of the rendered models (camera and geometry of the render script). */
export const DOOR_LAYOUTS: Record<string, DoorLayout> = {
  ASPEN: {
    imageW: 800,
    imageH: 1600,
    pxPerCm: ortho(200 + 0.3 + 10.4),
    centerXcm: 42,
    centerZcm: (200 + 0.3 + 10.4) / 2,
    leafWcm: 84,
    leafHcm: 200,
    stretchX: [
      [0.5, 14.5],
      [25.25, 58.75],
      [69.5, 83.5],
    ],
    stretchZ: [
      [0.5, 22],
      [32.75, 48.25],
      [58.5, 69.5],
      [79.75, 171.25],
      [182, 199.5],
    ],
    handle: { x: [-0.5, 22], z: [78, 96] },
  },
  // Showroom models of 2026-11-02 (3D Test\<Model>\<model>.py). All cameras are centred on the
  // door; full height = leaf 200 + gap 0.3 + top casing. Doors with diagonal or photographed
  // patterns stretch as one zone so their lines stay straight.
  CLASSIC: {
    imageW: 802,
    imageH: 1600,
    pxPerCm: ortho(210.3),
    centerXcm: 42.5,
    centerZcm: 210.3 / 2,
    leafWcm: 85,
    leafHcm: 200,
    stretchX: [
      [0.5, 13.5],
      [32, 53],
      [71.5, 84.5],
    ],
    stretchZ: [
      [0.5, 23],
      [28, 61],
      [76, 165],
      [179, 199.5],
    ],
    handle: { x: [-0.5, 23], z: [81, 98.5] },
  },
  LINEA: {
    imageW: 840,
    imageH: 1600,
    pxPerCm: ortho(210.3),
    centerXcm: 45,
    centerZcm: 210.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [80.5, 95] },
  },
  MERANO: {
    imageW: 830,
    imageH: 1600,
    pxPerCm: ortho(209.3),
    centerXcm: 45,
    centerZcm: 209.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [
      [0.5, 16],
      [20, 70],
      [74, 89.5],
    ],
    stretchZ: [
      [0.5, 14],
      [17.5, 58],
      [61.5, 74],
      [77.5, 179.5],
      [183, 199.5],
    ],
    handle: { x: [-0.5, 23], z: [85.5, 101] },
  },
  DOVE: {
    imageW: 784,
    imageH: 1600,
    pxPerCm: ortho(217.3),
    centerXcm: 45,
    centerZcm: 217.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [
      [0.5, 16.5],
      [17.5, 72.5],
      [73.5, 89.5],
    ],
    stretchZ: [
      [0.5, 9.5],
      [10.5, 20.5],
      [21.5, 35.5],
      [36.5, 182.5],
      [183.6, 199.5],
    ],
    handle: { x: [-0.5, 22], z: [90.5, 105] },
  },
  INFINITE: {
    imageW: 810,
    imageH: 1600,
    pxPerCm: ortho(222.3),
    centerXcm: 45,
    centerZcm: 222.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[13.3, 89.5]], // the fluted strip at the lock edge keeps its width
    stretchZ: [
      [0.5, 83.5],
      [84.5, 199.5],
    ],
    handle: { x: [-0.5, 21], z: [86.5, 103] },
  },
  HAZELNUT: {
    imageW: 812,
    imageH: 1600,
    pxPerCm: ortho(207.8),
    centerXcm: 45,
    centerZcm: 207.8 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [84.5, 99] },
  },
  // Showroom models of 2026-11-03. Single stretch zones keep grooves, stripes and photo grain
  // proportional; ICON keeps its painted stiles fixed and stretches the glass only.
  BETA: {
    imageW: 818,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [85.5, 101] },
  },
  BELLA: {
    imageW: 820,
    imageH: 1600,
    pxPerCm: ortho(208.5),
    centerXcm: 45,
    centerZcm: 208.5 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [87.5, 103] },
  },
  STYLE: {
    imageW: 818,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [85.5, 101] },
  },
  NARA: {
    imageW: 822,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [88.5, 104] },
  },
  CASTELLO: {
    imageW: 760,
    imageH: 1600,
    pxPerCm: ortho(222.3),
    centerXcm: 45,
    centerZcm: 222.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [86, 101.5] },
  },
  LYSANDRE: {
    imageW: 802,
    imageH: 1600,
    pxPerCm: ortho(224.3),
    centerXcm: 45,
    centerZcm: 224.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [87.5, 103] },
  },
  CASA: {
    imageW: 776,
    imageH: 1600,
    pxPerCm: ortho(229.8),
    centerXcm: 45,
    centerZcm: 229.8 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [88.5, 104] },
  },
  CRAFT: {
    imageW: 812,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [89.5, 105] },
  },
  ENIGMA: {
    imageW: 764,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [88.5, 104] },
  },
  ONDA: {
    imageW: 818,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [85.5, 101] },
  },
  RIGA: {
    imageW: 820,
    imageH: 1600,
    pxPerCm: ortho(208.1),
    centerXcm: 45,
    centerZcm: 208.1 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [97, 112.5] },
  },
  ICON: {
    imageW: 818,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[23.5, 66.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [85.5, 101] },
  },
  LIVIA: {
    imageW: 806,
    imageH: 1600,
    pxPerCm: ortho(207.3),
    centerXcm: 45,
    centerZcm: 207.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [101.7, 109.7] },
  },
  VISION: {
    imageW: 818,
    imageH: 1600,
    pxPerCm: ortho(208.3),
    centerXcm: 45,
    centerZcm: 208.3 / 2,
    leafWcm: 90,
    leafHcm: 200,
    stretchX: [[0.5, 89.5]],
    stretchZ: [[0.5, 199.5]],
    handle: { x: [-0.5, 22], z: [95, 103] },
  },
};
