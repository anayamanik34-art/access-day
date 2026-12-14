// The Access Day planner's own data: the venues it knows, the access needs a visitor can
// pick, and the step-free routes between venues. Larkhaven and every venue are fictional.
//
// The planner does not copy any venue's access facts. It asks each venue's own agent
// network, which reads the venue's published facts.

/**
 * The venues the planner can ask. "page" and "network" (the venue's agent network
 * address) are relative to the planner's page; "assistant" is the partner tool name the
 * planner's agent uses for that venue.
 */
export const VENUES = [
  {
    id: "tidemark_museum",
    name: "Tidemark Museum",
    kind: "Museum of the harbour, boats and shore life",
    area: "Harbour front",
    page: "venues/tidemark-museum/index.html",
    network: "venues/tidemark-museum/tidemark_museum",
    assistant: "access_day_venues_tidemark_museum_tidemark_museum",
    facts: "venues/tidemark-museum/access-facts.json",
  },
  {
    id: "kettlewick_cafe",
    name: "Kettlewick Café",
    kind: "Small café for breakfast, lunch and cake",
    area: "Old town",
    // Published on its own origin, so calling it crosses a site boundary (consent card).
    page: "https://kettlewick-cafe.github.io/index.html",
    network: "https://kettlewick-cafe.github.io/kettlewick_cafe",
    assistant: "kettlewick_cafe",
    // The same file the café publishes at its origin (built from this repository).
    facts: "venues/kettlewick-cafe/access-facts.json",
    // A seated meal stop: the planner offers it for lunch and counts it as a rest.
    meal: true,
  },
  {
    id: "fernbrook_gardens",
    name: "Fernbrook Gardens",
    kind: "Botanic garden with glasshouses and a sensory garden",
    area: "Fernbrook valley",
    page: "venues/fernbrook-gardens/index.html",
    network: "venues/fernbrook-gardens/fernbrook_gardens",
    assistant: "access_day_venues_fernbrook_gardens_fernbrook_gardens",
    facts: "venues/fernbrook-gardens/access-facts.json",
  },
];

/**
 * The access needs a visitor can choose, with the words the page shows.
 */
export const NEEDS = [
  { id: "wheelchair", short: "wheelchair or scooter", label: "I use a wheelchair or mobility scooter" },
  { id: "limited_walking", short: "short walks only", label: "I can only walk short distances" },
  { id: "needs_rest", short: "regular rest", label: "I need regular places to sit and rest" },
  { id: "changing_room", short: "changing room with hoist", label: "I need a full changing room with a hoist" },
  { id: "low_vision", short: "low vision or blind", label: "I have low vision or am blind" },
  { id: "deaf_hoh", short: "Deaf or hard of hearing", label: "I am Deaf or hard of hearing" },
  { id: "sensory", short: "quiet, no flashing lights", label: "Noise, crowds or flashing lights are hard for me" },
  { id: "assistance_dog", short: "assistance dog", label: "I have an assistance dog" },
  { id: "food_needs", short: "food needs", label: "I have food allergies or dietary needs" },
];

/**
 * Days a visit can be planned for.
 */
export const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * Step-free routes between venues: minutes by wheelchair or slow walk, and how.
 * Keyed by both venue ids in alphabetical order, joined with "|". "alternatives" lists
 * other published ways, each with why it is not the first choice. A time the planner
 * does not know is null, never guessed.
 */
export const ROUTES = {
  "kettlewick_cafe|tidemark_museum": {
    minutes: 12,
    how: "Level pavement along Quayside Row and Mill Lane, with dropped kerbs at every crossing.",
  },
  "fernbrook_gardens|kettlewick_cafe": {
    minutes: 15,
    how: "Low-floor 12 bus from Mill Lane to Fernbrook Gate (8 minutes, every 20 minutes). The walking route has a steep hill.",
    alternatives: [
      { how: "Walk up Fernbrook Hill.", minutes: null, stepFree: false, caveat: "Steep hill: not step-free, and tiring on a low-energy day." },
    ],
  },
  "fernbrook_gardens|tidemark_museum": {
    minutes: 18,
    how: "Low-floor 12 bus from Harbour Front to Fernbrook Gate (12 minutes, every 20 minutes).",
  },
};
