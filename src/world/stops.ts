/** Road coordinates shared by the rendering and collision layers. Positive d
 * is to the right on the outbound leg. Local y runs into the shelter. */
export const STOPS = [
  {village:false, s:1498.3, d:-4.20, sign:-1},
  {village:true, s:10.65, d:4.15, sign:1}
] as const;
