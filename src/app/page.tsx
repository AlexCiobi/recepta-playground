import { Suspense } from "react";
import NichePicker from "@/components/NichePicker";

export default function Home() {
  return (
    <main className="min-h-dvh px-5 py-10 md:px-10 md:py-16">
      <div className="mx-auto max-w-[1040px]">
        <header className="mb-10 md:mb-14">
          <a href="https://receptio.ro" className="font-heading text-lg font-semibold tracking-tight text-[var(--brand-light)]">
            Receptio
          </a>
          <h1 className="font-heading mt-6 max-w-[16ch] text-[2.4rem] font-semibold leading-[1.05] tracking-tight md:text-[3.6rem]">
            Încearcă recepționerul pe o afacere ca a ta.
          </h1>
          <p className="mt-5 max-w-[52ch] text-[1.05rem] leading-relaxed text-[var(--text-dim)]">
            Alege o nișă și primești o afacere demo cu prețuri, program și echipă. Vorbește cu recepționerul, scrie-i,
            dă-i o recenzie. În dreapta vezi ce ajunge în agendă și ce mesaje ar primi clientul. Nimic nu e simulat:
            programarea pe care o faci e scrisă într-o bază de date reală, doar a ta, timp de 24 de ore.
          </p>
        </header>
        <Suspense>
          <NichePicker />
        </Suspense>
      </div>
    </main>
  );
}
