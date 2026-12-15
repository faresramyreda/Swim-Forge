export interface Source { name: string; url: string }
const asu: Source = { name: "ASU News, report of a Bob Bowman talk, January 2017", url: "https://news.asu.edu/20170130-sun-devil-life-bob-bowman-uses-michael-phelps-explain-how-achieve-excellence" };
const aom: Source = { name: "The Art of Manliness, podcast 887 with Bob Bowman", url: "https://www.artofmanliness.com/character/self-improvement/podcast-887-the-golden-rules-of-success/" };
export const PRINCIPLES: { title: string; idea: string; inApp: string; source: Source }[] = [
  { title: "Dream far, plan near", idea: "Pair a long-term dream with short, medium and long goals that have dates.", inApp: "Goals are split into long-term, season and next-session process goals.", source: asu },
  { title: "Write it down", idea: "A goal on paper means more than one in your head, and it can stay private.", inApp: "Your goals are written in one place and are private unless you share them.", source: asu },
  { title: "Details decide", idea: "Small technical points, such as the finish, can settle a race.", inApp: "Video review measures starts, breakouts, turns and stroke timing one event at a time.", source: asu },
  { title: "Trust the process", idea: "Progress is uneven and comes from steady daily work.", inApp: "The dashboard shows the next session first. Missed days are never punished.", source: asu },
  { title: "Adjust when things change", idea: "Plans need to move when things go wrong, with a coach as the guide.", inApp: "The plan suggests changes, explains each one, and waits for you or your coach to accept.", source: asu },
  { title: "Keep a routine", idea: "A dependable daily routine supports good work.", inApp: "The daily check-in takes about a minute and keeps the same questions.", source: aom },
];
export const NUTRITION_SOURCES: Source[] = [
  { name: "American Academy of Pediatrics, sports nutrition for busy families", url: "https://www.healthychildren.org/english/healthy-living/nutrition/pages/sports-nutrition-for-busy-families-and-busy-lifestyles.aspx" },
  { name: "Nemours KidsHealth, feeding your child athlete", url: "https://kidshealth.org/en/parents/feed-child-athlete.html" },
  { name: "Sleep in young athletes, review article (PMC10293556)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10293556" },
];
export const RULES_SOURCE: Source = { name: "World Aquatics swimming reference card, March 2026", url: "https://resources.fina.org/fina/document/2026/03/16/b5e32601-4fdf-4943-9879-947b42f79c56/Swimming-Reference-Card-13.03.2026.docx" };
export const DISCLAIMER = "SWIMFORGE is independent. Bob Bowman did not design it, does not endorse it, and has no part in it. The ideas are paraphrased from public sources, and the coaching voice in the app is our own.";
