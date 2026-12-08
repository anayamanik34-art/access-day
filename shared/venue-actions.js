// The site actions every Access Day venue registers with the browser runtime.
// A venue's site-actions.js (its own page) and bridge/bridge-actions.js (other agent
// sites, such as the Access Day planner) both build their actions from here, so the
// read has the same name, input and description in both places.
import { TOPICS } from "./venue-page.js";

/**
 * Builds the venue's action definitions around one VenuePage.
 */
export class VenueActions {
  /**
   * The read action: every access fact the venue publishes.
   *
   * :param page: The VenuePage that answers.
   * :param extra: Fields to add, such as availability and callerOrigins for the bridge.
   * :return: The action definition.
   */
  static readAction(page, extra = {}) {
    return {
      name: "get_venue_access",
      description: "Read this venue's published access facts: opening hours, quiet times, typical visit length, arrival and parking, entrance, getting around inside, toilets, seating and rest, sensory, hearing, sight and assistance facts, known barriers, contact details and the page link. Changes nothing. Call it before answering any question about the venue, and again in each turn that needs it.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => page.getState(),
      ...extra,
    };
  }

  /**
   * The write action: open one topic on the venue's page so the visitor sees it.
   *
   * :param page: The VenuePage to change.
   * :return: The action definition.
   */
  static showTopicAction(page) {
    return {
      name: "show_access_topic",
      description: "Call it only when the visitor asks to see a topic on the page, or after answering a question about one topic, so they can read the facts themselves. Opens that section on this page and scrolls to it. Returns the section's facts, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: {
            type: "string",
            enum: [...TOPICS, "barriers"],
            description: "The access topic to open on the page.",
          },
        },
      },
      execute: (args) => page.showTopic(args.topic),
    };
  }
}
