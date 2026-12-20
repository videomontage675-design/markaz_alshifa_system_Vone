import { todayAtCenter } from "@alshifa/domain";
import { phraseOfDay } from "../lib/appreciation";

/** عبارة التقدير أعلى كل رئيسية: واحدة لليوم كله. */
export function Praise() {
  const phrase = phraseOfDay(todayAtCenter());
  return (
    <figure className="praise">
      <blockquote>{phrase.text}</blockquote>
      {phrase.source && <figcaption>{phrase.source}</figcaption>}
    </figure>
  );
}
