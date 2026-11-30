import { withTransaction } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { logAudit } from "../../utils/audit.js";
import { todayString } from "../../utils/dates.js";
import * as childrenRepo from "../children/children.repository.js";
import * as repo from "./menus.repository.js";
import { recommend } from "./recommend.js";
import {
  AGE_GROUPS,
  GENERAL_NOTES,
  MENU_VALIDATED,
  ageGroupFor,
  guidanceFor,
} from "./guidance.js";

function toMenu(m) {
  return {
    id: m.id,
    name: m.name,
    age_group: m.age_group,
    serving_info: m.serving_info,
    status: m.status,
    ingredients: m.ingredients.map((i) => ({
      food_item_id: i.food_item_id,
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      item_unit: i.item_unit,
      food_group: i.food_group,
      allergen_tags: i.allergen_tags,
      is_active: i.is_active,
      price: i.price,
      price_date: i.price_date,
    })),
  };
}

function toChildMenu(m) {
  return {
    ...toMenu(m),
    child_id: m.child_id,
    source_menu_id: m.source_menu_id,
  };
}

async function validateFoodItems(db, ingredients) {
  const ids = [...new Set(ingredients.map((i) => i.food_item_id))];
  const found = await repo.existingFoodIds(ids, db);
  const missing = ids.filter((id) => !found.includes(id));

  if (missing.length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Data tidak valid", [
      {
        field: "ingredients",
        message: "Ada bahan yang tidak ditemukan",
      },
    ]);
  }
}

async function getChildOrFail(user, childId) {
  const child = await childrenRepo.findById(user.posyandu_id, childId);

  if (!child) {
    throw new ApiError(404, "NOT_FOUND", "Data balita tidak ditemukan");
  }

  return child;
}

function withSource(result, globalMenus, childMenus) {
  const globalIds = new Set(globalMenus.map((m) => m.id));
  const childById = new Map(childMenus.map((m) => [m.id, m]));

  const mapRec = (r) => {
    if (childById.has(r.menu.id)) {
      const cm = childById.get(r.menu.id);

      return {
        ...r,
        menu: {
          ...r.menu,
          source: "child",
          child_menu_id: cm.id,
          source_menu_id: cm.source_menu_id,
          is_override: true,
        },
      };
    }

    if (globalIds.has(r.menu.id)) {
      return {
        ...r,
        menu: {
          ...r.menu,
          source: "global",
          child_menu_id: null,
          source_menu_id: null,
          is_override: false,
        },
      };
    }

    return r;
  };

  return {
    recommendations: result.recommendations.map(mapRec),
    excluded: result.excluded.map((x) => {
      if (childById.has(x.menu.id)) {
        return { ...x, menu: { ...x.menu, source: "child" } };
      }

      return { ...x, menu: { ...x.menu, source: "global" } };
    }),
  };
}

export async function getRecommendations(user, childId, budget) {
  const child = await getChildOrFail(user, childId);

  const base = {
    child: {
      id: child.id,
      name: child.name,
      age_months: child.age_months,
    },
    is_validated: MENU_VALIDATED,
    budget: budget ?? null,
    notes: GENERAL_NOTES,
    age_group: null,
    guidance: null,
    message: null,
    recommendations: [],
    excluded: [],
    child_menu_count: 0,
    excluded_global_count: 0,
  };

  const months = child.age_months;

  if (months === null) {
    return {
      ...base,
      message:
        "Tanggal lahir belum diketahui, sehingga menu sesuai usia tidak dapat ditentukan.",
    };
  }

  const code = ageGroupFor(months);

  if (!code) {
    return {
      ...base,
      message:
        months < 6
          ? "Anak berusia di bawah 6 bulan. Menurut Kemenkes, bayi 0 sampai 6 bulan hanya mengonsumsi ASI dan MPASI dimulai pada usia 6 bulan."
          : "Anak berusia 60 bulan atau lebih, di luar cakupan rekomendasi menu aplikasi ini.",
    };
  }

  const [globalMenus, childMenus, excludedIds, allergies] = await Promise.all([
    repo.listMenus(code),
    repo.listChildMenus(childId, code),
    repo.listExcludedMenuIds(childId),
    repo.listAllergies(childId),
  ]);

  const excludedSet = new Set(excludedIds);

  const overriddenGlobal = new Set(
    childMenus.map((m) => m.source_menu_id).filter(Boolean),
  );

  const filteredGlobal = globalMenus.filter(
    (m) => !excludedSet.has(m.id) && !overriddenGlobal.has(m.id),
  );

  const menus = [...filteredGlobal, ...childMenus];

  const result = recommend({
    menus,
    allergies,
    budget: budget ?? null,
    today: todayString(),
    ageLabel: AGE_GROUPS[code].label,
  });

  const sourced = withSource(result, filteredGlobal, childMenus);

  return {
    ...base,
    age_group: code,
    guidance: guidanceFor(code, months),
    child_menu_count: childMenus.length,
    excluded_global_count: excludedIds.length,
    ...sourced,
  };
}

export async function listMenus() {
  return (await repo.listAll()).map(toMenu);
}

export async function createMenu(user, input, ip) {
  const id = await withTransaction(async (db) => {
    await validateFoodItems(db, input.ingredients);

    const menuId = await repo.insertMenu(db, input);
    await repo.replaceIngredients(db, menuId, input.ingredients);

    return menuId;
  });

  await logAudit({
    userId: user.id,
    action: "create",
    entityType: "menu",
    entityId: id,
    newData: {
      name: input.name,
      age_group: input.age_group,
      status: input.status,
    },
    ip,
  });

  return toMenu(await repo.findById(id));
}

export async function updateMenu(user, id, input, ip) {
  const before = await repo.findById(id);

  if (!before) {
    throw new ApiError(404, "NOT_FOUND", "Menu tidak ditemukan");
  }

  await withTransaction(async (db) => {
    await validateFoodItems(db, input.ingredients);
    await repo.updateMenu(db, id, input);
    await repo.replaceIngredients(db, id, input.ingredients);
  });

  await logAudit({
    userId: user.id,
    action: "update",
    entityType: "menu",
    entityId: id,
    oldData: {
      name: before.name,
      age_group: before.age_group,
      status: before.status,
    },
    newData: {
      name: input.name,
      age_group: input.age_group,
      status: input.status,
    },
    ip,
  });

  return toMenu(await repo.findById(id));
}

export async function listChildMenus(user, childId) {
  await getChildOrFail(user, childId);

  const [menus, exclusions] = await Promise.all([
    repo.listChildMenusForManage(childId),
    repo.listExclusions(childId),
  ]);

  return {
    menus: menus.map(toChildMenu),
    exclusions,
  };
}

export async function createChildMenu(user, childId, input, ip) {
  await getChildOrFail(user, childId);

  const id = await withTransaction(async (db) => {
    await validateFoodItems(db, input.ingredients);

    const menuId = await repo.insertChildMenu(db, {
      ...input,
      child_id: childId,
      created_by: user.id,
    });

    await repo.replaceChildMenuIngredients(db, menuId, input.ingredients);

    return menuId;
  });

  await logAudit({
    userId: user.id,
    action: "create",
    entityType: "child_menu",
    entityId: id,
    newData: {
      child_id: childId,
      name: input.name,
      source_menu_id: input.source_menu_id,
    },
    ip,
  });

  return toChildMenu(await repo.findChildMenuById(childId, id));
}

export async function updateChildMenu(user, childId, id, input, ip) {
  await getChildOrFail(user, childId);

  const before = await repo.findChildMenuById(childId, id);

  if (!before) {
    throw new ApiError(404, "NOT_FOUND", "Menu khusus balita tidak ditemukan");
  }

  await withTransaction(async (db) => {
    await validateFoodItems(db, input.ingredients);
    await repo.updateChildMenu(db, childId, id, input);
    await repo.replaceChildMenuIngredients(db, id, input.ingredients);
  });

  await logAudit({
    userId: user.id,
    action: "update",
    entityType: "child_menu",
    entityId: id,
    oldData: {
      name: before.name,
      status: before.status,
    },
    newData: {
      child_id: childId,
      name: input.name,
      status: input.status,
    },
    ip,
  });

  return toChildMenu(await repo.findChildMenuById(childId, id));
}

export async function excludeGlobalMenu(user, childId, menuId, ip) {
  await getChildOrFail(user, childId);

  const menu = await repo.findById(menuId);

  if (!menu) {
    throw new ApiError(404, "NOT_FOUND", "Menu tidak ditemukan");
  }

  await withTransaction((db) =>
    repo.addExclusion(db, childId, menuId, user.id),
  );

  await logAudit({
    userId: user.id,
    action: "create",
    entityType: "child_menu_exclusion",
    entityId: menuId,
    newData: {
      child_id: childId,
      menu_id: menuId,
    },
    ip,
  });

  return {
    child_id: childId,
    menu_id: menuId,
  };
}

export async function removeGlobalMenuExclusion(user, childId, menuId, ip) {
  await getChildOrFail(user, childId);

  await repo.removeExclusion(childId, menuId);

  await logAudit({
    userId: user.id,
    action: "delete",
    entityType: "child_menu_exclusion",
    entityId: menuId,
    oldData: {
      child_id: childId,
      menu_id: menuId,
    },
    ip,
  });
}
