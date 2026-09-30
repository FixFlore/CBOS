"use client";

import { Button } from "@/components/ui/primitives";

export function PrintButton({ label }: { label: string }) {
  return <Button onClick={() => window.print()}>{label}</Button>;
}
