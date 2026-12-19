import { useLayoutEffect, useRef, type ReactNode } from "react";

type DialogProps = {
  kind: "ballot" | "leave";
  close: () => void;
  children: ReactNode;
};

export function Dialog({ kind, close, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className={"sofa-" + kind} aria-labelledby={kind + "-heading"} ref={ref} onCancel={close}>
    {children}
  </dialog>;
}
