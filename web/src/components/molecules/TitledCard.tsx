import type { ReactElement, ReactNode } from "react";
import { Card } from "../atoms/Card";
import { SectionTitle } from "../atoms/SectionTitle";

// TitledCard is a card under its section caption, with an icon that marks what it is about.
export function TitledCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle icon={icon}>{title}</SectionTitle>
      <Card className="flex flex-col gap-4 p-4">{children}</Card>
    </section>
  );
}
