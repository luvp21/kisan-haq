export const dynamic = "force-dynamic";

export default function Home() {
  const aiReady = Boolean(process.env.GEMINI_API_KEY);
  return (
    <main>
      <h1>Kisan Haq</h1>
      <p>Report crop damage by speaking.</p>
      <p>AI extraction: {aiReady ? "key set" : "key not set"}</p>
      <p>Starter skeleton. The voice flow is not built yet.</p>
    </main>
  );
}
