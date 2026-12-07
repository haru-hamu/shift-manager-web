"use client";

import { Button } from "@/components/ui";
import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()}>
      <Printer size={18} />
      印刷する
    </Button>
  );
}
