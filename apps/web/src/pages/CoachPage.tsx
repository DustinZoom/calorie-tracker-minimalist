import { DietCard } from "../components/coach/DietCard";
import { FoodIdeasCard } from "../components/coach/FoodIdeasCard";
import { MacrosCard } from "../components/coach/MacrosCard";

export function CoachPage({ userId, today }: { userId: string; today: string }) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">
        When you use a feature, the details it needs, such as food names or percentages, are sent
        to an AI service. The AI can make mistakes. This is general information for adults, not
        medical advice. If you're pregnant, or have a medical condition or a history of disordered
        eating, talk to a doctor or dietitian instead.
      </p>
      <MacrosCard userId={userId} today={today} />
      <DietCard userId={userId} today={today} />
      <FoodIdeasCard userId={userId} />
    </div>
  );
}
