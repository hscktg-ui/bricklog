import topics from "./topics.mjs";

// Curated how-to content. The title and body only use the given label. No
// branch dates, pricing, inventory, testimonials or fabricated local facts.
export function editorialColumn(key, label) {
  if (!Object.hasOwn(topics,key) || typeof label !== "string") return null;
  const brand=label.trim();
  if (!brand || brand.length > 80 || /[<>\r\n{}]/u.test(brand)) return null;
  const render=text=>text.replaceAll("{brand}",()=>brand);
  const item=topics[key];
  const sections=item.sections.map(s=>({heading:render(s.heading),body:render(s.body)}));
  return { title:render(item.title), sections, conclusion:render(item.conclusion) };
}

export function columnChoices(label = "우리 매장") {
  return Object.entries(topics).map(([key,value])=>({
    key, label:value.title.replace("{brand}",()=>label),
  }));
}

export function columnCopy(article) {
  return [...article.sections.flatMap(s=>[s.heading,s.body]),article.conclusion].join("\n\n");
}
