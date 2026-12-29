import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Link2 } from "lucide-react";
import { officialApi } from "../api/endpoints";
import { useAuth } from "../context/AuthContext";
import { Card, Modal, cx } from "./Ui";
import OfficialJoin from "./OfficialJoin";

const OfficialConnectPrompt = ({ setup, onJoined, className }) => {
  const { user } = useAuth();
  const isGeneral = user?.campusMode === "general";
  const setupId = setup?._id;
  const linked = Boolean(setup?.officialScheduleId || setup?.officialSchedule);
  const [schedules, setSchedules] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [openModal, setOpenModal] = useState(false);

  useEffect(() => {
    if (isGeneral || !setupId || linked) return undefined;
    let alive = true;
    officialApi
      .schedules(setupId)
      .then((list) => {
        if (alive) setSchedules(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (alive) setSchedules([]);
      });
    return () => {
      alive = false;
    };
  }, [isGeneral, setupId, linked]);

  const activeSchedules = isGeneral || !setupId || linked ? [] : schedules;
  if (isGeneral || !setupId || linked || activeSchedules.length === 0) return null;

  const first = activeSchedules[0];
  const label = [first.branch, first.section && `Sec ${first.section}`, first.semesterLabel, first.academicYear]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Card className={cx("p-4 border-[color:var(--info-line)] bg-[color:var(--info-bg)]/55", className)}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[color:var(--surface)] border border-[color:var(--info-line)] text-[color:var(--info-icon)] flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[color:var(--ink)]">
                Official CR timetable available{activeSchedules.length > 1 ? ` (${activeSchedules.length})` : ""}
              </p>
              <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 truncate">
                {label || "Published by your Class Representative"} — connect to get automatic holidays & cancellations.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="h-9 px-3.5 rounded-xl bg-[color:var(--accent)] text-white text-[13px] font-semibold hover:bg-[color:var(--accent-hover)] transition-colors"
            >
              Connect
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Collapse details" : "Expand details"}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--surface)] hover:text-[color:var(--ink)] transition-colors"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-[color:var(--info-line)]/60 text-[13px] text-[color:var(--body)] space-y-1">
            {activeSchedules.slice(0, 3).map((s) => (
              <div key={s._id || s.id} className="flex items-center justify-between gap-2">
                <span className="font-medium text-[color:var(--ink)]">
                  {[s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(" – ")}
                </span>
                {s.createdBy?.fullName && <span className="text-[12px] text-[color:var(--muted)]">CR: {s.createdBy.fullName}</span>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Connect official schedule" size="xl">
        <OfficialJoin
          setupId={setupId}
          autoContinue
          onJoined={() => {
            setOpenModal(false);
            onJoined?.();
          }}
        />
      </Modal>
    </>
  );
};

export default OfficialConnectPrompt;
