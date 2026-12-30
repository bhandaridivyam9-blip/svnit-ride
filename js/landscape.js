// The look of the campus from above, set out by eye from a map view: two blocks of
// thick woodland in the west and the open playing fields south of the library.
export const FORESTS = [
  [[-478, 295], [-138, 126], [3, 427], [-342, 589]],
  [[-537, 171], [-198, 6], [-138, 126], [-478, 295]]
];
const C = [[-126, 132], [218, -36], [356, 250], [8, 414]]; // corners of the sports ground
const at = (u, v) => [0, 1].map(k => (C[0][k] * (1 - u) + C[1][k] * u) * (1 - v) + (C[3][k] * (1 - u) + C[2][k] * u) * v);
const oval = (u, v, ru, rv) => Array.from({ length: 24 }, (_, i) => at(u + Math.cos(i / 24 * 6.283) * ru, v + Math.sin(i / 24 * 6.283) * rv));
const rect = (u0, u1, v0, v1) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
export const PITCHES = [oval(.41, .34, .16, .15), rect(.65, .87, .2, .56)]; // bare-earth playing areas
export const COURTS = [0, 1, 2, 3].map(i => rect(.18 + i * .14, .28 + i * .14, .83, .93));
