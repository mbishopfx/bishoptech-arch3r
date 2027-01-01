import type { MutableModels } from "@earendil-works/pi-ai";
import { builtinModels } from "@earendil-works/pi-ai/providers/all";
import { registerArch3rModelProvider } from "../../../providers/model/arch3r/arch3r-model-provider.js";
import { registerDigitalOceanModelProvider } from "../../../providers/model/digitalocean/digitalocean-model-provider.js";

/** Pi's bundled providers plus the hosted providers Rakazo adds to them. */
export function piBuiltinModels(options?: Parameters<typeof builtinModels>[0]): MutableModels {
  return registerArch3rModelProvider(registerDigitalOceanModelProvider(builtinModels(options)));
}
