import { api } from './api';

export async function getRecommendations(childId, budget) {
  const res = await api.get('/menus/recommendations', { params: { child_id: childId, budget: budget ?? undefined } });
  return res.data;
}

export async function getAllergies(childId) {
  const res = await api.get(`/children/${childId}/allergies`);
  return res.data;
}

export async function saveAllergies(childId, items) {
  const res = await api.put(`/children/${childId}/allergies`, { items });
  return res.data;
}

export async function getFoodItems() {
  const res = await api.get('/food-items');
  return res.data;
}

export async function getMenus() {
  const res = await api.get('/menus');
  return res.data;
}

export async function createMenu(payload) {
  const res = await api.post('/menus', payload);
  return res.data;
}

export async function updateMenu(id, payload) {
  const res = await api.patch(`/menus/${id}`, payload);
  return res.data;
}

export async function getChildMenus(childId) {
  const res = await api.get(`/menus/children/${childId}`);
  return res.data;
}

export async function createChildMenu(childId, payload) {
  const res = await api.post(`/menus/children/${childId}`, payload);
  return res.data;
}

export async function updateChildMenu(childId, menuId, payload) {
  const res = await api.patch(`/menus/children/${childId}/${menuId}`, payload);
  return res.data;
}

export async function excludeChildMenu(childId, menuId) {
  const res = await api.post(`/menus/children/${childId}/exclusions`, { menu_id: menuId });
  return res.data;
}

export async function removeChildMenuExclusion(childId, menuId) {
  const res = await api.delete(`/menus/children/${childId}/exclusions/${menuId}`);
  return res.data;
}
