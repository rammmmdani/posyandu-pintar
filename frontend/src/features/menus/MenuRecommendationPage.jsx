import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { createChildMenu, excludeChildMenu, getChildMenus, getFoodItems, getRecommendations, removeChildMenuExclusion, updateChildMenu } from '../../services/menusService';
import { getErrorMessage } from '../../utils/errors';
import { formatDate, formatAge } from '../../utils/format';
import { ValidationTag } from '../alerts/AlertLabels';
import { FOOD_GROUP_LABEL, formatQty, rupiah } from './menuLabels';
import AllergyEditor from './AllergyEditor';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';

function Guidance({ g }) {
  const rows = [
    ['Tekstur', g.texture], ['Jumlah', g.amount], ['Frekuensi', g.meals], ['Selingan', g.snack], ['Target energi', g.energy],
    ['AKG harian', g.akg ? `${g.akg.energy_kcal.toLocaleString('id-ID')} kkal dan ${g.akg.protein_g} g protein (${g.akg.label})` : null],
  ].filter(([, v]) => v);
  return (
    <Card>
      <h2 className="font-semibold">Pedoman untuk usia {g.label}</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-redam">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-redam">Sumber: Kemenkes (pedoman pemberian makan bayi dan anak) dan Permenkes No. 28 Tahun 2019 tentang AKG.</p>
    </Card>
  );
}

const AGE_GROUPS = [
  ['6-8_bulan', '6 sampai 8 bulan'],
  ['9-11_bulan', '9 sampai 11 bulan'],
  ['12-23_bulan', '12 sampai 23 bulan'],
  ['24-59_bulan', '24 sampai 59 bulan'],
];

const emptyForm = (ageGroup) => ({ name: '', age_group: ageGroup || '6-8_bulan', serving_info: '', status: 'aktif', source_menu_id: null, child_menu_id: null, ingredients: [{ food_item_id: '', quantity: '', unit: 'g' }] });

function menuToForm(r, ageGroup) {
  return {
    name: r.menu.name,
    age_group: r.menu.age_group || ageGroup,
    serving_info: r.menu.serving_info || '',
    status: 'aktif',
    source_menu_id: r.menu.source === 'child' ? r.menu.source_menu_id : r.menu.id,
    child_menu_id: r.menu.source === 'child' ? r.menu.child_menu_id : null,
    ingredients: r.ingredients.map((i) => ({ food_item_id: String(i.food_item_id), quantity: String(i.quantity), unit: i.unit || 'g' })),
  };
}

function validateForm(form) {
  const e = {};
  if (!form.name.trim()) e.name = 'Nama menu wajib diisi';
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

function MenuCard({ r, isKoordinator, onCustomize, onHide }) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">{r.menu.name}</h3>
            {r.menu.source === 'child' && <Badge tone="info">Khusus balita ini</Badge>}
          </div>
          <p className="mt-1 text-sm text-redam">{r.menu.serving_info}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-daun-700">{rupiah(r.estimated_cost)}</p>
          <p className="text-xs text-redam">per porsi{!r.cost_complete && ', belum lengkap'}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Badge tone="netral">{r.food_group_count} kelompok pangan</Badge>
        {r.animal_protein && <Badge tone="sukses">Mengandung protein hewani</Badge>}
        {r.price_stale && <Badge tone="perhatian">Harga perlu diperbarui</Badge>}
        {!r.cost_complete && <Badge tone="perhatian">Biaya belum lengkap</Badge>}
      </div>

      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        {r.reasons.map((x) => <li key={x}>{x}</li>)}
      </ul>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-daun-700">Bahan, takaran, dan biaya</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="text-redam">
              <tr><th className="py-1 pr-3">Bahan</th><th className="py-1 pr-3">Takaran</th><th className="py-1 pr-3">Kelompok</th><th className="py-1 text-right">Biaya</th></tr>
            </thead>
            <tbody className="divide-y divide-garis">
              {r.ingredients.map((i) => (
                <tr key={i.food_item_id}>
                  <td className="py-1.5 pr-3">{i.name}</td>
                  <td className="py-1.5 pr-3">{formatQty(i.quantity, i.unit)}</td>
                  <td className="py-1.5 pr-3 text-xs text-redam">{FOOD_GROUP_LABEL[i.food_group]}</td>
                  <td className="py-1.5 text-right">{i.cost === null ? 'harga belum ada' : rupiah(i.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.oldest_price_date && <p className="mt-2 text-xs text-redam">Harga terlama diperbarui {formatDate(r.oldest_price_date)}.</p>}
        </div>
      </details>

      {isKoordinator && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-garis pt-3">
          <Button variant="secondary" onClick={() => onCustomize(r)}>{r.menu.source === 'child' ? 'Edit menu khusus' : 'Sesuaikan untuk balita ini'}</Button>
          {r.menu.source === 'global' && <Button variant="ghost" onClick={() => onHide(r.menu.id)}>Sembunyikan untuk balita ini</Button>}
        </div>
      )}
    </Card>
  );
}

const parseBudget = (s) => {
  const digits = s.replace(/[^\d]/g, '');
  return digits === '' ? null : Number(digits);
};

export default function MenuRecommendationPage() {
  const { id } = useParams();
  const { isKoordinator } = useAuth();
  const toast = useToast();
  const [budgetInput, setBudgetInput] = useState('');
  const [budget, setBudget] = useState(null);
  const [budgetError, setBudgetError] = useState('');
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [foods, setFoods] = useState([]);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState(emptyForm('6-8_bulan'));
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [childMenus, setChildMenus] = useState({ menus: [], exclusions: [] });

  const loadChildMenus = useCallback(async () => {
    if (!isKoordinator) return;
    try { setChildMenus((await getChildMenus(id)).data); } catch { /* ignore */ }
  }, [id, isKoordinator]);

  const load = useCallback(async () => {
    try {
      const [recRes] = await Promise.all([getRecommendations(id, budget), loadChildMenus()]);
      setState({ loading: false, error: '', data: recRes.data });
    } catch (err) {
      setState({ loading: false, error: getErrorMessage(err), data: null });
    }
  }, [id, budget, loadChildMenus]);

  useEffect(() => { setState((s) => ({ ...s, loading: true })); load(); }, [load]);
  useEffect(() => { if (!isKoordinator) return; getFoodItems().then((res) => setFoods(res.data.filter((f) => f.is_active))).catch(() => {}); }, [isKoordinator]);

  const openCustomize = (r) => { setForm(menuToForm(r, state.data?.age_group)); setFormErrors({}); setEditOpen(true); };
  const setIng = (idx, patch) => setForm((f) => ({ ...f, ingredients: f.ingredients.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  const addIng = () => setForm((f) => ({ ...f, ingredients: [...f.ingredients, { food_item_id: '', quantity: '', unit: 'g' }] }));
  const removeIng = (idx) => setForm((f) => ({ ...f, ingredients: f.ingredients.filter((_, i) => i !== idx) }));
  const saveChildMenu = async () => {
    const e = validateForm(form); setFormErrors(e); if (Object.keys(e).length) return; setSaving(true);
    try {
      const payload = { name: form.name.trim(), age_group: form.age_group, serving_info: form.serving_info.trim() || null, status: form.status, source_menu_id: form.source_menu_id, ingredients: form.ingredients.map((i) => ({ food_item_id: Number(i.food_item_id), quantity: Number(String(i.quantity).replace(',', '.')), unit: i.unit.trim() })) };
      if (form.child_menu_id) await updateChildMenu(id, form.child_menu_id, payload); else await createChildMenu(id, payload);
      toast.success(form.child_menu_id ? 'Menu khusus balita diperbarui' : 'Menu khusus balita disimpan');
      setEditOpen(false); await load();
    } catch (err) { const body = err.response?.data; if (body?.errors?.length) setFormErrors(Object.fromEntries(body.errors.map((x) => [x.field, x.message]))); else toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };
  const hideGlobalMenu = async (menuId) => { try { await excludeChildMenu(id, menuId); toast.success('Menu disembunyikan untuk balita ini'); await load(); } catch (err) { toast.error(getErrorMessage(err)); } };
  const unhideGlobalMenu = async (menuId) => { try { await removeChildMenuExclusion(id, menuId); toast.success('Menu global ditampilkan kembali'); await load(); } catch (err) { toast.error(getErrorMessage(err)); } };

  const applyBudget = (e) => {
    e.preventDefault();
    const value = parseBudget(budgetInput);
    if (value !== null && value > 10000000) { setBudgetError('Anggaran terlalu besar'); return; }
    setBudgetError('');
    setBudget(value);
  };

  if (state.loading && !state.data) return <Spinner />;
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  const d = state.data;

  return (
    <div className="space-y-4">
      <Link to="/menu" className="text-sm text-daun-700 hover:underline">Kembali ke pilih balita</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold">Rekomendasi menu: {d.child.name}</h1>
        <ValidationTag validated={d.is_validated} text="contoh, belum divalidasi ahli gizi" />
      </div>
      <p className="text-sm text-redam">Usia {formatAge(d.child.age_months)}. {d.notes[0]}</p>
      {isKoordinator && <Alert tone="info">Koordinator dapat menyesuaikan menu untuk balita ini. Perubahan ini khusus balita dan tidak mengubah template global Kelola Menu.</Alert>}

      {d.message && <Alert tone="info">{d.message}</Alert>}

      {d.guidance && <Guidance g={d.guidance} />}

      {d.age_group && (
        <>
          <form onSubmit={applyBudget} className="flex flex-wrap items-end gap-2">
            <Input
              label="Anggaran per porsi (Rp, opsional)"
              inputMode="numeric"
              placeholder="Contoh: 5000"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              error={budgetError}
              className="w-full sm:w-56"
            />
            <Button type="submit" variant="secondary">Terapkan</Button>
            {budget !== null && <Button variant="ghost" onClick={() => { setBudgetInput(''); setBudget(null); }}>Hapus anggaran</Button>}
          </form>

          {isKoordinator && (childMenus.exclusions.length > 0 || childMenus.menus.length > 0) && (
            <Card>
              <h2 className="font-semibold">Pengaturan khusus balita ini</h2>
              {childMenus.exclusions.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-medium">Menu global disembunyikan</p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {childMenus.exclusions.map((x) => (
                      <li key={x.menu_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-garis p-2">
                        <span>{x.menu_name}</span>
                        <Button variant="secondary" onClick={() => unhideGlobalMenu(x.menu_id)}>Tampilkan kembali</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {childMenus.menus.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-medium">Menu khusus balita</p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {childMenus.menus.map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-garis p-2">
                        <span>{m.name} <span className="text-redam">({m.status})</span></span>
                        <Button variant="secondary" onClick={() => openCustomize({ menu: { ...m, source: 'child', child_menu_id: m.id, source_menu_id: m.source_menu_id }, ingredients: m.ingredients })}>Edit</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}

          <section className="space-y-3">
            <h2 className="font-semibold">Menu yang direkomendasikan ({d.recommendations.length})</h2>
            {d.recommendations.length === 0 ? (
              <Alert tone="warning">Tidak ada menu yang sesuai. Coba naikkan anggaran atau periksa daftar alergi dan pantangan.</Alert>
            ) : (
              d.recommendations.map((r) => <MenuCard key={`${r.menu.source}-${r.menu.child_menu_id || r.menu.id}`} r={r} isKoordinator={isKoordinator} onCustomize={openCustomize} onHide={hideGlobalMenu} />)
            )}
          </section>

          {d.excluded.length > 0 && (
            <Card>
              <h2 className="font-semibold">Tidak direkomendasikan ({d.excluded.length})</h2>
              <ul className="mt-3 divide-y divide-garis text-sm">
                {d.excluded.map((x) => (
                  <li key={x.menu.id} className="py-2">
                    <b>{x.menu.name}</b>
                    <p className="text-redam">{x.reason}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <ul className="list-disc space-y-1 pl-5 text-xs text-redam">
        {d.notes.slice(1).map((n) => <li key={n}>{n}</li>)}
      </ul>


      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={form.child_menu_id ? 'Edit menu khusus balita' : 'Sesuaikan menu untuk balita ini'} wide
        footer={(<><Button variant="secondary" onClick={() => setEditOpen(false)} disabled={saving}>Batal</Button><Button onClick={saveChildMenu} loading={saving}>Simpan khusus balita</Button></>)}>
        <div className="space-y-3">
          <Alert tone="info">Perubahan ini hanya berlaku untuk {d.child.name}. Template global di Kelola Menu tidak berubah.</Alert>
          <Input label="Nama menu" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={formErrors.name} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Kelompok usia" value={form.age_group} onChange={(e) => setForm({ ...form, age_group: e.target.value })}>
              {AGE_GROUPS.map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
            </Select>
          </div>
          <Input label="Info porsi (opsional)" value={form.serving_info} onChange={(e) => setForm({ ...form, serving_info: e.target.value })} />
          <div>
            <div className="mb-2 flex items-center justify-between gap-2"><p className="text-sm font-medium">Bahan</p><Button variant="secondary" onClick={addIng}>Tambah bahan</Button></div>
            {formErrors.ingredients && <p className="mb-2 text-sm text-merah-600">{formErrors.ingredients}</p>}
            <div className="space-y-2">
              {form.ingredients.map((ing, idx) => {
                const ie = formErrors.ingErrors?.[idx] || {};
                return (
                  <div key={idx} className="grid gap-2 rounded-lg border border-garis p-3 sm:grid-cols-[1fr_7rem_7rem_auto]">
                    <Select label="Bahan" value={ing.food_item_id} onChange={(e) => setIng(idx, { food_item_id: e.target.value })} error={ie.food_item_id}>
                      <option value="">Pilih bahan</option>
                      {foods.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </Select>
                    <Input label="Takaran" inputMode="decimal" value={ing.quantity} onChange={(e) => setIng(idx, { quantity: e.target.value })} error={ie.quantity} />
                    <Input label="Satuan" value={ing.unit} onChange={(e) => setIng(idx, { unit: e.target.value })} error={ie.unit} />
                    <div className="flex items-end"><Button variant="ghost" onClick={() => removeIng(idx)} disabled={form.ingredients.length === 1}>Hapus</Button></div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>
      <AllergyEditor childId={id} onSaved={load} />
    </div>
  );
}