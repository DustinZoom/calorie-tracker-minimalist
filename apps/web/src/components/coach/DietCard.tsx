import { dietResultSchema, type DietRequest } from "@calorie-tracker/shared";
import type { FormEvent } from "react";
import { useCoach } from "../../useCoach";
import { CoachButton, CoachCard } from "./CoachCard";
import { FeedbackView } from "./FeedbackView";

const FOODS_SHOWN = 5;

export function DietCard({ userId, today }: { userId: string; today: string }) {
  const { result, error, loading, ask } = useCoach("/coach/diet", userId, dietResultSchema);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const request: DietRequest = { today };
    void ask(request);
  }

  return (
    <CoachCard
      title="Rate my diet quality"
      description="Looks at which foods your calories and macros come from. It uses the last 7 days, including today."
      error={error}
      loading={loading}
    >
      <form onSubmit={handleSubmit}>
        <CoachButton loading={loading}>Rate my diet</CoachButton>
      </form>

      {result && (
        <>
          <table className="w-full text-left text-sm">
            <caption className="pb-2 text-left text-gray-600">
              Your biggest sources of calories. Days with food logged: {result.daysLogged}
            </caption>
            <thead>
              <tr className="border-b border-gray-200">
                <th className="py-2">Food</th>
                <th>Calories</th>
                <th>Protein</th>
                <th>Carbs</th>
              </tr>
            </thead>
            <tbody>
              {result.foods.slice(0, FOODS_SHOWN).map((food) => (
                <tr key={food.name}>
                  <th className="py-1 pr-2 font-normal break-words">{food.name}</th>
                  <td>{food.caloriePercent}%</td>
                  <td>{food.proteinPercent}%</td>
                  <td>{food.carbPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <FeedbackView feedback={result.feedback} />
        </>
      )}
    </CoachCard>
  );
}
