import { toLocalDate } from "@calorie-tracker/shared";
import { useEffect, useState } from "react";

/** Today's local date. Checks regularly so it changes after midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDate(new Date()));

  useEffect(() => {
    const timer = setInterval(() => setToday(toLocalDate(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);

  return today;
}
