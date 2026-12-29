import { useAuth } from "../../context/AuthContext";
import { cx } from "../Ui";
import { Card, toIso } from "./Shared";
import StudentBriefBar from "./StudentBriefBar";
import ScheduleCard from "./ScheduleCard";
import AttendanceCard from "./AttendanceCard";
import SkipPlanner from "./SkipPlanner";
import { WeekCard, EventsCard, OfficialCard } from "./CalendarPanels";

export default function DashboardView({
  vm,
  remaining,
  note,
  onMark,
  onBulkMark,
  onReadAll,
  onLoadDay,
  scheduleSectionRef,
  markFocusSignal = 0,
  markHighlighted = false,
}) {
  const { user } = useAuth();
  const isGeneral = !vm?.demo && user?.campusMode === "general";

  return (
    <div className="space-y-3 sm:space-y-4">
      <StudentBriefBar vm={vm} note={note} onBulkMark={onBulkMark} onReadAll={onReadAll} />

      <div className="grid lg:grid-cols-12 gap-3 sm:gap-4 items-start">
        <div ref={scheduleSectionRef} className="lg:col-span-7 min-w-0 scroll-mt-24">
          {vm.today ? (
            <ScheduleCard
              today={vm.today}
              days={vm.days || []}
              events={vm.events || []}
              note={note}
              onMark={onMark}
              onLoadDay={onLoadDay}
              demo={vm.demo}
              att={vm.att}
              target={vm.target}
              remaining={remaining}
              focusSignal={markFocusSignal}
              highlighted={markHighlighted}
            />
          ) : (
            <Card className="p-5 text-[13.5px] text-[color:var(--muted)]">Today&apos;s classes could not be loaded.</Card>
          )}
        </div>
        <div className="lg:col-span-5 min-w-0 space-y-3 sm:space-y-4">
          <AttendanceCard att={vm.att} target={vm.target} demo={vm.demo} />
          <SkipPlanner att={vm.att} target={vm.target} remaining={remaining} defaultOpen={!!vm.demo} />
        </div>
      </div>

      {vm.week?.length > 0 && <WeekCard week={vm.week} demo={vm.demo} />}

      <div className={cx("grid gap-3 sm:gap-4 [&>*]:min-w-0", !isGeneral && "md:grid-cols-2")}>
        <EventsCard events={vm.events || []} today={vm.today?.date || toIso(new Date())} demo={vm.demo} />
        {!isGeneral && <OfficialCard official={vm.official} onReadAll={onReadAll} demo={vm.demo} />}
      </div>
    </div>
  );
}
