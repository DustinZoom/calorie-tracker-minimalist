import {
  foodIdeasSchema,
  type FoodIdea,
  type FoodIdeasRequest,
} from "@calorie-tracker/shared";
import { useState, type FormEvent } from "react";
import { useCoach } from "../../useCoach";
import { CoachButton, CoachCard } from "./CoachCard";

function IdeaList({ title, ideas }: { title: string; ideas: FoodIdea[] }) {
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      {ideas.length === 0 ? (
        <p className="mt-2 text-gray-600">No new ideas this time. Try again.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {ideas.map((idea) => (
            <li key={idea.name}>
              <p className="font-medium">{idea.name}</p>
              <p className="text-sm text-gray-600">{idea.reason}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FoodIdeasCard({ userId }: { userId: string }) {
  const [avoid, setAvoid] = useState("");
  const { result, error, loading, ask } = useCoach("/coach/food-ideas", userId, foodIdeasSchema);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const request: FoodIdeasRequest = { avoid };
    void ask(request);
  }

  return (
    <CoachCard
      title="Get new food ideas"
      description="Suggests nutritious protein and carb sources that aren't in your food log or saved foods."
      error={error}
      loading={loading}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-sm">
          Allergies or foods to avoid (optional, sent to the AI but not saved)
          <input
            className="mt-1 w-full rounded border border-gray-300 p-2"
            maxLength={200}
            value={avoid}
            onChange={(event) => setAvoid(event.target.value)}
          />
        </label>
        <CoachButton loading={loading}>Get food ideas</CoachButton>
      </form>

      {result && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <IdeaList title="Protein" ideas={result.protein} />
            <IdeaList title="Carbs" ideas={result.carbs} />
          </div>
          <p className="text-sm text-gray-600">
            The AI can make mistakes. If you have an allergy, always check the ingredients.
          </p>
        </>
      )}
    </CoachCard>
  );
}
