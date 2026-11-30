import { z } from 'zod';
import { text, optionalText, oneOf } from '../../utils/schemas.js';

const AGE_GROUPS = ['6-8_bulan', '9-11_bulan', '12-23_bulan', '24-59_bulan'];
const STATUSES = ['aktif', 'nonaktif'];

const ingredient = z.object({
  food_item_id: z.coerce.number().int().positive({ message: 'Bahan wajib dipilih' }),
  quantity: z.coerce.number({ invalid_type_error: 'Takaran harus berupa angka' }).positive('Takaran harus lebih dari 0').max(100000, 'Takaran terlalu besar'),
  unit: text('Satuan takaran', 30),
});

const base = {
  name: text('Nama menu', 120),
  age_group: oneOf(AGE_GROUPS, 'Kelompok usia tidak valid'),
  serving_info: optionalText(300),
  status: oneOf(STATUSES, 'Status tidak valid').default('aktif'),
  ingredients: z.array(ingredient, { required_error: 'Bahan wajib diisi' }).min(1, 'Minimal 1 bahan').max(30, 'Maksimal 30 bahan'),
};

function uniqueIngredients(value, ctx) {
  const seen = new Set();
  for (const [i, it] of value.ingredients.entries()) {
    if (seen.has(it.food_item_id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ingredients', i, 'food_item_id'], message: 'Bahan tidak boleh duplikat' });
    }
    seen.add(it.food_item_id);
  }
}

export const createMenuSchema = z.object(base).superRefine(uniqueIngredients);
export const updateMenuSchema = z.object(base).superRefine(uniqueIngredients);

export const createChildMenuSchema = z.object({
  ...base,
  source_menu_id: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
}).superRefine(uniqueIngredients);

export const updateChildMenuSchema = createChildMenuSchema;

export const childMenuExclusionSchema = z.object({
  menu_id: z.coerce.number().int().positive({ message: 'menu_id wajib diisi' }),
});
