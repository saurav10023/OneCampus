import { Link } from "react-router-dom";
import { ArrowLeft, Home } from "lucide-react";
import { Card } from "../components/Ui";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <Card className="max-w-md w-full p-7 text-center space-y-4">
        <p className="text-[44px] font-bold tracking-tight text-[color:var(--accent-soft)] leading-none">404</p>
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-bold text-[color:var(--ink)]">Page not found</h1>
          <p className="text-[14px] text-[color:var(--muted)]">
            That route doesn&apos;t exist or may have moved.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[color:var(--accent)] text-white text-[13.5px] font-semibold hover:bg-[color:var(--accent-hover)]"
          >
            <Home className="w-4 h-4" /> Go home
          </Link>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[13.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
          >
            <ArrowLeft className="w-4 h-4" /> Go back
          </button>
        </div>
      </Card>
    </div>
  );
}
