// Who there is in the round. Whoever is null here is drawn flat, as before.

import type { MascotTheme } from "../../core/mascot-theme";
import type { Figure } from "../figure";
import { astronaut } from "./astronaut";
import { bee } from "./bee";
import { cactus } from "./cactus";
import { canary } from "./canary";
import { chameleon } from "./chameleon";
import { cloud } from "./cloud";
import { dragon } from "./dragon";
import { eagle } from "./eagle";
import { fox } from "./fox";
import { ghost } from "./ghost";
import { goldfish } from "./goldfish";
import { hawk } from "./hawk";
import { hedgehog } from "./hedgehog";
import { kangal } from "./kangal";
import { lantern } from "./lantern";
import { lion } from "./lion";
import { balloon } from "./balloon";
import { lokum } from "./lokum";
import { simit } from "./simit";
import { mushroom } from "./mushroom";
import { nazar } from "./nazar";
import { octopus } from "./octopus";
import { owl } from "./owl";
import { panda } from "./panda";
import { paperboat } from "./paperboat";
import { penguin } from "./penguin";
import { phoenix } from "./phoenix";
import { robot } from "./robot";
import { seal } from "./seal";
import { squirrel } from "./squirrel";
import { stag } from "./stag";
import { stork } from "./stork";
import { tea } from "./tea";
import { tortoise } from "./tortoise";
import { vancat } from "./vancat";
import { wolf } from "./wolf";

export const FIGURES: Partial<Record<MascotTheme, Figure | null>> = {
  astronaut, cactus, canary, chameleon, cloud, dragon, eagle, fox, ghost, goldfish,
  hawk, kangal, lantern, lion, mushroom, nazar, octopus, owl, panda, paperboat,
  penguin, phoenix, robot, squirrel, stag, stork, tea, tortoise, vancat, wolf,
  lokum,
  balloon,
  simit,
  hedgehog,
  seal,
  bee,
};
