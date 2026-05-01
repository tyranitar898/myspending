import Anthropic from "@anthropic-ai/sdk";
import { normalizeDescription } from "../lib/normalize-description";

const samples = [
  "LYFT *2 RIDES -05 HELP.LYFT.COM",
  "UBER *TRIP HELP.UBER.COM",
  "UDON MUGIZO - SAN FR SAN FRANCISCO",
  "CHRISTY SPORTS -CHRIS SECOND LEVEL",
  "WHOLEFDS PTH SAN FRANCISCO",
];

const cats = `- clothing: Clothing
- restaurants: Restaurants
- transportation: Transportation
- online: Online
- subscription: Subscription
- gym: Gym
- entertainment: Entertainment
- groceries: Groceries
- travel: Travel
- bills: Bills/Utilities
- other: Other`;

async function main() {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
  for (const s of samples) {
    const norm = normalizeDescription(s);
    try {
      const r = await client.messages.create({
        model, max_tokens: 100,
        system: `You classify credit card merchant strings into spending categories.
Output JSON only with shape: { "label": "<category-id>", "confidence": 0.0-1.0 }.
Use exactly one of the provided category ids. If unsure, choose "other" with low confidence.`,
        messages: [{ role: "user", content: `Categories:\n${cats}\n\nMerchant: "${norm}"\n\nJSON:` }],
      });
      const t = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
      console.log(`OK  "${norm}" → ${t}`);
    } catch (e: any) {
      console.log(`ERR "${norm}" → ${e.status}/${e.message}`);
    }
  }
}
main();
