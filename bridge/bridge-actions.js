// The reads the Access Day planner shares with other agent sites through its action
// bridge. The bridge loads this file in a hidden frame on this site's origin, which has
// no page, so these reads use only the planner's public data and rules, never a
// visitor's plan. Only the names in the manifest's "actions.agentTools" reach a
// partner's agents.
import { SiteActions } from "../site-actions.js";

/**
 * Every site on the web may use these reads: the directory is exactly what the public
 * page shows, check_day only runs the planner's own timing rules on the stops the
 * caller sends, and assess_venues reads only the venues' published access facts.
 */
const EVERY_SITE = ["*"];

/**
 * Register the shared reads.
 *
 * :param actions: The runtime registry facade with a register(definition) method.
 */
export function registerActions(actions) {
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  actions.register(SiteActions.getDirectoryAction(shared));
  actions.register(SiteActions.checkDayAction(shared));
  actions.register(SiteActions.assessVenuesAction(shared));
}
