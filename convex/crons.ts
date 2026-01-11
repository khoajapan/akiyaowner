import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

/**
 * Convex Cron Jobs
 *
 * Scheduled tasks for maintenance and cleanup.
 */

const crons = cronJobs();

/**
 * Expire old pending chat requests
 * Runs every hour on the hour
 */
crons.hourly(
  "expire-pending-requests",
  { minuteUTC: 0 }, // Every hour at :00
  internal.chatAccessRequests.expirePendingRequests
);

export default crons;
