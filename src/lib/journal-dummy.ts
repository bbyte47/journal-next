export type JournalImage = {
  src: string;
  alt: string;
};

export type JournalEntry = {
  weatherItems: string[];
  quote: string;
  quoteAuthor: string;
  dailyLogItems: Array<[string, string]>;
  images: JournalImage[];
};

const QUOTES: Array<[quote: string, author: string]> = [
  ["I intend to live forever. So far, so good.", "Gregg Flora"],
  ["Start where you are. Use what you have. Do what you can.", "Arthur Ashe"],
  ["A little progress each day adds up to big results.", "Satya Nani"],
  ["Success is the sum of small efforts repeated day in and day out.", "Robert Collier"],
  ["The secret of getting ahead is getting started.", "Mark Twain"]
];

const BREAKFASTS = ["Honey Bun, cereal", "Eggs, toast, orange", "Oatmeal, banana", "Yogurt, granola"];
const LUNCHES = [
  "Salad, toast, hamburger & spaghetti sauce, pizza slice",
  "Turkey sandwich, chips, apple",
  "Chicken soup, crackers, pear",
  "Taco bowl, rice, salsa"
];
const SUPPERS = ["Fish & fries", "Chicken and rice", "Pasta and meatballs", "Beef stew and bread"];
const SNACKS = ["Swiss roll", "Peanuts", "Popcorn", "Trail mix"];
const BM_OPTIONS = ["Normal", "TBD", "None", "Light"];

function toSeed(dateParam: string): number {
  return Number(dateParam.replaceAll("-", ""));
}

export function buildDummyEntry(dateParam: string): JournalEntry {
  const seed = toSeed(dateParam);
  const forecastHigh = 48 + (seed % 23);
  const forecastLow = forecastHigh - (10 + (seed % 8));
  const rainChance = (seed * 13) % 85;
  const windMph = 5 + (seed % 12);
  const quoteIndex = seed % QUOTES.length;
  const [quote, quoteAuthor] = QUOTES[quoteIndex];

  const sunriseHour = 6 + (seed % 2);
  const sunriseMinute = (18 + seed) % 60;
  const sunsetHour = 7 + (seed % 2);
  const sunsetMinute = (42 + seed) % 60;
  const amPmSunset = sunsetHour >= 12 ? "pm" : "am";

  const weatherItems = [
    `Today: ${forecastHigh}°F Cloud cover shifting through the day. Rain chance ${rainChance}%.`,
    `Tonight: ${forecastLow}°F Breezy with winds near ${windMph} mph.`,
    `Tomorrow Day: ${forecastHigh + 1}°F Mix of sun and clouds.`,
    `Tomorrow Night: ${forecastLow - 1}°F Mostly clear.`,
    `Sunrise: ${sunriseHour}:${sunriseMinute.toString().padStart(2, "0")} am`,
    `Sunset: ${sunsetHour}:${sunsetMinute.toString().padStart(2, "0")} ${amPmSunset}`
  ];

  const dailyLogItems: Array<[string, string]> = [
    ["Breakfast", BREAKFASTS[seed % BREAKFASTS.length]],
    ["Lunch", LUNCHES[seed % LUNCHES.length]],
    ["Supper", SUPPERS[seed % SUPPERS.length]],
    ["Snacks", SNACKS[seed % SNACKS.length]],
    ["Weight", (215 + (seed % 12) + (seed % 10) / 10).toFixed(1)],
    ["Sugar", `${96 + (seed % 55)}`],
    ["BP", `${108 + (seed % 14)}/${64 + (seed % 12)} ${68 + (seed % 20)}`],
    ["Water", `${1 + (seed % 6)}`],
    ["BM", BM_OPTIONS[seed % BM_OPTIONS.length]]
  ];

  const isEvenDate = seed % 2 === 0;
  const images: JournalImage[] = isEvenDate
    ? [
        {
          src: "/uploads/journal_images/lake-sunrise.svg",
          alt: "Scenic lake and lighthouse placeholder"
        },
        {
          src: "/uploads/journal_images/forest-trail.svg",
          alt: "Forest path placeholder"
        }
      ]
    : [
        {
          src: "/uploads/journal_images/forest-trail.svg",
          alt: "Forest path placeholder"
        },
        {
          src: "/uploads/journal_images/lake-sunrise.svg",
          alt: "Scenic lake and lighthouse placeholder"
        }
      ];

  return {
    weatherItems,
    quote,
    quoteAuthor,
    dailyLogItems,
    images
  };
}
