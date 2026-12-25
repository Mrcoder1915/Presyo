export const sqlString = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

/** rows are arrays of already-quoted SQL values. */
export function insert(table, columns, rows, conflict, batch = 500) {
  let out = '';
  for (let i = 0; i < rows.length; i += batch) {
    out += `insert into ${table} (${columns.join(', ')}) values\n  ${rows.slice(i, i + batch).map((r) => `(${r.join(', ')})`).join(',\n  ')}\non conflict ${conflict};\n`;
  }
  return out;
}
