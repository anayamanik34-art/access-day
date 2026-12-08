// Registers the Access Day planner's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App, Planner } from "./js/planner.js";
import { DAYS } from "./js/planner-data.js";

/**
 * Describes the planner's operations as actions the agents can call. Each wraps a method
 * the page's own forms use. None is irreversible: the visitor can change every one on
 * the page.
 */
class SiteActions {
  /**
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getPlanAction());
    actions.register(SiteActions.setVisitAction());
    actions.register(SiteActions.addStopAction());
    actions.register(SiteActions.removeStopAction());
    actions.register(SiteActions.clearPlanAction());
  }

  static getPlanAction() {
    return {
      name: "get_plan",
      description: "Read the visitor's plan on this page: the day, their access needs and notes, the itinerary with stop ids and version, the venues with their page links and the partner tool to ask each one, and the step-free routes between venues with travel minutes. Changes nothing. Call it at the start of every turn: the visitor can also change the plan on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static setVisitAction() {
    return {
      name: "set_visit",
      description: "Call it only when the visitor asks, or tells you their day or access needs. Saves the day of the visit, the access needs (the whole list, replacing the old one) and short notes in the visitor's words, and shows them on the page. Leave out a field to keep it. Returns the saved visit, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          day: {
            type: "string",
            enum: DAYS,
            description: "The day of the week of the visit.",
          },
          needs: {
            type: "array",
            items: { type: "string", enum: Planner.needIds() },
            description: "Every access need the visitor told you about.",
          },
          notes: {
            type: "string",
            maxLength: 300,
            description: "Other needs in the visitor's own words, such as \"I tire after an hour\". No names or contact details.",
          },
        },
      },
      execute: (args) => App.page.setVisit(args),
    };
  }

  static addStopAction() {
    return {
      name: "add_stop",
      description: "Call it only when the visitor asks you to add a venue or build the plan. Adds one venue to the itinerary for the saved day, at times inside the opening hours that venue gave for that day, leaving the step-free travel minutes from website_get_plan between stops. The site refuses overlaps and a missing day. Returns the itinerary and any travel-time warnings.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["venueId", "start", "end", "accessSummary"],
        properties: {
          venueId: {
            type: "string",
            enum: Planner.venueIds(),
            description: "The venue id from website_get_plan.",
          },
          start: {
            type: "string",
            minLength: 5,
            maxLength: 5,
            description: "Arrival time, 24-hour HH:MM.",
          },
          end: {
            type: "string",
            minLength: 5,
            maxLength: 5,
            description: "Leaving time, 24-hour HH:MM.",
          },
          accessSummary: {
            type: "string",
            maxLength: 400,
            description: "One or two sentences from the venue's own answer: how it meets the visitor's needs and any barrier to know about. Empty if you did not ask the venue.",
          },
        },
      },
      execute: (args) => App.page.addStop(args),
    };
  }

  static removeStopAction() {
    return {
      name: "remove_stop",
      description: "Call it only when the visitor asks to remove a stop. Removes one stop by its id from website_get_plan. Returns the itinerary, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stopId"],
        properties: {
          stopId: {
            type: "string",
            maxLength: 20,
            description: "The stop id, such as stop-2, from website_get_plan.",
          },
        },
      },
      execute: (args) => App.page.removeStop(args.stopId),
    };
  }

  static clearPlanAction() {
    return {
      name: "clear_plan",
      description: "Call it only when the visitor asks to start the itinerary again. Removes every stop; the day and needs stay.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.clearStops(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
