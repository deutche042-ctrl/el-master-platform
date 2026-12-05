import { Link } from "react-router-dom";
import { ArrowRight, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="mesh-bg relative flex min-h-[70vh] items-center justify-center overflow-hidden px-4">
      <div className="absolute inset-0 grid-pattern" />
      <div className="relative text-center">
        <p className="font-en text-7xl font-black text-gradient sm:text-8xl">404</p>
        <h1 className="mt-3 text-2xl font-bold">الصفحة مش موجودة</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          يمكن الرابط قديم أو اتكتب غلط. تعال نرجعك لمكان مفيد.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link to="/">
              <ArrowRight />
              الصفحة الرئيسية
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/courses">
              <Compass />
              تصفح الكورسات
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
