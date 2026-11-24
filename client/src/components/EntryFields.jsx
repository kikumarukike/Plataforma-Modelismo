import { useId, useState } from 'react';

const KIT_MANUFACTURERS = [
  'Tamiya', 'Bandai', 'Revell', 'Airfix', 'Hasegawa', 'Italeri', 'Academy',
  'Trumpeter', 'Hobby Boss', 'Meng', 'Takom', 'MiniArt', 'Zvezda', 'Dragon',
  'Fujimi', 'Aoshima', 'Eduard', 'Great Wall Hobby', 'ICM', 'Kotobukiya',
  'Fine Molds', 'Games Workshop', 'AMT', 'Polar Lights', 'Garage kit',
];

// Campos de un modelo: categoría, título, escala, fabricante y notas.
// La escala reacciona a la categoría: fija (readOnly), cerrada (select) o libre.
// Usado por el registro público, la mesa de registro y el modal de edición.
export function EntryFields({ categories = [], disciplinesById, entry = {}, notesRows = 2 }) {
  const [categoryId, setCategoryId] = useState(String(entry.category || categories[0]?._id || ''));
  const manufacturersId = useId();

  const selectedCategory = categories.find((c) => String(c._id) === categoryId);
  const allowedScales = selectedCategory?.allowedScales || [];

  return (
    <>
      <div className="grid">
        <label>
          Categoría
          <select name="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.number ? `${cat.number} · ` : ''}{cat.name}{disciplinesById?.get(cat.discipline)?.name ? ` (${disciplinesById.get(cat.discipline).name})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>Título del modelo<input name="title" defaultValue={entry.title || ''} required /></label>
        <label>
          Escala
          {allowedScales.length === 1 ? (
            <input name="scale" value={allowedScales[0]} readOnly title="Escala definida por la categoría" style={{ background: '#f1f5f9', color: 'var(--muted)' }} />
          ) : allowedScales.length > 1 ? (
            <select key={categoryId} name="scale" defaultValue={entry.scale || ''} required>
              <option value="" disabled>Selecciona…</option>
              {allowedScales.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ) : (
            <input key={categoryId} name="scale" defaultValue={entry.scale || ''} placeholder="1:48" />
          )}
        </label>
        <label>
          Fabricante del kit
          <input name="kitManufacturer" list={manufacturersId} defaultValue={entry.kitManufacturer || ''} placeholder="Tamiya, Bandai, Garage kit…" autoComplete="off" />
          <datalist id={manufacturersId}>
            {KIT_MANUFACTURERS.map((m) => <option key={m} value={m} />)}
          </datalist>
        </label>
      </div>
      <label>Notas<textarea name="notes" rows={notesRows} defaultValue={entry.notes || ''} /></label>
    </>
  );
}
