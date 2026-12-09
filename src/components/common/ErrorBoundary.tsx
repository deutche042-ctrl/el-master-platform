import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { captureException } from "@/lib/monitoring";

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Elmestar render error", error, info);
    captureException(error, { componentStack: info.componentStack });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mesh-bg grid min-h-svh place-items-center px-4">
          <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lift">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-danger/10 text-danger">
              <AlertTriangle className="size-6" />
            </span>
            <h1 className="mt-4 text-xl font-bold">حصلت مشكلة غير متوقعة</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              جرّب تعيد تحميل الصفحة. لو المشكلة اتكررت، تواصل مع الدعم على واتساب.
            </p>
            <Button className="mt-6" onClick={() => window.location.reload()}>
              <RotateCcw />
              إعادة التحميل
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
