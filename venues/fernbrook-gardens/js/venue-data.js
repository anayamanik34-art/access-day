// Fernbrook Gardens' published access facts. Fictional venue for the Access Day demo.
// The page and the assistant both read these facts; nothing here is copied into the
// agent network's instructions.
export const VENUE = {
  id: "fernbrook_gardens",
  name: "Fernbrook Gardens",
  kind: "Botanic garden with glasshouses, a sensory garden and woodland trail",
  address: "Fernbrook Road, Larkhaven",
  phone: "555-0189",
  email: "visit@fernbrook.example",
  hours: {
    monday: { open: "09:00", close: "18:00" },
    tuesday: { open: "09:00", close: "18:00" },
    wednesday: { open: "09:00", close: "18:00" },
    thursday: { open: "09:00", close: "18:00" },
    friday: { open: "09:00", close: "18:00" },
    saturday: { open: "09:00", close: "18:00" },
    sunday: { open: "09:00", close: "18:00" },
  },
  quietTimes: "Weekday mornings before 11:00 are quietest. School groups usually visit Wednesday and Thursday from 11:00 to 14:00.",
  typicalVisitMinutes: 120,
  lastChecked: "2026-12-01",
  topics: {
    arrival: {
      title: "Getting here and parking",
      facts: [
        "Eight accessible parking bays next to the visitor centre.",
        "The Fernbrook Gate stop for the low-floor 12 bus is at the main gate.",
      ],
    },
    entrance: {
      title: "Entrance",
      facts: [
        "Step-free entrance through the visitor centre, with automatic doors.",
      ],
    },
    getting_around: {
      title: "Getting around the garden",
      facts: [
        "The 1.2 km main loop is sealed and level, 2 metres wide.",
        "The sensory garden and both glasshouses are step-free.",
        "The woodland trail is loose gravel with slopes up to 1 in 8 and is not suitable for wheelchairs.",
        "Two mobility scooters to borrow free; book by phone at least a day ahead.",
      ],
    },
    toilets: {
      title: "Toilets",
      facts: [
        "Accessible toilets at the visitor centre and by the glasshouses.",
        "No changing room with a hoist.",
      ],
    },
    seating_and_rest: {
      title: "Seating and rest",
      facts: [
        "Benches with backrests about every 100 metres on the main loop.",
        "Shaded seating in the sensory garden.",
      ],
    },
    sensory: {
      title: "Sensory",
      facts: [
        "The sensory garden has scented plants, textured paths and water you can touch.",
        "The tropical glasshouse is hot (around 28 °C) and humid.",
        "Mostly calm and quiet outdoors.",
      ],
    },
    hearing: {
      title: "Hearing",
      facts: [
        "Hearing loop at the visitor centre desk.",
        "Garden signs are written, with no audio-only information.",
      ],
    },
    sight: {
      title: "Sight",
      facts: [
        "Braille and tactile signs along the main loop.",
        "Large-print garden map at the visitor centre.",
        "The main loop has a raised edge you can follow with a cane.",
      ],
    },
    assistance: {
      title: "Assistance and tickets",
      facts: [
        "Assistance dogs welcome, except inside the butterfly house.",
        "Entry is free for everyone.",
      ],
    },
  },
  barriers: [
    "The woodland trail is gravel and steep, not suitable for wheelchairs.",
    "No changing room with a hoist.",
    "The tropical glasshouse is hot and humid.",
    "Assistance dogs cannot go into the butterfly house.",
  ],
  cannotDo: [
    "book scooters online (phone only)",
    "arrange guided tours",
    "sell food",
  ],
};
