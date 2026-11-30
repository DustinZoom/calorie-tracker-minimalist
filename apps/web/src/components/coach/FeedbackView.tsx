import type { Feedback } from "@calorie-tracker/shared";

const ratings = {
  good: { label: "Good", style: "bg-green-100 text-green-900" },
  okay: { label: "Okay", style: "bg-yellow-100 text-yellow-900" },
  needs_work: { label: "Needs work", style: "bg-red-100 text-red-900" },
};

export function FeedbackView({ feedback }: { feedback: Feedback }) {
  const { label, style } = ratings[feedback.rating];

  return (
    <div className="space-y-3">
      <span className={`inline-block rounded px-2 py-1 text-sm font-bold ${style}`}>{label}</span>
      <p>{feedback.summary}</p>
      <ol className="list-decimal space-y-3 pl-5">
        {feedback.points.map((point, index) => (
          // Points don't have IDs, and their order doesn't change.
          <li key={index}>
            <p className="font-medium">{point.title}</p>
            <p>{point.detail}</p>
            {point.suggestion && <p className="text-gray-600">Try this: {point.suggestion}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
