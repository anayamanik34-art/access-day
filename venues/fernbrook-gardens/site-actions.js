// Registers this venue page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./js/venue.js";
import { VenueActions } from "../../shared/venue-actions.js";

/**
 * Register the venue's read and its one page change: opening an access topic.
 *
 * :param actions: The runtime registry facade with a register(definition) method.
 */
export function registerActions(actions) {
  actions.register(VenueActions.readAction(App.page));
  actions.register(VenueActions.showTopicAction(App.page));
}
