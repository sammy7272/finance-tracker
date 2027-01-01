export const PIGMENT_NAMES: Record<string, string> = {
  "#5d4637": "Umber",
  "#7e9775": "Sage",
  "#2f6e75": "Lagoon",
  "#a993b8": "Lilac",
  "#cfa75c": "Ochre",
  "#bc6958": "Terra rosa",
  "#644166": "Plum",
  "#7a7d45": "Moss",
  "#d59d97": "Rose",
  "#5e7b97": "Slate",
  "#c98f5c": "Copper",
  "#5c9991": "Verdigris",
  "#8c4a40": "Oxblood",
  "#a39272": "Sand",
  "#48634a": "Pine",
  "#8d7489": "Mauve",
};

/** Handed to new categories in this order, which keeps neighbours in the jar easy to tell apart. */
export const PIGMENTS = Object.keys(PIGMENT_NAMES);
