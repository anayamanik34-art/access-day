// Tidemark Museum's published access facts. Fictional venue for the Access Day demo.
// The page and the assistant both read these facts; nothing here is copied into the
// agent network's instructions.
export const VENUE = {
  id: "tidemark_museum",
  name: "Tidemark Museum",
  kind: "Museum of Larkhaven's harbour, boats and shore life",
  address: "3 Quayside Row, Larkhaven",
  phone: "555-0161",
  email: "access@tidemark.example",
  hours: {
    monday: null,
    tuesday: { open: "10:00", close: "17:00" },
    wednesday: { open: "10:00", close: "17:00" },
    thursday: { open: "10:00", close: "17:00" },
    friday: { open: "10:00", close: "17:00" },
    saturday: { open: "10:00", close: "17:00" },
    sunday: { open: "11:00", close: "16:00" },
  },
  quietTimes: "Tuesday 10:00 to 12:00 is a relaxed opening: sound effects off, lights lower and fewer visitors.",
  typicalVisitMinutes: 90,
  lastChecked: "2026-11-30",
  topics: {
    arrival: {
      title: "Getting here and parking",
      facts: [
        "Four accessible parking bays in the Quayside Row car park, 30 metres from the entrance on level paving.",
        "Drop-off point right outside the main door.",
        "The Harbour Front stop for the low-floor 12 bus is 150 metres away on a level path.",
      ],
    },
    entrance: {
      title: "Entrance",
      facts: [
        "Step-free main entrance with automatic doors 1.2 metres wide.",
        "The ticket desk has a lowered section at 76 cm.",
      ],
    },
    getting_around: {
      title: "Getting around inside",
      facts: [
        "Ground and first floor are step-free, linked by a lift (door 90 cm, car 1.1 by 1.4 metres).",
        "The Lighthouse Lens room is reached only by 22 stairs; a video tour of it plays on the ground floor.",
        "Two manual wheelchairs to borrow free at the desk, first come first served.",
      ],
    },
    toilets: {
      title: "Toilets",
      facts: [
        "Accessible toilet on each floor.",
        "Full changing room on the ground floor, with a ceiling hoist and an adult-sized changing bench.",
      ],
    },
    seating_and_rest: {
      title: "Seating and rest",
      facts: [
        "Benches with backrests in every gallery.",
        "Folding stools to borrow at the desk.",
        "A quiet room next to the lift on the first floor can be used any time.",
      ],
    },
    sensory: {
      title: "Sensory",
      facts: [
        "The Storm Gallery has loud sound effects and flashing lights every 10 minutes, with warning signs at the door.",
        "Ear defenders and a sensory map are free at the desk.",
        "The busiest time is 13:00 to 15:00 on weekends.",
      ],
    },
    hearing: {
      title: "Hearing",
      facts: [
        "Hearing loop at the ticket desk and in the film room.",
        "All films are captioned.",
        "British Sign Language tour on the first Saturday of each month at 11:00.",
      ],
    },
    sight: {
      title: "Sight",
      facts: [
        "Large-print and braille gallery guides at the desk.",
        "Audio guide on free loan, with tactile buttons.",
        "Touch table of ship models and shells on the ground floor.",
      ],
    },
    assistance: {
      title: "Assistance and tickets",
      facts: [
        "Assistance dogs welcome everywhere; water bowl at the desk.",
        "A companion or carer gets in free.",
        "Staff can meet you at the door if you call ahead.",
      ],
    },
  },
  barriers: [
    "The Lighthouse Lens room has stairs only (22 steps).",
    "The Storm Gallery has loud sounds and flashing lights.",
    "Closed on Mondays.",
  ],
  cannotDo: [
    "book or sell tickets online",
    "reserve a wheelchair in advance",
    "arrange transport",
  ],
  // Open Access Facts 0.2 features. Each one points at the published fact that proves it
  // (topic.index), so a page or agent can always quote the venue's own words.
  features: {
    step_free_entrance: { value: true, evidence: ["entrance.0"] },
    step_free_throughout: { value: false, evidence: ["getting_around.1", "known_barriers.0"] },
    accessible_toilet: { value: true, evidence: ["toilets.0"] },
    changing_place_hoist: { value: true, evidence: ["toilets.1"] },
    mobility_aid_loan: { value: true, evidence: ["getting_around.2", "seating_and_rest.1"] },
    seating_throughout: { value: true, evidence: ["seating_and_rest.0"] },
    quiet_space: { value: true, evidence: ["seating_and_rest.2"] },
    loud_or_flashing: { value: true, evidence: ["sensory.0", "known_barriers.1"] },
    sensory_kit: { value: true, evidence: ["sensory.1"] },
    hearing_loop: { value: true, evidence: ["hearing.0"] },
    captions_or_written: { value: true, evidence: ["hearing.1"] },
    sign_language: { value: true, evidence: ["hearing.2"] },
    large_print_or_braille: { value: true, evidence: ["sight.0"] },
    audio_or_read_aloud: { value: true, evidence: ["sight.1"] },
    tactile: { value: true, evidence: ["sight.2"] },
    assistance_dogs_welcome: { value: true, evidence: ["assistance.0"] },
  },
  timeWindows: [
    { kind: "quiet", days: ["tuesday"], from: "10:00", to: "12:00", evidence: ["venue.quiet_times"] },
    { kind: "busy", days: ["saturday", "sunday"], from: "13:00", to: "15:00", evidence: ["sensory.2"] },
  ],
};
