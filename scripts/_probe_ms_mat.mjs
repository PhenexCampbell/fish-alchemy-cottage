import { material } from "../src/core/alchemy.mjs";
const ids = ["wood1","ore2","ore3","ice4","aether5","pow2","magic3","pearl3","dragon4","moontear5","herb2","star3","voidbloom5"];
for (const id of ids) { const m = material(id); console.log(id, m ? `OK ${m[1]} tier=${m[2]}` : "MISSING"); }
