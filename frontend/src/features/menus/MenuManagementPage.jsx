import { useCallback, useEffect, useState } from 'react';
import { getFoodItems } from '../../services/foodService';
import { createMenu, getMenus, updateMenu } from '../../services/menusService';
import { getErrorMessage } from '../../utils/errors';
import { FOOD_GROUP_LABEL, formatQty } from './menuLabels';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import Table from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';

const AGE_GROUPS = [
  ['6-8_bulan', '6 sampai 8 bulan'],
  ['9-11_bulan', '9 sampai 11 bulan'],
  ['12-23_bulan', '12 sampai 23 bulan'],
  ['24-59_bulan', '24 sampai 59 bulan'],
];

const emptyForm = () => ({
  name: '',
  age_group: '6-8_bulan',
  serving_info: '',
  status: 'aktif',
  ingredients: [{ food_item_id: '', quantity: '', unit: 'g' }],
});

function menuToForm(m) {
  return {
    name: m.name,
    age_group: m.age_group,
    serving_info: m.serving_info || '',
    status: m.status,
    ingredients: m.ingredients.map((i) => ({
      food_item_id: String(i.food_item_id),
      quantity: String(i.quantity),
      unit: i.unit || 'g',
    })),
  };
}

function validate(form) {
  const e = {};
  if (!form.name.trim()) e.name = 'Nama menu wajib diisi';
  if (!form.age_group) e.age_group = 'Kelompok usia wajib dipilih';
  if (!form.ingredients.length) e.ingredients = 'Minimal 1 bahan';
  const ingErrors = form.ingredients.map((i) => {
    const ie = {};
    if (!i.food_item_id) ie.food_item_id = 'Bahan wajib dipilih';
    const q = Number(String(i.quantity).replace(',', '.'));
    if (!String(i.quantity).trim() || Number.isNaN(q) || q <= 0) ie.quantity = 'Takaran harus lebih dari 0';
    if (!i.unit.trim()) ie.unit = 'Satuan wajib diisi';
    return ie;
  });
  const seen = new Set();
  form.ingredients.forEach((i, idx) => {
    if (i.food_item_id && seen.has(i.food_item_id)) ingErrors[idx].food_item_id = 'Bahan tidak boleh duplikat';
    if (i.food_item_id) seen.add(i.food_item_id);
  });
  if (ingErrors.some((x) => Object.keys(x).length)) e.ingErrors = ingErrors;
  return e;
}

export default function MenuManagementPage() {
  const toast = useToast();
  const [state, setState] = useState({ loading: true, error: '', rows: [] });
  const [foods, setFoods] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (active = () => true) => {
    try {
      const [menusRes, foodsRes] = await Promise.all([getMenus(), getFoodItems()]);
      if (!active()) return;
      setState({ loading: false, error: '', rows: menusRes.data });
      setFoods(foodsRes.data.filter((f) => f.is_active));
    } catch (err) {
      if (!active()) return;
      setState({ loading: false, error: getErrorMessage(err), rows: [] });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const isActive = () => mounted;
    void load(isActive);
    return () => { mounted = false; };
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setErrors({});
    setOpen(true);
  };

  const openEdit = (m) => {
    setEditing(m);
    setForm(menuToForm(m));
    setErrors({});
    setOpen(true);
  };

  const setIng = (idx, patch) => {
    const ingredients = form.ingredients.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    setForm({ ...form, ingredients });
  };

  const addIng = () => setForm({ ...form, ingredients: [...form.ingredients, { food_item_id: '', quantity: '', unit: 'g' }] });
  const removeIng = (idx) => setForm({ ...form, ingredients: form.ingredients.filter((_, i) => i !== idx) });

  const save = async () => {
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        age_group: form.age_group,
        serving_info: form.serving_info.trim() || null,
        status: form.status,
        ingredients: form.ingredients.map((i) => ({
          food_item_id: Number(i.food_item_id),
          quantity: Number(String(i.quantity).replace(',', '.')),
          unit: i.unit.trim(),
        })),
      };
      if (editing) {
        await updateMenu(editing.id, payload);
        toast.success('Menu diperbarui');
      } else {
        await createMenu(payload);
        toast.success('Menu ditambahkan');
      }
      setOpen(false);
      await load();
    } catch (err) {
      const body = err.response?.data;
      if (body?.errors?.length) {
        const next = {};
        for (const er of body.errors) {
          if (er.field?.startsWith('ingredients')) next.ingredients = er.message;
          else next[er.field] = er.message;
        }
        setErrors(next);
      } else toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (m) => {
    setBusy(true);
    try {
      await updateMenu(m.id, {
        name: m.name,
        age_group: m.age_group,
        serving_info: m.serving_info,
        status: m.status === 'aktif' ? 'nonaktif' : 'aktif',
        ingredients: m.ingredients.map((i) => ({ food_item_id: i.food_item_id, quantity: Number(i.quantity), unit: i.unit })),
      });
      toast.success(m.status === 'aktif' ? 'Menu dinonaktifkan' : 'Menu diaktifkan');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Menu',
      render: (m) => (
        <div>
          <p className={m.status === 'aktif' ? 'font-semibold' : 'font-semibold text-redam'}>{m.name}</p>
          <p className="text-xs text-redam">{m.serving_info || '-'}</p>
        </div>
      ),
    },
    { key: 'age_group', header: 'Kelompok usia', render: (m) => AGE_GROUPS.find(([k]) => k === m.age_group)?.[1] || m.age_group },
    {
      key: 'ingredients',
      header: 'Bahan',
      render: (m) => (
        <div className="text-xs text-redam">
          {m.ingredients.slice(0, 3).map((i) => <div key={i.food_item_id}>{formatQty(i.quantity, i.unit)} {i.name}</div>)}
          {m.ingredients.length > 3 && <div>+{m.ingredients.length - 3} bahan lain</div>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (m) => <Badge tone={m.status === 'aktif' ? 'sukses' : 'netral'}>{m.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</Badge> },
    {
      key: 'action',
      header: '',
      render: (m) => (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openEdit(m)}>Edit</Button>
          <Button variant="ghost" onClick={() => toggleStatus(m)} disabled={busy}>{m.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Kelola Menu</h1>
          <p className="text-sm text-redam">Tambah atau ubah menu yang dipakai sistem rekomendasi.</p>
        </div>
        <Button onClick={openCreate}>Tambah menu</Button>
      </div>
      <Alert tone="info">Ini adalah <b>template menu global</b> untuk semua balita sesuai kelompok usia. Perubahan di sini memengaruhi rekomendasi semua balita. Untuk kebutuhan khusus satu balita, gunakan fitur "Sesuaikan untuk balita ini" di halaman Rekomendasi Menu balita tersebut. Menu belum divalidasi ahli gizi.</Alert>
      {state.error ? <Alert tone="error">{state.error}</Alert> : (
        <Table columns={columns} rows={state.rows} loading={state.loading} emptyTitle="Belum ada menu" emptyDescription="Tambahkan menu agar koordinator bisa mengelola rekomendasi." />
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit menu' : 'Tambah menu'}
        wide
        footer={(
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Batal</Button>
            <Button onClick={save} loading={busy}>Simpan menu</Button>
          </>
        )}
      >
        <div className="space-y-3">
          <Input label="Nama menu" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Kelompok usia" value={form.age_group} onChange={(e) => setForm({ ...form, age_group: e.target.value })} error={errors.age_group}>
              {AGE_GROUPS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </Select>
          </div>
          <Input label="Info porsi (opsional)" value={form.serving_info} onChange={(e) => setForm({ ...form, serving_info: e.target.value })} placeholder="Contoh: 1 porsi, sekitar 200 ml" />
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Bahan</p>
              <Button variant="secondary" onClick={addIng}>Tambah bahan</Button>
            </div>
            {errors.ingredients && <p className="mb-2 text-sm text-merah-600">{errors.ingredients}</p>}
            <div className="space-y-2">
              {form.ingredients.map((ing, idx) => {
                const ie = errors.ingErrors?.[idx] || {};
                const food = foods.find((f) => String(f.id) === String(ing.food_item_id));
                return (
                  <div key={idx} className="grid gap-2 rounded-lg border border-garis p-3 sm:grid-cols-[1fr_7rem_7rem_auto]">
                    <Select label="Bahan" value={ing.food_item_id} onChange={(e) => setIng(idx, { food_item_id: e.target.value })} error={ie.food_item_id}>
                      <option value="">Pilih bahan</option>
                      {foods.map((f) => <option key={f.id} value={f.id}>{f.name} ({FOOD_GROUP_LABEL[f.food_group] || f.food_group})</option>)}
                    </Select>
                    <Input label="Takaran" inputMode="decimal" value={ing.quantity} onChange={(e) => setIng(idx, { quantity: e.target.value })} error={ie.quantity} />
                    <Input label="Satuan" value={ing.unit} onChange={(e) => setIng(idx, { unit: e.target.value })} error={ie.unit} placeholder={food?.unit === 'butir' ? 'butir' : 'g'} />
                    <div className="flex items-end">
                      <Button variant="ghost" onClick={() => removeIng(idx)} disabled={form.ingredients.length === 1}>Hapus</Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-redam">Gunakan bahan dari katalog Harga Bahan. Jika bahan belum ada, tambahkan dulu di halaman Harga Bahan.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
