export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { date, lat, lng } = req.body;

  if (!date || lat === undefined || lng === undefined) {
    return res.status(400).json({ error: "date, lat, and lng are required" });
  }

  const token = Buffer.from(
    `${process.env.ASTRO_APP_ID}:${process.env.ASTRO_SECRET}`
  ).toString("base64");

  try {
    const response = await fetch("https://api.astronomyapi.com/api/v2/studio/star-chart", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        style: "navy",
        observer: { latitude: lat, longitude: lng, date },
        view: {
          type: "area",
          parameters: {
            position: { equatorial: { rightAscension: 0, declination: 0 } },
            zoom: 1.5
          }
        }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(response.status).json({ error: err });
    }

    const data = await response.json();
    return res.status(200).json({ imageUrl: data.data.imageUrl });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
