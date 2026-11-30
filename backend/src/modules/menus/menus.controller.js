import { z } from "zod";
import * as service from "./menus.service.js";
import { sendSuccess } from "../../utils/response.js";
import { parseId } from "../../utils/parseId.js";

export const querySchema = z.object({
  child_id: z.coerce
    .number()
    .int()
    .positive({ message: "child_id wajib diisi" }),
  budget: z.coerce.number().int().min(0).max(10000000).optional(),
});

export async function recommendations(req, res) {
  const { child_id, budget } = req.validatedQuery;

  sendSuccess(res, {
    message: "Data berhasil diambil",
    data: await service.getRecommendations(req.user, child_id, budget),
  });
}

export async function list(req, res) {
  sendSuccess(res, {
    message: "Data berhasil diambil",
    data: await service.listMenus(),
  });
}

export async function create(req, res) {
  sendSuccess(res, {
    message: "Menu berhasil ditambahkan",
    data: await service.createMenu(req.user, req.body, req.ip),
    status: 201,
  });
}

export async function update(req, res) {
  sendSuccess(res, {
    message: "Menu berhasil diperbarui",
    data: await service.updateMenu(
      req.user,
      parseId(req.params.id),
      req.body,
      req.ip,
    ),
  });
}

export async function listChildMenus(req, res) {
  sendSuccess(res, {
    message: "Data berhasil diambil",
    data: await service.listChildMenus(req.user, parseId(req.params.childId)),
  });
}

export async function createChildMenu(req, res) {
  sendSuccess(res, {
    message: "Menu khusus balita berhasil ditambahkan",
    data: await service.createChildMenu(
      req.user,
      parseId(req.params.childId),
      req.body,
      req.ip,
    ),
    status: 201,
  });
}

export async function updateChildMenu(req, res) {
  sendSuccess(res, {
    message: "Menu khusus balita berhasil diperbarui",
    data: await service.updateChildMenu(
      req.user,
      parseId(req.params.childId),
      parseId(req.params.menuId),
      req.body,
      req.ip,
    ),
  });
}

export async function excludeChildMenu(req, res) {
  sendSuccess(res, {
    message: "Menu disembunyikan untuk balita ini",
    data: await service.excludeGlobalMenu(
      req.user,
      parseId(req.params.childId),
      req.body.menu_id,
      req.ip,
    ),
  });
}

export async function removeChildMenuExclusion(req, res) {
  await service.removeGlobalMenuExclusion(
    req.user,
    parseId(req.params.childId),
    parseId(req.params.menuId),
    req.ip,
  );

  sendSuccess(res, {
    message: "Menu global ditampilkan kembali untuk balita ini",
    data: null,
  });
}
