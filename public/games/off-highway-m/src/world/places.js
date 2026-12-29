// Where each building stands: x (east), y, z (south), turn in degrees, options. y null means "on the ground there".
export const PLACES = {
  farmhouse: [0, -1.06, 3, 0], shop: [-25, -.96, -33, 0], haybarn: [-74, -.01, -22, 30, { open: 1 }], pasturebarn: [-19, -1.09, -78, 0, { open: 1 }], redbarn: [120, -4.11, 11, 0, { open: 1 }], shed: [-15.5, null, 13.5, 0],
  oldhouse: [-264, -3.06, -487, 0], school: [-245, -3.04, -490, 0], horsebarn: [-209, -3.27, -585, 0, { open: 1 }], aframe: [-60, -2.25, -1230, 90], stand: [38, -8.5, -723, -90, { open: 1 }],
};
