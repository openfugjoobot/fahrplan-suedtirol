import { Providers } from "./providers";
import { TimetableApp } from "@/components/TimetableApp";

export default function Home() {
  return (
    <Providers>
      <TimetableApp />
    </Providers>
  );
}
