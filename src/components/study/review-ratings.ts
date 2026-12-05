import type { CardRating } from "@/types/study";

export const REVIEW_RATING_OPTIONS: Array<{
  rating: CardRating;
  label: string;
  hint: string;
  className: string;
}> = [
  {
    rating: "again",
    label: "Again",
    hint: "Forgot it",
    className:
      "border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/10",
  },
  {
    rating: "hard",
    label: "Hard",
    hint: "Barely",
    className:
      "border-amber-500/30 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400 dark:hover:bg-amber-500/10",
  },
  {
    rating: "good",
    label: "Good",
    hint: "Knew it",
    className:
      "border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400 dark:hover:bg-emerald-500/10",
  },
  {
    rating: "easy",
    label: "Easy",
    hint: "Too easy",
    className: "border-accent/40 text-accent hover:bg-accent-soft",
  },
];
