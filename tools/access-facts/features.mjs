// Open Access Facts 0.2: the machine-readable features a venue may publish, and how a
// feature points at the sentence that proves it.
//
// A feature is never a bare claim. Each one names the published facts it rests on, with
// evidence pointers such as "entrance.0" (the first fact under topics.entrance),
// "known_barriers.2" or "venue.quiet_times". The validator refuses a pointer that does
// not resolve, so every badge an agent or page shows can quote the venue's own words.
//
// A feature a venue does not publish is unknown. Readers must never fill the gap.

/**
 * The feature vocabulary. "true" means the venue has it; "false" means the venue says it
 * does not. Hazards (such as loud_or_flashing) are true when the hazard is present.
 */
export const FEATURES = {
  step_free_entrance: "There is a step-free way in.",
  ramp_on_request: "A ramp is brought on request where there is a step.",
  step_free_throughout: "Every public area is step-free.",
  accessible_toilet: "There is an accessible toilet.",
  changing_place_hoist: "There is a full changing room with a hoist and an adult-sized bench.",
  mobility_aid_loan: "Wheelchairs, scooters or stools can be borrowed.",
  seating_throughout: "There is seating with backs along the way.",
  quiet_space: "There is a quieter place to sit away from the crowd.",
  loud_or_flashing: "Some areas have loud sound or flashing light (a hazard when true).",
  sensory_kit: "Ear defenders or a sensory map are offered.",
  hearing_loop: "There is a hearing loop.",
  captions_or_written: "Films are captioned, or information is written down.",
  sign_language: "There are sign language tours or staff.",
  large_print_or_braille: "Large-print or braille information is offered.",
  audio_or_read_aloud: "An audio guide, or staff who read aloud, are offered.",
  tactile: "There are tactile objects, signs or paths.",
  assistance_dogs_welcome: "Assistance dogs are welcome.",
  assistance_dog_restrictions: "Assistance dogs cannot go into some areas (a limit when true).",
  allergen_info: "Allergen information is kept for food served.",
};

export const FEATURE_IDS = Object.keys(FEATURES);

/**
 * Kinds of time window a venue can publish, each with its own evidence.
 */
export const WINDOW_KINDS = ["quiet", "busy"];

const POINTER = /^(?:([a-z_]+)\.(\d+)|known_barriers\.(\d+)|venue\.(quiet_times|opening_hours))$/;

/**
 * Find the published text an evidence pointer names.
 *
 * :param doc: The Open Access Facts document.
 * :param pointer: Such as "entrance.0", "known_barriers.1" or "venue.quiet_times".
 * :return: {topic, title, text} or null when the pointer does not resolve.
 */
export function resolveEvidence(doc, pointer) {
  if (typeof pointer !== "string") {
    return null;
  }
  const match = POINTER.exec(pointer);
  if (!match) {
    return null;
  }
  if (pointer.startsWith("known_barriers.")) {
    const text = doc?.known_barriers?.[Number(pointer.split(".")[1])];
    return typeof text === "string" ? { topic: "known_barriers", title: "Known barriers", text } : null;
  }
  if (pointer === "venue.quiet_times") {
    const text = doc?.venue?.quiet_times;
    return typeof text === "string" && text ? { topic: "quiet_times", title: "Quiet times", text } : null;
  }
  if (pointer === "venue.opening_hours") {
    return doc?.venue?.opening_hours ? { topic: "opening_hours", title: "Opening hours", text: describeHours(doc.venue.opening_hours) } : null;
  }
  const topic = doc?.topics?.[match[1]];
  const text = topic?.facts?.[Number(match[2])];
  return typeof text === "string" ? { topic: match[1], title: topic.title, text } : null;
}

/**
 * Opening hours as one readable line.
 */
export function describeHours(hours) {
  return Object.entries(hours)
    .map(([day, slot]) => `${day[0].toUpperCase()}${day.slice(1, 3)} ${slot ? `${slot.open}–${slot.close}` : "closed"}`)
    .join(", ");
}
