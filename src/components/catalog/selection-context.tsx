"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

// The current choice on a product page (size = variant index, upholstery index), shared by the
// gallery (caption, dimensions view, colour preview in 360°) and the configurator panel.
type Selection = {
  variant: number;
  setVariant: (i: number) => void;
  upholstery: number;
  setUpholstery: (i: number) => void;
  chair: number | null; // dining: index in the chair list, null = table alone
  setChair: (i: number | null) => void;
};

const SelectionContext = createContext<Selection>({
  variant: 0,
  setVariant: () => {},
  upholstery: 0,
  setUpholstery: () => {},
  chair: null,
  setChair: () => {},
});

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [variant, setVariant] = useState(0);
  const [upholstery, setUpholstery] = useState(0);
  const [chair, setChair] = useState<number | null>(null);
  return (
    <SelectionContext.Provider
      value={{ variant, setVariant, upholstery, setUpholstery, chair, setChair }}
    >
      {children}
    </SelectionContext.Provider>
  );
}

export const useSelection = () => useContext(SelectionContext);
