// Existing clients receive an explicit migration response without forwarding any requests.
export default function handler(_req, res) {
  return res.status(410).json({ error: 'This interview service has retired. Open the resume interview meeting to continue.' });
}
