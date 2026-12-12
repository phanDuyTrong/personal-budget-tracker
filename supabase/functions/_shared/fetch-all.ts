// PostgREST returns at most 1000 rows per request; page through with range()
// so year-to-date queries never silently drop rows.
const PAGE_SIZE = 1000;

export async function fetchAllRows<T = any>(
  buildQuery: () => any,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery()
      .order("date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}
