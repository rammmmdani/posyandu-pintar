import { pool } from "../../config/db.js";

const MENU_COLS = `m.id, m.name, m.age_group, m.serving_info, m.status`;

const ING_COLS = `mi.food_item_id, mi.quantity, mi.unit,
  f.name AS item_name, f.unit AS item_unit, f.food_group, f.allergen_tags, f.is_active,
  p.price, p.effective_date AS price_date`;

const PRICE_LATERAL = `LEFT JOIN LATERAL (
  SELECT price, effective_date
  FROM food_item_prices fp
  WHERE fp.food_item_id = f.id
  ORDER BY fp.effective_date DESC, fp.id DESC
  LIMIT 1
) p ON TRUE`;

function groupMenuRows(
  rows,
  {
    idKey = "id",
    nameKey = "name",
    includeStatus = true,
    extra = () => ({}),
  } = {},
) {
  const byMenu = new Map();

  for (const r of rows) {
    const id = r[idKey];

    if (!byMenu.has(id)) {
      const base = {
        id,
        name: r[nameKey],
        age_group: r.age_group,
        serving_info: r.serving_info,
        ingredients: [],
        ...extra(r),
      };

      if (includeStatus) {
        base.status = r.status;
      }

      byMenu.set(id, base);
    }

    byMenu.get(id).ingredients.push({
      food_item_id: r.food_item_id,
      name: r.item_name,
      quantity: r.quantity,
      unit: r.unit,
      item_unit: r.item_unit,
      food_group: r.food_group,
      allergen_tags: r.allergen_tags,
      is_active: r.is_active,
      price: r.price,
      price_date: r.price_date,
    });
  }

  return [...byMenu.values()];
}

// Menu aktif untuk satu kelompok usia beserta bahan dan harga terbarunya.
export async function listMenus(ageGroup) {
  const { rows } = await pool.query(
    `SELECT m.id AS menu_id, m.name AS menu_name, m.age_group, m.serving_info,
            mi.food_item_id, mi.quantity, mi.unit,
            f.name AS item_name, f.unit AS item_unit, f.food_group, f.allergen_tags, f.is_active,
            p.price, p.effective_date AS price_date
     FROM menus m
     JOIN menu_ingredients mi ON mi.menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     WHERE m.status = 'aktif' AND m.age_group = $1
     ORDER BY m.id, mi.id`,
    [ageGroup],
  );

  return groupMenuRows(rows, {
    idKey: "menu_id",
    nameKey: "menu_name",
    includeStatus: false,
  });
}

export async function listAllergies(childId) {
  const { rows } = await pool.query(
    "SELECT food_item_id, allergen_tag FROM child_allergies WHERE child_id = $1",
    [childId],
  );

  return rows;
}

// Pengelolaan seluruh menu global.
export async function listAll() {
  const { rows } = await pool.query(
    `SELECT ${MENU_COLS}, ${ING_COLS}
     FROM menus m
     JOIN menu_ingredients mi ON mi.menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     ORDER BY m.status = 'aktif' DESC, m.age_group, lower(m.name), mi.id`,
  );

  return groupMenuRows(rows);
}

export async function findById(id) {
  const { rows } = await pool.query(
    `SELECT ${MENU_COLS}, ${ING_COLS}
     FROM menus m
     JOIN menu_ingredients mi ON mi.menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     WHERE m.id = $1
     ORDER BY mi.id`,
    [id],
  );

  return groupMenuRows(rows)[0] || null;
}

export async function existingFoodIds(ids, db = pool) {
  if (ids.length === 0) return [];

  const { rows } = await db.query(
    "SELECT id FROM food_items WHERE id = ANY($1::bigint[])",
    [ids],
  );

  return rows.map((r) => r.id);
}

export async function insertMenu(db, m) {
  const { rows } = await db.query(
    `INSERT INTO menus (name, age_group, serving_info, status)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [m.name, m.age_group, m.serving_info, m.status],
  );

  return rows[0].id;
}

export async function updateMenu(db, id, m) {
  await db.query(
    `UPDATE menus
     SET name = $2, age_group = $3, serving_info = $4, status = $5
     WHERE id = $1`,
    [id, m.name, m.age_group, m.serving_info, m.status],
  );
}

export async function replaceIngredients(db, menuId, ingredients) {
  await db.query("DELETE FROM menu_ingredients WHERE menu_id = $1", [menuId]);

  for (const it of ingredients) {
    await db.query(
      `INSERT INTO menu_ingredients (menu_id, food_item_id, quantity, unit)
       VALUES ($1, $2, $3, $4)`,
      [menuId, it.food_item_id, it.quantity, it.unit],
    );
  }
}

// Override menu per balita.
const CHILD_MENU_COLS = `m.id, m.child_id, m.source_menu_id, m.name, m.age_group, m.serving_info, m.status`;

export async function listChildMenus(childId, ageGroup) {
  const params = [childId, "aktif"];
  let where = "WHERE m.child_id = $1 AND m.status = $2";

  if (ageGroup) {
    params.push(ageGroup);
    where += ` AND m.age_group = $${params.length}`;
  }

  const { rows } = await pool.query(
    `SELECT ${CHILD_MENU_COLS}, ${ING_COLS}
     FROM child_menus m
     JOIN child_menu_ingredients mi ON mi.child_menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     ${where}
     ORDER BY m.id, mi.id`,
    params,
  );

  return groupMenuRows(rows, {
    extra: (r) => ({
      child_id: r.child_id,
      source_menu_id: r.source_menu_id,
    }),
  });
}

export async function listChildMenusForManage(childId) {
  const { rows } = await pool.query(
    `SELECT ${CHILD_MENU_COLS}, ${ING_COLS}
     FROM child_menus m
     JOIN child_menu_ingredients mi ON mi.child_menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     WHERE m.child_id = $1
     ORDER BY m.status = 'aktif' DESC, lower(m.name), mi.id`,
    [childId],
  );

  return groupMenuRows(rows, {
    extra: (r) => ({
      child_id: r.child_id,
      source_menu_id: r.source_menu_id,
    }),
  });
}

export async function findChildMenuById(childId, id) {
  const { rows } = await pool.query(
    `SELECT ${CHILD_MENU_COLS}, ${ING_COLS}
     FROM child_menus m
     JOIN child_menu_ingredients mi ON mi.child_menu_id = m.id
     JOIN food_items f ON f.id = mi.food_item_id
     ${PRICE_LATERAL}
     WHERE m.child_id = $1 AND m.id = $2
     ORDER BY mi.id`,
    [childId, id],
  );

  return (
    groupMenuRows(rows, {
      extra: (r) => ({
        child_id: r.child_id,
        source_menu_id: r.source_menu_id,
      }),
    })[0] || null
  );
}

export async function insertChildMenu(db, m) {
  const { rows } = await db.query(
    `INSERT INTO child_menus
       (child_id, source_menu_id, name, age_group, serving_info, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      m.child_id,
      m.source_menu_id,
      m.name,
      m.age_group,
      m.serving_info,
      m.status,
      m.created_by,
    ],
  );

  return rows[0].id;
}

export async function updateChildMenu(db, childId, id, m) {
  await db.query(
    `UPDATE child_menus
     SET name = $3, age_group = $4, serving_info = $5,
         status = $6, updated_at = now()
     WHERE child_id = $1 AND id = $2`,
    [childId, id, m.name, m.age_group, m.serving_info, m.status],
  );
}

export async function replaceChildMenuIngredients(
  db,
  childMenuId,
  ingredients,
) {
  await db.query(
    "DELETE FROM child_menu_ingredients WHERE child_menu_id = $1",
    [childMenuId],
  );

  for (const it of ingredients) {
    await db.query(
      `INSERT INTO child_menu_ingredients
         (child_menu_id, food_item_id, quantity, unit)
       VALUES ($1, $2, $3, $4)`,
      [childMenuId, it.food_item_id, it.quantity, it.unit],
    );
  }
}

export async function listExcludedMenuIds(childId) {
  const { rows } = await pool.query(
    "SELECT menu_id FROM child_menu_exclusions WHERE child_id = $1",
    [childId],
  );

  return rows.map((r) => r.menu_id);
}

export async function listExclusions(childId) {
  const { rows } = await pool.query(
    `SELECT e.menu_id, m.name AS menu_name, e.created_at
     FROM child_menu_exclusions e
     JOIN menus m ON m.id = e.menu_id
     WHERE e.child_id = $1
     ORDER BY lower(m.name)`,
    [childId],
  );

  return rows;
}

export async function addExclusion(db, childId, menuId, createdBy) {
  await db.query(
    `INSERT INTO child_menu_exclusions (child_id, menu_id, created_by)
     VALUES ($1, $2, $3)
     ON CONFLICT (child_id, menu_id) DO NOTHING`,
    [childId, menuId, createdBy],
  );
}

export async function removeExclusion(childId, menuId) {
  await pool.query(
    "DELETE FROM child_menu_exclusions WHERE child_id = $1 AND menu_id = $2",
    [childId, menuId],
  );
}
