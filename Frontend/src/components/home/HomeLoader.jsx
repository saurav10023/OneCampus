import { Card } from "./Shared";
import { Skeleton } from "../Ux";

const HomeLoader = ({ mode = "home" }) => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading home">
    {mode === "session" && (
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-11 h-11 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-6 w-48" />
          </div>
          <Skeleton className="w-10 h-10 rounded-full" />
        </div>
        <Skeleton className="h-10 rounded-xl" />
        <div className="grid grid-cols-2 gap-2.5">
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      </Card>
    )}

    <Skeleton className="h-14 rounded-2xl" />

    <div className="grid lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-7 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </Card>

      <Card className="lg:col-span-5 p-5 space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="flex items-center gap-4">
          <Skeleton className="w-20 h-20 rounded-full shrink-0" />
          <div className="flex-1 grid grid-cols-3 gap-2">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
        </div>
        <Skeleton className="h-11 rounded-xl" />
      </Card>
    </div>
  </div>
);

export default HomeLoader;
