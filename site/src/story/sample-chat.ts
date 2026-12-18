export type Topic = "trip" | "agent" | "lease" | "web";

export interface Conversation {
  title: string;
  question: string;
  answer: string;
  badge?: string;
}

export const CONVERSATIONS: Record<Topic, Conversation> = {
  trip: {
    title: "Lisbon trip",
    question: "Plan a 3-day trip to Lisbon on a budget.",
    answer:
      "Here is a simple plan that keeps costs low.\n\nDay 1. Walk Alfama in the morning, then ride tram 28 to Graça for the view. Eat at a tasca: soup, grilled sardines and wine cost less than a museum ticket.\n\nDay 2. Take the train to Belém. The monastery cloister is worth the queue. Bring a picnic from the market and eat by the river.\n\nDay 3. Spend the morning in LX Factory, then watch the sunset from a miradouro. It is free, and locals bring their own drinks.",
  },
  agent: {
    title: "Notes tidy-up",
    question: "Sort my weekly notes and draft a summary.",
    answer:
      "Working through this one step at a time.\n\n✓ Read 14 notes in Weekly notes\n\n✓ Grouped them by project\n\n✓ Found 3 open to-dos\n\n✓ Drafted a one-page summary",
    badge: "Agent · working in background",
  },
  lease: {
    title: "Lease review",
    question: "What should I check before I sign this?",
    answer:
      'I read all 12 pages. Check these four points before you sign:\n\n1. The deposit is two months of rent, and clause 7 lets the landlord keep it for "wear". Ask for a move-in photo list.\n\n2. Rent goes up each year by inflation plus 2%.\n\n3. You must give 90 days of notice to leave, not 30.\n\n4. Subletting is not allowed without written consent.',
    badge: "Folder · Documents",
  },
  web: {
    title: "Weekend plans",
    question: "What's the weather in Lisbon this weekend?",
    answer:
      "Saturday looks sunny, around 24°C.\n\nSunday turns cloudy, with light rain in the afternoon and a high of 19°C. Pack a jacket for the evening.",
    badge: "Searched the web · 3 sources",
  },
};

export const FIRST_ANSWER = CONVERSATIONS.trip.answer;
export const HERO_ANSWER_SHOWN = 0.42;
