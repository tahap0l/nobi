// Casts figures beside the page, in a worker of its own, so that nothing on the page stands still meanwhile (index.ts asks it).

import type { MascotTheme } from "../core/mascot-theme";
import { parcel, type Parcel } from "./figure";
import { FIGURES } from "./figures/index";

export type Order = readonly [theme: MascotTheme, coarse: number];
export type Delivery = readonly [theme: MascotTheme, coarse: number, parcel: Parcel];

const here = self as unknown as { onmessage: (order: MessageEvent<Order>) => void; postMessage(it: Delivery, give: ArrayBuffer[]): void };
here.onmessage = ({ data: [theme, coarse] }) => {
  const it = parcel(FIGURES[theme]!, coarse);
  const meshes = [...it.all.map(({ mesh }) => mesh), it.mouth, it.cheek, it.collar].filter((mesh) => mesh !== null);
  here.postMessage([theme, coarse, it], [...new Set(meshes.flatMap(({ data, index }) => [data.buffer as ArrayBuffer, index.buffer as ArrayBuffer]))]);
};
