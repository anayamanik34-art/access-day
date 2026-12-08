// The actions this venue shares with other agent sites, such as the Access Day planner,
// through its action bridge. The bridge loads this file in a hidden frame on this site's
// origin, which has no page. Only the names in the manifest's "actions.agentTools"
// reach a partner's agents.
import { VENUE } from "../js/venue-data.js";
import { VenuePage } from "../../../shared/venue-page.js";
import { VenueActions } from "../../../shared/venue-actions.js";

/**
 * Every site on the web may read these facts: they are exactly what the public page
 * shows, with no visitor's data.
 */
const EVERY_SITE = ["*"];

/**
 * Register the shared read.
 *
 * :param actions: The runtime registry facade with a register(definition) method.
 */
export function registerActions(actions) {
  const page = new VenuePage(VENUE, new URL("../index.html", import.meta.url).href);
  actions.register(VenueActions.readAction(page, {
    availability: "bridge",
    callerOrigins: EVERY_SITE,
  }));
}
