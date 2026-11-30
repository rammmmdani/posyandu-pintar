import { Router } from "express";
import { authenticate } from "../../middlewares/auth.js";
import { requireRole } from "../../middlewares/role.js";
import { validate } from "../../middlewares/validate.js";
import * as controller from "./menus.controller.js";
import {
  createMenuSchema,
  updateMenuSchema,
  createChildMenuSchema,
  updateChildMenuSchema,
  childMenuExclusionSchema,
} from "./menus.schema.js";

const router = Router();

// Rekomendasi menu berdasarkan kebutuhan balita.
router.get(
  "/recommendations",
  authenticate,
  validate(controller.querySchema, "query"),
  controller.recommendations,
);

// Pengelolaan menu global.
router.get("/", authenticate, requireRole("koordinator"), controller.list);

router.post(
  "/",
  authenticate,
  requireRole("koordinator"),
  validate(createMenuSchema),
  controller.create,
);

router.patch(
  "/:id",
  authenticate,
  requireRole("koordinator"),
  validate(updateMenuSchema),
  controller.update,
);

// Pengelolaan menu khusus balita.
router.get(
  "/children/:childId",
  authenticate,
  requireRole("koordinator"),
  controller.listChildMenus,
);

router.post(
  "/children/:childId",
  authenticate,
  requireRole("koordinator"),
  validate(createChildMenuSchema),
  controller.createChildMenu,
);

router.patch(
  "/children/:childId/:menuId",
  authenticate,
  requireRole("koordinator"),
  validate(updateChildMenuSchema),
  controller.updateChildMenu,
);

// Pengecualian menu global untuk balita.
router.post(
  "/children/:childId/exclusions",
  authenticate,
  requireRole("koordinator"),
  validate(childMenuExclusionSchema),
  controller.excludeChildMenu,
);

router.delete(
  "/children/:childId/exclusions/:menuId",
  authenticate,
  requireRole("koordinator"),
  controller.removeChildMenuExclusion,
);

export default router;
