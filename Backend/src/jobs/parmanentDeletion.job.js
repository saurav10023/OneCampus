// jobs/permanentDeletion.job.js
import { User } from "../models/user.model.js";
import Setup from "../models/TimeTable/setup.model.js";
import ScheduleRole from "../models/Official/scheduleRole.model.js";
import { deleteSetupWithChildren } from "../services/setup.service.js";
import { deleteFromCloudinary } from "../utils/cloudinary.js";
import { clearUserCache } from "../middlewares/auth.middleware.js";
import { ACCOUNT_DELETION_GRACE_DAYS } from "../utils/constants.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Permanently deletes accounts soft-deleted at least ACCOUNT_DELETION_GRACE_DAYS ago.
const runPermanentDeletion = async () => {
    const cutoff = new Date(Date.now() - ACCOUNT_DELETION_GRACE_DAYS * DAY_MS);

    const candidates = await User.find({
        isDeleted: true,
        deletedAt: { $lte: cutoff }
    })
        .select("_id avatarPublicId")
        .lean();

    let deletedCount = 0;

    for (const { _id, avatarPublicId } of candidates) {
        // Re-check inside atomic claim/delete check so restored users are never removed.
        const stillExpired = await User.exists({
            _id,
            isDeleted: true,
            deletedAt: { $lte: cutoff }
        });
        if (!stillExpired) continue;

        try {
            const setups = await Setup.find({ ownerId: _id });
            for (const setup of setups) {
                await deleteSetupWithChildren(setup, _id, { alsoUnpublish: true });
            }
            await ScheduleRole.deleteMany({ userId: _id });

            const result = await User.deleteOne({
                _id,
                isDeleted: true,
                deletedAt: { $lte: cutoff }
            });

            if (result.deletedCount === 1) {
                deletedCount++;
                clearUserCache(_id);
                if (avatarPublicId) {
                    await deleteFromCloudinary(avatarPublicId).catch(() => {});
                }
            }
        } catch (err) {
            console.error(`Permanent deletion failed for user ${_id}:`, err.message);
        }
    }

    return deletedCount;
};

// Call once from index.js after the database is connected.
// Single-instance only; use node-cron or a platform scheduler if you run several servers.
const startPermanentDeletionJob = () => {
    const tick = async () => {
        try {
            const count = await runPermanentDeletion();
            if (count > 0) console.log(`Permanent deletion job: removed ${count} account(s)`);
        } catch (error) {
            console.error("Permanent deletion job failed:", error.message);
        }
    };

    tick();
    const timer = setInterval(tick, DAY_MS);
    timer.unref(); // don't keep the process alive just for this timer
    return timer;
};

export { runPermanentDeletion, startPermanentDeletionJob };