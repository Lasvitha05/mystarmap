export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { date, time, locationName } = req.body;

  if (!date) {
    return res.status(400).json({ error: "Date is required" });
  }

  const MONTHS = ["January","February","March","April","May","June",
                  "July","August","September","October","November","December"];
  const [y, m, d] = date.split("-");
  const monthName = MONTHS[parseInt(m) - 1];
  const timeStr = time ? ` at ${time}` : "";
  const locStr = locationName ? ` in ${locationName}` : "";

  const prompt = `You are a celestial poet. Write exactly 3 lyrical sentences for someone born on ${monthName} ${parseInt(d)}, ${y}${timeStr}${locStr}. Reference the season, the night sky's mood, the location, and cosmic destiny. Each sentence should feel like a gift from the universe — lyrical, evocative, unforgettable. Return only the 3 sentences, nothing else.`;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.GROQ_KEY}`  // ← from Vercel env
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 220,
        temperature: 0.92
      })
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(response.status).json({ error: err });
    }

    const data = await response.json();
    const poem = data.choices[0].message.content.trim();
    return res.status(200).json({ poem });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
