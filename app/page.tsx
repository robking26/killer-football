import { redirect } from "next/navigation";

export default function Home() {
  // Land on the new homepage (mode selection + Prem/World Cup toggle).
  // The network lobby still lives at /killer.
  redirect("/killer/test");
}
