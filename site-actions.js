// Registers the Access Day planner's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App, Planner } from "./js/planner.js";
import { DAYS } from "./js/planner-data.js";
import { DisplayPrefs, DISPLAY_OPTIONS } from "./shared/display-prefs.js";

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
    actions.register(SiteActions.getDirectoryAction());
    actions.register(SiteActions.checkDayAction());
    actions.register(SiteActions.setDisplayAction());
    actions.register(SiteActions.assessVenuesAction());
    actions.register(SiteActions.replanDayAction());
  }

  /**
   * How each venue fits a visitor's needs on a day, from the venues' own published Open
   * Access Facts. Public: the bridge shares it with every site, with day and needs given.
   */
  static assessVenuesAction(extra = {}) {
    return {
      name: "assess_venues",
      description: "Read how each Larkhaven venue fits access needs on a day, from each venue's own published Open Access Facts. Gives each venue and each need a status: suitable, conditional, unsuitable or unknown (the venue publishes nothing on it), with a reason, any advice and the venue's own words as evidence. Leave out day and needs to use the visitor's saved plan. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          day: { type: "string", enum: DAYS, description: "The day of the visit." },
          needs: { type: "array", items: { type: "string", enum: Planner.needIds() }, description: "The access needs to check." },
        },
      },
      execute: async (args = {}) => {
        await Planner.loadFacts();
        const plan = App?.page;
        const day = args.day ?? plan?.day ?? null;
        const needs = args.needs ?? plan?.needs ?? [];
        return {
          day: day,
          needs: needs,
          venues: Planner.assess(day, needs, true),
          statuses: "suitable: the published facts show the need is met. conditional: met with a limit or step to take, named in the reason. unsuitable: the published facts show it is not met, or the venue is closed. unknown: the venue publishes nothing on it; ask before going.",
        };
      },
      ...extra,
    };
  }

  /**
   * Plan or replan the day for the visitor's energy, needs and preferences.
   */
  static replanDayAction() {
    return {
      name: "replan_day",
      description: "Call it to build the day, or when the visitor says they are tired, need a break, or their needs or preferences change. Plans the saved day around the saved needs from each venue's published facts: skips unsuitable venues, uses published quiet times, avoids published busy times, leaves step-free travel time, shortens visits and adds rest breaks at each venue's published rest spot for the visitor's energy. With from, keeps the day before that time and replans the rest. Replaces the itinerary on the page; the visitor can undo it there. Returns the new itinerary, what changed and why, and the venues left out with reasons.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          energy: { type: "string", enum: ["full", "some", "low"], description: "How much energy the visitor has: full, some or low. Leave out to keep the last one." },
          from: { type: "string", minLength: 5, maxLength: 5, description: "Replan from this time, 24-hour HH:MM, keeping the day before it. Leave out to plan the whole day." },
          break_now: { type: "boolean", description: "True when the visitor needs a rest break now." },
          lunch: { type: "boolean", description: "False when the visitor does not want a lunch stop." },
          venues: { type: "array", items: { type: "string", enum: Planner.venueIds() }, description: "Only these venues, when the visitor names them." },
        },
      },
      execute: async (args = {}) => {
        await Planner.loadFacts();
        return App.page.replan({ energy: args.energy, from: args.from, breakNow: args.break_now, lunch: args.lunch, venues: args.venues });
      },
    };
  }

  /**
   * The public directory: venues, their networks and step-free routes. The page has it so
   * the planner's instructions fit both the page and other sites, where the action bridge
   * shares the same read (bridge/bridge-actions.js).
   */
  static getDirectoryAction(extra = {}) {
    return {
      name: "get_directory",
      description: "Read the planner's public directory: the Larkhaven venues it can ask (with each venue's page, agent network address and partner tool name), the step-free routes between them with travel minutes, and the access needs it plans around. Changes nothing. The same for every visitor.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => Planner.directory(),
      ...extra,
    };
  }

  /**
   * Check a proposed day without saving it.
   */
  static checkDayAction(extra = {}) {
    return {
      name: "check_day",
      description: "Check a proposed day before you suggest it: each stop's venue and times, overlaps, and whether each gap leaves time for the step-free journey between venues. Changes nothing. Returns the stops in time order, the travel legs with minutes and how, warnings, problems, and fits (true when nothing needs changing).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stops"],
        properties: {
          stops: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            description: "The proposed stops.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["venueId", "start", "end"],
              properties: {
                venueId: { type: "string", enum: Planner.venueIds(), description: "The venue id from website_get_directory." },
                start: { type: "string", minLength: 5, maxLength: 5, description: "Arrival time, 24-hour HH:MM." },
                end: { type: "string", minLength: 5, maxLength: 5, description: "Leaving time, 24-hour HH:MM." },
              },
            },
          },
        },
      },
      execute: (args) => Planner.checkDay(args),
      ...extra,
    };
  }

  /**
   * Change how the page looks for the visitor.
   */
  static setDisplayAction() {
    const properties = {};
    for (const [key, option] of Object.entries(DISPLAY_OPTIONS)) {
      properties[key] = {
        type: "string",
        enum: Object.keys(option.values),
        description: `${option.label}: ${Object.entries(option.values).map(([value, words]) => `${value} (${words})`).join(", ")}.`,
      };
    }
    return {
      name: "set_display",
      description: "Call it only when the visitor asks to change how the page looks or reads, such as bigger text, higher contrast, less motion or wider text spacing. Changes only the settings you give; leave out the rest. Saved in this browser for every Access Day page, and the visitor can change it back with the Display menu. Returns the settings now in use.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: properties,
      },
      execute: (args) => DisplayPrefs.set(args),
    };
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
export { SiteActions };
