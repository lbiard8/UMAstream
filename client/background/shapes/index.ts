// Les objets qui tombent. Pour en ajouter un : créer son fichier ici, puis l'ajouter à cette liste.

import { crystal } from "./crystal.js";
import { horseshoe } from "./horseshoe.js";
import type { ShapeDefinition } from "./types.js";

export const SHAPES: readonly ShapeDefinition[] = [crystal, horseshoe];
