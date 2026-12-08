// Kettlewick Café's published access facts. Fictional venue for the Access Day demo.
// The page and the assistant both read these facts; nothing here is copied into the
// agent network's instructions.
export const VENUE = {
  id: "kettlewick_cafe",
  name: "Kettlewick Café",
  kind: "Small café serving breakfast, lunch and cake",
  address: "18 Mill Lane, Larkhaven",
  phone: "555-0174",
  email: "hello@kettlewick.example",
  hours: {
    monday: { open: "08:00", close: "16:00" },
    tuesday: { open: "08:00", close: "16:00" },
    wednesday: { open: "08:00", close: "16:00" },
    thursday: { open: "08:00", close: "16:00" },
    friday: { open: "08:00", close: "16:00" },
    saturday: { open: "08:00", close: "16:00" },
    sunday: { open: "09:00", close: "15:00" },
  },
  quietTimes: "Quietest before 11:00 and after 14:30. Music is off before 10:00.",
  typicalVisitMinutes: 45,
  lastChecked: "2026-11-28",
  topics: {
    arrival: {
      title: "Getting here and parking",
      facts: [
        "Two accessible parking bays on Mill Lane, 20 metres from the door.",
        "The Mill Lane stop for the low-floor 12 bus is 60 metres away, slightly uphill.",
      ],
    },
    entrance: {
      title: "Entrance",
      facts: [
        "One 8 cm step at the front door. Ring the bell by the door and staff bring a portable ramp.",
        "The door is 85 cm wide and opens inwards; staff will hold it.",
      ],
    },
    getting_around: {
      title: "Getting around inside",
      facts: [
        "Everything is on one level once inside.",
        "Tables can be moved. Two tables by the window are 75 cm high with room for a wheelchair.",
        "Order at the counter; staff bring food to your table.",
      ],
    },
    toilets: {
      title: "Toilets",
      facts: [
        "One accessible toilet with grab rails and an emergency cord.",
        "No changing room with a hoist. The nearest is at Tidemark Museum.",
      ],
    },
    seating_and_rest: {
      title: "Seating and rest",
      facts: [
        "Chairs with arms and backs at every table.",
        "A bench outside the door.",
      ],
    },
    sensory: {
      title: "Sensory",
      facts: [
        "It gets loud and busy from 12:00 to 14:00, with the coffee machine near the counter.",
        "The back corner table is the quietest spot.",
      ],
    },
    hearing: {
      title: "Hearing",
      facts: [
        "No hearing loop.",
        "Staff will write orders down, and the menu is on the wall and on paper.",
      ],
    },
    sight: {
      title: "Sight",
      facts: [
        "Large-print menu on request.",
        "Staff can read the menu aloud.",
      ],
    },
    assistance: {
      title: "Assistance and food needs",
      facts: [
        "Assistance dogs welcome.",
        "Allergen information is kept at the counter for every dish.",
        "Gluten-free bread and plant milk are always available.",
        "Soft food and smaller portions on request.",
      ],
    },
  },
  barriers: [
    "One 8 cm step at the entrance; a portable ramp is brought on request.",
    "Loud and busy from 12:00 to 14:00.",
    "No hearing loop.",
    "No changing room with a hoist.",
  ],
  cannotDo: [
    "take table bookings",
    "take orders online",
    "deliver food",
  ],
};
