import { Router } from "express";

import VerifySession from "../controllers/auth/verifySession/verifySession.ts";
import { moderationController } from "../controllers/moderation/moderation.controller.ts";
import { contentLimiter, searchLimiter } from "../middlewares/rateLimit.ts";
import { requireRole } from "../middlewares/requireRole.ts";
import validate from "../middlewares/validate.ts";
import {
    AuditLogListQuery,
    CreateReportInput,
    IdParam,
    ModerationActionInput,
    ReportListQuery,
    UpdateReportInput,
} from "../schemas/api.schemas.ts";

const router = Router();
router.use(VerifySession);

router.post(
    "/reports",
    contentLimiter,
    validate({ body: CreateReportInput }),
    moderationController.createReport,
);

router.get(
    "/reports",
    searchLimiter,
    requireRole("moderator", "admin"),
    validate({ query: ReportListQuery }),
    moderationController.listReports,
);

router.patch(
    "/reports/:id",
    contentLimiter,
    requireRole("moderator", "admin"),
    validate({ params: IdParam, body: UpdateReportInput }),
    moderationController.updateReport,
);

router.post(
    "/actions",
    contentLimiter,
    requireRole("moderator", "admin"),
    validate({ body: ModerationActionInput }),
    moderationController.applyAction,
);

router.get(
    "/audit-logs",
    searchLimiter,
    requireRole("moderator", "admin"),
    validate({ query: AuditLogListQuery }),
    moderationController.listAuditLogs,
);

export default router;
