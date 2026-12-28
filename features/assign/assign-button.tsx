"use client";
import { Plus } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useAssign } from "./assign-store";

export function AssignButton({ prefill, children, ...props }: { prefill?: Parameters<ReturnType<typeof useAssign>["open"]>[0]; children?: React.ReactNode } & Omit<ButtonProps, "onClick" | "children">) {
  const { open } = useAssign();
  return (
    <Button onClick={() => open(prefill)} {...props}>
      {children ?? <><Plus size={18} /> Assign task</>}
    </Button>
  );
}
