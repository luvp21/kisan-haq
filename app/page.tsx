import { Landing } from "../components/Landing";

// Read the Gemini key at request time, so the page shows the current status.
export const dynamic = "force-dynamic";

export default function Home() {
  return <Landing aiReady={Boolean(process.env.GEMINI_API_KEY)} />;
}
