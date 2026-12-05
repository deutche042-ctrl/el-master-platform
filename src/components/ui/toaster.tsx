import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "@/components/theme-provider";

export function Toaster() {
  const { theme } = useTheme();
  return (
    <SonnerToaster
      theme={theme}
      dir="rtl"
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        className: "font-sans",
        style: { borderRadius: "14px" },
      }}
    />
  );
}
